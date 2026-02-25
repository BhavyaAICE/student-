"""Attendance scanning routes."""
from fastapi import APIRouter, Depends, HTTPException, Body
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime
import uuid
import os
import threading

from app.dependencies import validate_token
from app.database import get_db
from app.utils.helpers import save_base64_image
from app.config import settings
from app.models.schemas import Attendance, Student, Class, Notification, Teacher, AuthToken

router = APIRouter()

# In-memory cache for synchronous fallback results (when Celery/Redis unavailable)
_sync_results = {}


def _run_face_recognition_background(task_id, temp_path, db_path, section, year, branch_id, period, date, batch=None):
    """
    Runs face recognition in a background thread so the HTTP response
    can return immediately. Results are stored in _sync_results for polling.
    
    Uses pre-computed embeddings when available (fast path), 
    falls back to DeepFace.find() image scanning (slow path).
    """
    import tempfile, shutil, traceback
    from app.utils import face_lib
    from app.utils.helpers import parse_filename
    from app.database import SessionLocal
    from app.models.schemas import Student

    # Convert to absolute paths to avoid CWD issues in threads
    temp_path = os.path.abspath(temp_path)
    db_path = os.path.abspath(db_path)

    print(f"🧵 Background thread started for task {task_id}")
    print(f"   Image: {temp_path} (exists: {os.path.exists(temp_path)})")

    temp_db_path = None
    try:
        _sync_results[task_id] = {"status": "processing", "progress": 25}

        # ── Step 1: Try FAST path (pre-computed embeddings) ──
        db = SessionLocal()
        try:
            query = db.query(Student).filter(Student.face_embedding.isnot(None))
            if section:
                query = query.filter(Student.section == section)
            if year:
                query = query.filter(Student.study_year == year)
            if branch_id:
                query = query.filter(Student.branch_id == branch_id)
            # Filter by sub-batch if specified (not "all")
            if batch and batch.lower() != 'all':
                query = query.filter(Student.batch == batch)
            
            students_with_embeddings = query.all()
        finally:
            db.close()
        
        use_fast_path = len(students_with_embeddings) > 0
        print(f"   Students with embeddings: {len(students_with_embeddings)} → {'FAST path' if use_fast_path else 'SLOW fallback'}")

        _sync_results[task_id] = {"status": "processing", "progress": 50}

        if use_fast_path:
            # ── FAST PATH: pre-computed embeddings ──
            student_embeddings = [
                {
                    'college_id': s.college_id,
                    'student_id': s.id,
                    'embedding': s.face_embedding  # JSON string
                }
                for s in students_with_embeddings
            ]
            
            matches = face_lib.recognize_faces_with_embeddings(temp_path, student_embeddings)
            print(f"   Fast recognition complete: {len(matches)} matches")

            # Build result directly — matches already have student_id and college_id
            found_students = []
            db = SessionLocal()
            try:
                for match in matches:
                    student = db.query(Student).filter(Student.id == match['student_id']).first()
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

        else:
            # ── SLOW FALLBACK: old DeepFace.find() with image copying ──
            print(f"   DB: {db_path} (exists: {os.path.exists(db_path)})")
            if os.path.exists(db_path):
                db_files = [f for f in os.listdir(db_path) if f.endswith(('.jpg', '.jpeg', '.png'))]
                print(f"   DB images: {len(db_files)} → {db_files}")

            if section or year or branch_id:
                temp_db_path = tempfile.mkdtemp(prefix="filtered_db_")
                db = SessionLocal()
                try:
                    q = db.query(Student)
                    if section:
                        q = q.filter(Student.section == section)
                    if year:
                        q = q.filter(Student.study_year == year)
                    if branch_id:
                        q = q.filter(Student.branch_id == branch_id)
                    if batch and batch.lower() != 'all':
                        q = q.filter(Student.batch == batch)
                    filtered_students = q.all()
                    print(f"   Filtered students: {len(filtered_students)}")
                    for student in filtered_students:
                        if student.image_path and os.path.exists(student.image_path):
                            dest = os.path.join(temp_db_path, os.path.basename(student.image_path))
                            shutil.copy2(student.image_path, dest)
                    db_path = temp_db_path
                finally:
                    db.close()

            matches = face_lib.recognize_faces_in_group(temp_path, db_path)
            print(f"   Face recognition complete: {len(matches)} matches")

            found_students = []
            db = SessionLocal()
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

        _sync_results[task_id] = {
            "status": "completed",
            "progress": 100,
            "result": {
                "status": "success",
                "total_faces_detected": len(found_students),
                "found_students": found_students,
                "period": period,
                "date": date
            }
        }
        print(f"✅ Background scan {task_id} complete: {len(found_students)} students found")

        # ── Send immediate push notifications to AI-detected students ──
        try:
            from app.utils.notifications import send_push_notifications
            db = SessionLocal()
            push_tokens = []
            for fs in found_students:
                student = db.query(Student).filter(Student.id == fs['id']).first()
                if student and getattr(student, 'push_token', None):
                    push_tokens.append(student.push_token)
            db.close()

            if push_tokens:
                send_push_notifications(
                    tokens=push_tokens,
                    title="✅ Attendance Detected",
                    message=f"AI detected you as present for {period}. Your teacher will confirm shortly.",
                    data={"type": "ai_detection", "period": period}
                )
                print(f"📲 Sent AI detection notifications to {len(push_tokens)} students")
        except Exception as e:
            print(f"⚠️ AI detection notification error: {e}")

    except Exception as e:
        print(f"❌ Background scan error: {e}")
        traceback.print_exc()
        # Cleanup on error
        if temp_db_path and os.path.exists(temp_db_path):
            shutil.rmtree(temp_db_path)
        if os.path.exists(temp_path):
            os.remove(temp_path)
        _sync_results[task_id] = {
            "status": "failed",
            "progress": 0,
            "error": str(e)
        }


class AttendanceScanRequest(BaseModel):
    image: str
    period: str
    date: Optional[str] = None
    section: Optional[str] = None  # Filter by section
    year: Optional[str] = None     # Filter by year
    branch_id: Optional[int] = None # Filter by branch
    batch: Optional[str] = None    # Filter by sub-batch (NULL/"all" = all students)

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
    Falls back to background thread processing if Celery/Redis is unavailable.
    Note: Requires Celery worker to be running for async mode.
    """
    task_id = str(uuid.uuid4())
    temp_path = os.path.join(settings.TEMP_PATH, f"{task_id}.jpg")
    date = request.date or datetime.now().strftime('%Y-%m-%d')
    
    try:
        save_base64_image(request.image, temp_path)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid image data: {str(e)}")
    
    # Try Celery first, fall back to background thread processing
    try:
        from app.tasks.face_recognition import process_attendance_scan
        
        task = process_attendance_scan.delay(
            image_path=temp_path,
            period=request.period,
            date=date,
            section=request.section,
            study_year=request.year,
            branch_id=request.branch_id,
            batch=request.batch
        )
        
        return AttendanceScanResponse(
            status="processing",
            task_id=task.id,
            message="Scan started. Poll for status."
        )
    except Exception as celery_error:
        print(f"Celery unavailable ({celery_error}), using background thread fallback...")
        
        # Background thread fallback — run face recognition in a thread and return immediately
        thread = threading.Thread(
            target=_run_face_recognition_background,
            args=(task_id, temp_path, settings.DB_PATH, request.section, request.year,
                  request.branch_id, request.period, date, request.batch),
            daemon=True
        )
        thread.start()

        return AttendanceScanResponse(
            status="processing",
            task_id=task_id,
            message="Scan started (background mode). Poll for status."
        )


# ── Batch Scan (multiple images at once) ──

class BatchScanRequest(BaseModel):
    images: List[str]  # List of base64-encoded images
    period: str
    date: Optional[str] = None
    section: Optional[str] = None
    year: Optional[str] = None
    branch_id: Optional[int] = None
    batch: Optional[str] = None    # Filter by sub-batch


def _run_batch_face_recognition_background(task_id, temp_paths, db_path, section, year, branch_id, period, date, batch=None):
    """
    Runs batch face recognition on MULTIPLE images in a background thread.
    Uses parallel detection + single-pass vectorized matching for speed.
    """
    import traceback
    from app.utils import face_lib
    from app.database import SessionLocal
    from app.models.schemas import Student

    # Convert to absolute paths
    temp_paths = [os.path.abspath(p) for p in temp_paths]
    db_path = os.path.abspath(db_path)

    print(f"🧵 Batch background thread started for task {task_id}")
    print(f"   Images: {len(temp_paths)}")

    try:
        _sync_results[task_id] = {"status": "processing", "progress": 10}

        # Fetch students with embeddings
        db = SessionLocal()
        try:
            query = db.query(Student).filter(Student.face_embedding.isnot(None))
            if section:
                query = query.filter(Student.section == section)
            if year:
                query = query.filter(Student.study_year == year)
            if branch_id:
                query = query.filter(Student.branch_id == branch_id)
            if batch and batch.lower() != 'all':
                query = query.filter(Student.batch == batch)
            students_with_embeddings = query.all()
        finally:
            db.close()

        _sync_results[task_id] = {"status": "processing", "progress": 30}

        if len(students_with_embeddings) > 0:
            # ── FAST BATCH PATH ──
            student_embeddings = [
                {
                    'college_id': s.college_id,
                    'student_id': s.id,
                    'embedding': s.face_embedding
                }
                for s in students_with_embeddings
            ]

            _sync_results[task_id] = {"status": "processing", "progress": 50}

            matches = face_lib.recognize_faces_batch_with_embeddings(
                temp_paths, student_embeddings
            )
            print(f"   Batch recognition complete: {len(matches)} matches")

            found_students = []
            db = SessionLocal()
            try:
                for match in matches:
                    student = db.query(Student).filter(Student.id == match['student_id']).first()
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

        else:
            # ── SLOW FALLBACK: process each image individually ──
            print("   No embeddings — falling back to sequential processing")
            found_students = []
            all_found_ids = set()

            for i, temp_path in enumerate(temp_paths):
                _sync_results[task_id] = {
                    "status": "processing",
                    "progress": 30 + int(60 * (i / len(temp_paths)))
                }
                try:
                    matches = face_lib.recognize_faces_in_group(temp_path, db_path)
                    db = SessionLocal()
                    try:
                        for match in matches:
                            basename = os.path.basename(match['identity'])
                            name_without_ext = os.path.splitext(basename)[0]
                            college_id = name_without_ext.split('_')[0]
                            student = db.query(Student).filter(Student.college_id == college_id).first()
                            if student and student.id not in all_found_ids:
                                all_found_ids.add(student.id)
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
                except Exception as e:
                    print(f"   Image {i+1} failed: {e}")

        # Cleanup
        face_lib.clear_all_caches(db_path)
        for p in temp_paths:
            if os.path.exists(p):
                os.remove(p)

        _sync_results[task_id] = {
            "status": "completed",
            "progress": 100,
            "result": {
                "status": "success",
                "total_faces_detected": len(found_students),
                "found_students": found_students,
                "period": period,
                "date": date,
                "images_processed": len(temp_paths)
            }
        }
        print(f"✅ Batch scan {task_id} complete: {len(found_students)} students from {len(temp_paths)} images")

        # Push notifications to detected students
        try:
            from app.utils.notifications import send_push_notifications
            db = SessionLocal()
            push_tokens = []
            for fs in found_students:
                student = db.query(Student).filter(Student.id == fs['id']).first()
                if student and getattr(student, 'push_token', None):
                    push_tokens.append(student.push_token)
            db.close()

            if push_tokens:
                send_push_notifications(
                    tokens=push_tokens,
                    title="✅ Attendance Detected",
                    message=f"AI detected you as present for {period}. Your teacher will confirm shortly.",
                    data={"type": "ai_detection", "period": period}
                )
                print(f"📲 Sent AI detection notifications to {len(push_tokens)} students")
        except Exception as e:
            print(f"⚠️ AI detection notification error: {e}")

    except Exception as e:
        print(f"❌ Batch scan error: {e}")
        import traceback
        traceback.print_exc()
        for p in temp_paths:
            if os.path.exists(p):
                os.remove(p)
        _sync_results[task_id] = {
            "status": "failed",
            "progress": 0,
            "error": str(e)
        }


@router.post("/scan-batch", response_model=AttendanceScanResponse)
async def scan_attendance_batch(
    request: BatchScanRequest,
    token: str = Depends(validate_token)
):
    """
    Batch attendance scan — accepts multiple images and processes them together.
    All images are detected in parallel, results are deduplicated and merged.
    Much faster than sending images one-by-one.
    """
    if not request.images or len(request.images) == 0:
        raise HTTPException(status_code=400, detail="No images provided")

    if len(request.images) > 10:
        raise HTTPException(status_code=400, detail="Maximum 10 images per batch")

    task_id = str(uuid.uuid4())
    date = request.date or datetime.now().strftime('%Y-%m-%d')

    # Save all images to temp
    temp_paths = []
    try:
        for i, img_b64 in enumerate(request.images):
            temp_path = os.path.join(settings.TEMP_PATH, f"{task_id}_{i}.jpg")
            save_base64_image(img_b64, temp_path)
            temp_paths.append(temp_path)
    except Exception as e:
        # Cleanup on error
        for p in temp_paths:
            if os.path.exists(p):
                os.remove(p)
        raise HTTPException(status_code=400, detail=f"Invalid image data: {str(e)}")

    # Run batch processing in background thread
    thread = threading.Thread(
        target=_run_batch_face_recognition_background,
        args=(task_id, temp_paths, settings.DB_PATH, request.section, request.year,
              request.branch_id, request.period, date, request.batch),
        daemon=True
    )
    thread.start()

    return AttendanceScanResponse(
        status="processing",
        task_id=task_id,
        message=f"Batch scan started ({len(request.images)} images). Poll for status."
    )


class AttendanceSubmitRequest(BaseModel):
    period: str
    date: str
    study_year: str
    section: str
    student_ids: List[int]
    absent_student_ids: List[int] = []
    subject_id: Optional[int] = None  # Link class to subject for attendance stats
    overwrite: Optional[bool] = False  # If True, delete old attendance and re-mark
    already_notified_ids: List[int] = []  # Students already notified (AI/manual), skip re-notifying
    batch: Optional[str] = None  # Sub-batch this class is for (NULL = all)


@router.get("/check-existing")
async def check_existing_attendance(
    period: str,
    date: str,
    section: str,
    study_year: str,
    batch: Optional[str] = None,
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Check if attendance was already submitted for this slot."""
    query = db.query(Class).filter(
        Class.period == period,
        Class.date == date,
        Class.section == section,
        Class.study_year == study_year
    )
    if batch:
        query = query.filter(Class.batch == batch)
    else:
        query = query.filter(Class.batch.is_(None))
    class_session = query.first()
    
    if not class_session:
        return {"exists": False}
    
    attendance_count = db.query(Attendance).filter(
        Attendance.class_id == class_session.id
    ).count()
    
    if attendance_count == 0:
        return {"exists": False}
    
    # Get teacher who submitted
    teacher_name = "Unknown"
    if class_session.teacher_id:
        teacher = db.query(Teacher).filter(Teacher.id == class_session.teacher_id).first()
        if teacher:
            teacher_name = teacher.name
    
    return {
        "exists": True,
        "marked_count": attendance_count,
        "teacher_name": teacher_name,
        "class_id": class_session.id
    }


@router.post("/notify-mark")
async def notify_mark_present(
    student_id: int = Body(...),
    period: str = Body(...),
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Send a push notification when teacher manually marks a student present on roster."""
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    
    if getattr(student, 'push_token', None):
        try:
            from app.utils.notifications import send_push_notifications
            send_push_notifications(
                tokens=[student.push_token],
                title="✅ Marked Present",
                message=f"Your teacher marked you present for {period}.",
                data={"type": "manual_mark", "period": period}
            )
        except Exception as e:
            print(f"⚠️ Manual mark notification error: {e}")
    
    return {"status": "ok"}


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
    class_query = db.query(Class).filter(
        Class.period == request.period,
        Class.date == request.date,
        Class.section == request.section,
        Class.study_year == request.study_year
    )
    if request.batch:
        class_query = class_query.filter(Class.batch == request.batch)
    else:
        class_query = class_query.filter(Class.batch.is_(None))
    class_session = class_query.first()

    if not class_session:
        # Resolve subject_id: prefer frontend-provided, fallback to timetable lookup
        resolved_subject_id = request.subject_id
        if not resolved_subject_id:
            from app.models.schemas import TimetableEntry, PeriodSlot, Subject
            today_weekday = datetime.now().weekday()
            # Try to find subject from timetable by matching teacher + day + section
            entry = db.query(TimetableEntry).filter(
                TimetableEntry.teacher_id == teacher.id,
                TimetableEntry.day_of_week == today_weekday,
                TimetableEntry.study_year == request.study_year,
                TimetableEntry.section == request.section
            ).first()
            if entry and entry.subject_id:
                resolved_subject_id = entry.subject_id

        class_session = Class(
            period=request.period,
            date=request.date,
            section=request.section,
            study_year=request.study_year,
            batch=request.batch,
            teacher_id=teacher.id,
            subject_id=resolved_subject_id
        )
        db.add(class_session)
        db.commit()
        db.refresh(class_session)
    elif not class_session.subject_id and request.subject_id:
        # Backfill subject_id on existing class records missing it
        class_session.subject_id = request.subject_id
        db.commit()

    # ── Overwrite mode: delete old records before re-marking ──
    if request.overwrite and class_session:
        # Delete old attendance records
        old_count = db.query(Attendance).filter(
            Attendance.class_id == class_session.id
        ).delete()
        
        # Delete old "Attendance Marked" / "Marked Absent" notifications for this session
        db.query(Notification).filter(
            Notification.document_path == f"rate:{class_session.id}"
        ).delete()
        db.query(Notification).filter(
            Notification.message.contains(f"{request.period} on {request.date}"),
            Notification.title == "Marked Absent"
        ).delete()
        
        db.commit()
        print(f"🔄 Overwrite: deleted {old_count} old attendance records for class {class_session.id}")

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
            
            # Only create notification + push if student wasn't already notified by AI/manual
            if student_id not in set(request.already_notified_ids):
                # Create Notification with link to rating
                notif = Notification(
                    title="Attendance Marked",
                    message=f"Attendance marked for {request.period}. Tap to rate the class.",
                    sender_type="system",
                    target_type="student",
                    target_student_id=student_id,
                    document_path=f"rate:{class_session.id}"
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
    # Check background thread / sync fallback results first
    if task_id in _sync_results:
        result = _sync_results[task_id]
        # Remove from cache after 60s grace period (avoids race on retry/re-render)
        if result["status"] in ("completed", "failed"):
            import time
            finished_at = result.get("_finished_at")
            if not finished_at:
                result["_finished_at"] = time.time()
            elif time.time() - finished_at > 60:
                _sync_results.pop(task_id, None)
        return TaskStatusResponse(
            status=result["status"],
            progress=result["progress"],
            result=result.get("result"),
            error=result.get("error")
        )
    
    try:
        from app.tasks.face_recognition import celery_app
        task_result = celery_app.AsyncResult(task_id)
        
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
