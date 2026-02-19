"""Attendance scanning routes."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime
import uuid
import os

from app.dependencies import validate_token
from app.database import get_db
from app.utils.helpers import save_base64_image
from app.config import settings
from app.models.schemas import Attendance, Student, Class, Notification, Teacher, AuthToken

router = APIRouter()

# In-memory cache for synchronous fallback results (when Celery/Redis unavailable)
_sync_results = {}

class AttendanceScanRequest(BaseModel):
    image: str
    period: str
    date: Optional[str] = None
    section: Optional[str] = None  # Filter by section
    year: Optional[str] = None     # Filter by year
    branch_id: Optional[int] = None # Filter by branch

class AttendanceScanResponse(BaseModel):
    status: str
    task_id: str
    message: str

class TaskStatusResponse(BaseModel):
    status: str
    progress: int = 0
    result: dict = None
    error: str = None

@router.post("/scan", response_model=AttendanceScanResponse)
async def scan_attendance(
    request: AttendanceScanRequest,
    token: str = Depends(validate_token)
):
    """
    Initiates attendance scanning via Celery.
    Falls back to synchronous processing if Celery/Redis is unavailable.
    Note: Requires Celery worker to be running for async mode.
    """
    task_id = str(uuid.uuid4())
    temp_path = os.path.join(settings.TEMP_PATH, f"{task_id}.jpg")
    date = request.date or datetime.now().strftime('%Y-%m-%d')
    
    try:
        save_base64_image(request.image, temp_path)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid image data: {str(e)}")
    
    # Try Celery first, fall back to synchronous processing
    try:
        from app.tasks.face_recognition import process_attendance_scan
        
        task = process_attendance_scan.delay(
            image_path=temp_path,
            period=request.period,
            date=date,
            section=request.section,
            study_year=request.year,
            branch_id=request.branch_id
        )
        
        return AttendanceScanResponse(
            status="processing",
            task_id=task.id,
            message="Scan started. Poll for status."
        )
    except Exception as celery_error:
        print(f"Celery unavailable ({celery_error}), using synchronous fallback...")
        
        # Synchronous fallback — run face recognition directly
        try:
            from app.utils import face_lib
            from app.utils.helpers import parse_filename
            from app.models.schemas import Student
            
            db_path = settings.DB_PATH
            
            # Create filtered temp DB if filters provided
            import tempfile, shutil
            temp_db_path = None
            
            if request.section or request.year or request.branch_id:
                temp_db_path = tempfile.mkdtemp(prefix="filtered_db_")
                db = next(get_db())
                try:
                    query = db.query(Student)
                    if request.section:
                        query = query.filter(Student.section == request.section)
                    if request.year:
                        query = query.filter(Student.study_year == request.year)
                    if request.branch_id:
                        query = query.filter(Student.branch_id == request.branch_id)
                    
                    filtered_students = query.all()
                    for student in filtered_students:
                        if student.image_path and os.path.exists(student.image_path):
                            dest = os.path.join(temp_db_path, os.path.basename(student.image_path))
                            shutil.copy2(student.image_path, dest)
                    db_path = temp_db_path
                finally:
                    db.close()
            
            matches = face_lib.recognize_faces_in_group(temp_path, db_path)
            
            # Lookup students from matches
            found_students = []
            db = next(get_db())
            try:
                for match in matches:
                    basename = os.path.basename(match['identity'])
                    name_without_ext = os.path.splitext(basename)[0]
                    college_id = name_without_ext.split('_')[0]
                    
                    student = db.query(Student).filter(Student.college_id == college_id).first()
                    if student:
                        found_students.append({
                            "id": student.id,
                            "name": student.name,
                            "roll_number": student.roll_number,
                            "college_id": student.college_id,
                            "section": student.section,
                            "study_year": student.study_year,
                            "distance": match.get('distance', 0)
                        })
            finally:
                db.close()
            
            # Cleanup
            face_lib.clear_all_caches(settings.DB_PATH)
            if temp_db_path and os.path.exists(temp_db_path):
                shutil.rmtree(temp_db_path)
            if os.path.exists(temp_path):
                os.remove(temp_path)
            
            # Store result for polling (use in-memory cache)
            _sync_results[task_id] = {
                "status": "completed",
                "progress": 100,
                "result": {
                    "status": "success",
                    "total_faces_detected": len(found_students),
                    "found_students": found_students,
                    "period": request.period,
                    "date": date
                }
            }
            
            return AttendanceScanResponse(
                status="processing",
                task_id=task_id,
                message="Scan completed (synchronous mode)."
            )
        except Exception as sync_error:
            print(f"Sync fallback error: {sync_error}")
            if os.path.exists(temp_path):
                os.remove(temp_path)
            raise HTTPException(status_code=500, detail=f"Face recognition failed: {str(sync_error)}")


class AttendanceSubmitRequest(BaseModel):
    period: str
    date: str
    study_year: str
    section: str
    student_ids: List[int]
    absent_student_ids: List[int] = []


@router.post("/submit")
async def submit_attendance(
    request: AttendanceSubmitRequest,
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Submit confirmed attendance list."""
    # Get teacher
    teacher = db.query(Teacher).filter(Teacher.access_token == token).first()
    if not teacher:
         auth_token = db.query(AuthToken).filter(AuthToken.token == token, AuthToken.is_active == True).first()
         if auth_token:
             teacher = db.query(Teacher).filter(Teacher.token_id == auth_token.id).first()
    
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher not found")

    # Get or Create Class Session
    class_session = db.query(Class).filter(
        Class.period == request.period,
        Class.date == request.date,
        Class.section == request.section,
        Class.study_year == request.study_year
    ).first()

    if not class_session:
        # Try to find subject from timetable
        from app.models.schemas import TimetableEntry, PeriodSlot
        
        # This is a best-effort subject lookup
        # In a real app we might pass subject_id from frontend if available
        class_session = Class(
            period=request.period,
            date=request.date,
            section=request.section,
            study_year=request.study_year,
            teacher_id=teacher.id
        )
        db.add(class_session)
        db.commit()
        db.refresh(class_session)

    # Process students
    marked_count = 0
    
    for student_id in request.student_ids:
        # Check duplicate
        exists = db.query(Attendance).filter(
            Attendance.student_id == student_id,
            Attendance.class_id == class_session.id
        ).first()
        
        if not exists:
            att = Attendance(
                student_id=student_id,
                class_id=class_session.id,
                time=datetime.now().strftime('%H:%M:%S')
            )
            db.add(att)
            marked_count += 1
            
            # Create Notification with link to rating
            # We assume the frontend handles the "rate" action based on this notification
            notif = Notification(
                title="Attendance Marked",
                message=f"Attendance marked for {request.period}. Tap to rate the class.",
                sender_type="system",
                target_type="student",
                target_student_id=student_id,
                document_path=f"rate:{class_session.id}" # Using document_path to store action link for now
            )
            db.add(notif)
            
    db.commit()
    
    # Auto-mark attendance for students with approved leave covering this date
    try:
        from app.models.schemas import LeaveApplication
        approved_leaves = db.query(LeaveApplication, Student).join(
            Student, LeaveApplication.student_id == Student.id
        ).filter(
            LeaveApplication.status == "approved",
            LeaveApplication.start_date <= request.date,
            LeaveApplication.end_date >= request.date,
            Student.study_year == request.study_year,
            Student.section == request.section
        ).all()
        
        for leave, student in approved_leaves:
            # Skip if already marked (from the regular attendance list)
            already_marked = db.query(Attendance).filter(
                Attendance.student_id == student.id,
                Attendance.class_id == class_session.id
            ).first()
            if not already_marked:
                att = Attendance(
                    student_id=student.id,
                    class_id=class_session.id,
                    time="ON LEAVE"
                )
                db.add(att)
        db.commit()
    except Exception as e:
        print(f"Leave auto-attendance error: {e}")
    
    # Send push notifications to marked students
    try:
        from app.utils.notifications import send_push_notifications
        push_tokens = []
        for student_id in request.student_ids:
            student = db.query(Student).filter(Student.id == student_id).first()
            if student and getattr(student, 'push_token', None):
                push_tokens.append(student.push_token)
        
        if push_tokens:
            send_push_notifications(
                tokens=push_tokens,
                title="Attendance Marked ✅",
                message=f"Your attendance for {request.period} has been marked. Tap to rate the class.",
                data={"type": "attendance", "class_id": class_session.id}
            )
    except Exception as e:
        print(f"Push notification error: {e}")
    
    # Notify absent students
    absent_count = 0
    for student_id in request.absent_student_ids:
        notif = Notification(
            title="Marked Absent",
            message=f"You were marked absent for {request.period} on {request.date}. Contact your teacher if this is incorrect.",
            sender_type="system",
            target_type="student",
            target_student_id=student_id,
        )
        db.add(notif)
        absent_count += 1
    db.commit()
    
    # Send push notifications to absent students
    try:
        from app.utils.notifications import send_push_notifications
        absent_push_tokens = []
        for student_id in request.absent_student_ids:
            student = db.query(Student).filter(Student.id == student_id).first()
            if student and getattr(student, 'push_token', None):
                absent_push_tokens.append(student.push_token)
        
        if absent_push_tokens:
            send_push_notifications(
                tokens=absent_push_tokens,
                title="Marked Absent ❌",
                message=f"You were marked absent for {request.period} on {request.date}. Contact your teacher if this is incorrect.",
                data={"type": "absent", "class_id": class_session.id}
            )
    except Exception as e:
        print(f"Absent push notification error: {e}")
    
    return {
        "status": "success",
        "message": "Attendance submitted successfully",
        "marked_count": marked_count,
        "absent_notified": absent_count,
        "class_id": class_session.id
    }


@router.get("/status/{task_id}", response_model=TaskStatusResponse)
async def get_task_status(task_id: str):
    """Check task status. Checks sync fallback cache first, then Celery."""
    # Check synchronous fallback results first
    if task_id in _sync_results:
        result = _sync_results.pop(task_id)  # One-time retrieval
        return TaskStatusResponse(
            status=result["status"],
            progress=result["progress"],
            result=result.get("result")
        )
    
    try:
        from celery.result import AsyncResult
        task_result = AsyncResult(task_id)
        
        if task_result.state == 'PENDING':
            return TaskStatusResponse(status="pending", progress=10)
        elif task_result.state == 'STARTED':
            return TaskStatusResponse(status="processing", progress=50)
        elif task_result.state == 'SUCCESS':
            return TaskStatusResponse(status="completed", progress=100, result=task_result.result)
        elif task_result.state == 'FAILURE':
            return TaskStatusResponse(status="failed", progress=0, error=str(task_result.info))
        else:
            return TaskStatusResponse(status="processing", progress=25)
    except Exception as e:
        return TaskStatusResponse(status="error", progress=0, error=str(e))

@router.get("/records")
async def get_attendance_records(
    limit: int = 50,
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """
    Get recent attendance records using ORM.
    """
    # Query: Join Attendance -> Student, Attendance -> Class
    results = db.query(Attendance, Student, Class)\
        .join(Student, Attendance.student_id == Student.id)\
        .join(Class, Attendance.class_id == Class.id)\
        .order_by(Class.date.desc(), Attendance.time.desc())\
        .limit(limit)\
        .all()
        
    records_list = []
    for att, stu, cls in results:
        records_list.append({
            "date": cls.date,
            "period": cls.period,
            "roll_number": stu.roll_number,
            "name": stu.name,
            "time": att.time
        })
        
    return {
        "status": "success",
        "count": len(records_list),
        "records": records_list
    }
