"""Student portal routes - Login, subjects, attendance stats, assignments, materials."""
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.orm import Session
from sqlalchemy import func
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime
import hashlib
import os
import uuid

from app.database import get_db
from app.dependencies import validate_token
from app.models.schemas import (
    Student, Subject, Class, Attendance, Assignment, StudyMaterial, 
    SubjectTeacher, Marks, LeaveApplication, FacultyRating, Notification, Teacher
)

router = APIRouter()


class StudentLoginRequest(BaseModel):
    """Student login request."""
    college_id: str
    password: Optional[str] = None  # Optional for now, can be made required later


class StudentLoginResponse(BaseModel):
    """Student login response."""
    status: str
    student_id: int
    name: str
    college_id: str
    section: str
    study_year: str
    batch_year: str
    token: str  # Session token


class SubjectStats(BaseModel):
    """Subject with attendance statistics."""
    subject_id: int
    subject_name: str
    subject_code: str
    total_classes: int
    attended_classes: int
    percentage: float
    assignments_count: int
    materials_count: int


# Simple session token generation
def generate_student_token(college_id: str) -> str:
    return hashlib.sha256(f"{college_id}_{datetime.now().isoformat()}".encode()).hexdigest()[:32]


@router.post("/login", response_model=StudentLoginResponse)
async def student_login(request: StudentLoginRequest, db: Session = Depends(get_db)):
    """
    Student login via college_id.
    College ID format: 24cs008, 23ee015, etc.
    """
    student = db.query(Student).filter(Student.college_id == request.college_id).first()
    
    if not student:
        raise HTTPException(status_code=404, detail="Student not found. Please contact admin.")
    
    # Generate session token
    token = generate_student_token(student.college_id)
    
    # Save token to DB
    student.access_token = token
    db.commit()
    
    return StudentLoginResponse(
        status="success",
        student_id=student.id,
        name=student.name,
        college_id=student.college_id,
        section=student.section,
        study_year=student.study_year,
        batch_year=student.batch_year,
        token=token
    )


@router.get("/profile/{college_id}")
async def get_student_profile(college_id: str, db: Session = Depends(get_db), token: str = Depends(validate_token)):
    """Get student profile by college_id."""
    # Auth Check
    token_student = db.query(Student).filter(Student.access_token == token).first()
    if token_student and token_student.college_id != college_id:
        raise HTTPException(status_code=403, detail="Access denied")

    student = db.query(Student).filter(Student.college_id == college_id).first()
    
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    
    return {
        "status": "success",
        "student": {
            "id": student.id,
            "college_id": student.college_id,
            "name": student.name,
            "roll_number": student.roll_number,
            "section": student.section,
            "study_year": student.study_year,
            "batch_year": student.batch_year,
            "registration_date": student.registration_date.isoformat() if student.registration_date else None
        }
    }


@router.get("/subjects/{college_id}")
async def get_student_subjects(college_id: str, db: Session = Depends(get_db), token: str = Depends(validate_token)):
    """
    Get all subjects for a student with attendance statistics.
    Returns: Subject name, total classes held, classes attended, percentage.
    """
    # Auth Check
    token_student = db.query(Student).filter(Student.access_token == token).first()
    if token_student and token_student.college_id != college_id:
        raise HTTPException(status_code=403, detail="Access denied")

    student = db.query(Student).filter(Student.college_id == college_id).first()
    
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    
    # Get subjects for student's branch, year, and section (or common subjects for the year)
    subjects = db.query(Subject).filter(
        Subject.branch_id == student.branch_id,
        Subject.study_year == student.study_year,
        (Subject.section == student.section) | (Subject.section == None)
    ).all()
    
    # Look up mid-term attendance reset date (graceful if column not yet migrated)
    reset_date = None
    try:
        from app.models.schemas import CollegeSettings
        cs = db.query(CollegeSettings).filter(
            CollegeSettings.study_year == student.study_year,
            CollegeSettings.section == student.section
        ).first()
        reset_date = cs.attendance_reset_date if cs else None
    except Exception:
        db.rollback()
    
    subject_stats = []
    
    for subject in subjects:
        # Count total classes for this subject (scoped to student's section)
        total_q = db.query(func.count(Class.id)).filter(
            Class.subject_id == subject.id,
            Class.study_year == student.study_year,
            Class.section == student.section
        )
        if reset_date:
            total_q = total_q.filter(Class.date >= reset_date)
        total_classes = total_q.scalar() or 0
        
        # Count classes attended by this student
        attended_q = db.query(func.count(Attendance.id)).join(
            Class, Attendance.class_id == Class.id
        ).filter(
            Attendance.student_id == student.id,
            Class.subject_id == subject.id
        )
        if reset_date:
            attended_q = attended_q.filter(Class.date >= reset_date)
        attended_classes = attended_q.scalar() or 0
        
        # Calculate percentage
        percentage = (attended_classes / total_classes * 100) if total_classes > 0 else 0.0
        
        # Count assignments
        assignments_count = db.query(func.count(Assignment.id)).filter(
            Assignment.subject_id == subject.id
        ).scalar() or 0
        
        # Count study materials
        materials_count = db.query(func.count(StudyMaterial.id)).filter(
            StudyMaterial.subject_id == subject.id
        ).scalar() or 0
        
        subject_stats.append({
            "subject_id": subject.id,
            "subject_name": subject.name,
            "subject_code": subject.code,
            "total_classes": total_classes,
            "attended_classes": attended_classes,
            "percentage": round(percentage, 1),
            "assignments_count": assignments_count,
            "materials_count": materials_count
        })
    
    return {
        "status": "success",
        "student_name": student.name,
        "study_year": student.study_year,
        "section": student.section,
        "subjects": subject_stats
    }


@router.get("/subjects/{college_id}/{subject_id}/assignments")
async def get_subject_assignments(
    college_id: str, 
    subject_id: int, 
    db: Session = Depends(get_db),
    token: str = Depends(validate_token)
):
    """Get all assignments for a subject."""
    # Auth Check
    token_student = db.query(Student).filter(Student.access_token == token).first()
    if token_student and token_student.college_id != college_id:
        raise HTTPException(status_code=403, detail="Access denied")

    student = db.query(Student).filter(Student.college_id == college_id).first()
    
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    
    import logging
    logger = logging.getLogger(__name__)
    logger.info(f"[SUBJECT ASSIGNMENTS DEBUG] Student: {student.name}, Year: {student.study_year}, Section: {student.section}")
    logger.info(f"[SUBJECT ASSIGNMENTS DEBUG] Subject ID: {subject_id}")

    # Check total for this subject
    total_subj_assignments = db.query(Assignment).filter(Assignment.subject_id == subject_id).all()
    logger.info(f"[SUBJECT DEBUG] Total assignments for subject {subject_id}: {len(total_subj_assignments)}")
    for a in total_subj_assignments:
        logger.info(f"  - ID={a.id}, Title='{a.title}', Year='{a.study_year}', Section='{a.section}'")

    from sqlalchemy import or_
    # Get assignments for this subject, year, and section (or common)
    # Note: section can be NULL, empty string, "null", or "None" when subject has no section
    assignments = db.query(Assignment).filter(
        Assignment.subject_id == subject_id,
        Assignment.study_year == student.study_year,
        or_(Assignment.section == student.section, Assignment.section == None, Assignment.section == "", Assignment.section == "null", Assignment.section == "None")
    ).order_by(Assignment.created_at.desc()).all()
    
    logger.info(f"[SUBJECT DEBUG] Filtered count: {len(assignments)}")
    
    return {
        "status": "success",
        "count": len(assignments),
        "student_debug": {
            "study_year": student.study_year,
            "section": student.section,
            "subject_id": subject_id
        },
        "assignments": [
            {
                "id": a.id,
                "title": a.title,
                "description": a.description,
                "image_url": f"/uploads/assignments/{os.path.basename(a.image_path)}" if a.image_path else None,
                "due_date": a.due_date,
                "created_at": a.created_at.isoformat() if a.created_at else None
            }
            for a in assignments
        ]
    }


@router.get("/assignments/{college_id}")
async def get_all_student_assignments(
    college_id: str,
    db: Session = Depends(get_db),
    token: str = Depends(validate_token)
):
    """Get all assignments for a student's year/section across all subjects."""
    # Auth Check
    token_student = db.query(Student).filter(Student.access_token == token).first()
    if token_student and token_student.college_id != college_id:
        raise HTTPException(status_code=403, detail="Access denied")

    student = db.query(Student).filter(Student.college_id == college_id).first()
    
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    
    import logging
    logger = logging.getLogger(__name__)
    logger.info(f"[ASSIGNMENTS DEBUG] Student: {student.name}, college_id: {student.college_id}")
    logger.info(f"[ASSIGNMENTS DEBUG] Student study_year='{student.study_year}', section='{student.section}'")
    
    # Get all assignments - check total count first
    all_assignments = db.query(Assignment).all()
    logger.info(f"[ASSIGNMENTS DEBUG] Total assignments in DB: {len(all_assignments)}")
    for a in all_assignments:
        logger.info(f"[ASSIGNMENTS DEBUG]   Assignment id={a.id}, title='{a.title}', study_year='{a.study_year}', section='{a.section}'")
    
    # Filter assignments matching student's year and section
    from sqlalchemy import or_
    # Note: section can be NULL, empty string, "null", or "None" when subject has no section
    assignments = db.query(Assignment).filter(
        Assignment.study_year == student.study_year,
        or_(Assignment.section == student.section, Assignment.section == None, Assignment.section == "", Assignment.section == "null", Assignment.section == "None")
    ).order_by(Assignment.created_at.desc()).all()
    
    logger.info(f"[ASSIGNMENTS DEBUG] Filtered assignments count: {len(assignments)}")
    
    return {
        "status": "success",
        "count": len(assignments),
        "student_debug": {
            "study_year": student.study_year,
            "section": student.section,
            "total_in_db": len(all_assignments),
        },
        "assignments": [
            {
                "id": a.id,
                "subject_name": a.subject.name if a.subject else "Unknown",
                "title": a.title,
                "description": a.description,
                "image_url": f"/uploads/assignments/{os.path.basename(a.image_path)}" if a.image_path else None,
                "due_date": a.due_date,
                "study_year": a.study_year,
                "section": a.section,
                "created_at": a.created_at.isoformat() if a.created_at else None
            }
            for a in assignments
        ]
    }


@router.get("/subjects/{college_id}/{subject_id}/materials")
async def get_subject_materials(
    college_id: str, 
    subject_id: int, 
    db: Session = Depends(get_db),
    token: str = Depends(validate_token)
):
    """Get all study materials for a subject."""
    # Auth Check
    token_student = db.query(Student).filter(Student.access_token == token).first()
    if token_student and token_student.college_id != college_id:
        raise HTTPException(status_code=403, detail="Access denied")

    student = db.query(Student).filter(Student.college_id == college_id).first()
    
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    
    import logging
    logger = logging.getLogger(__name__)

    logger.info(f"[SUBJECT MATERIALS DEBUG] Subject ID: {subject_id}")
    
    from sqlalchemy import or_
    # Get materials for this subject, year, and section
    # Note: section can be NULL, empty string, "null", or "None" when subject has no section
    materials = db.query(StudyMaterial).filter(
        StudyMaterial.subject_id == subject_id,
        StudyMaterial.study_year == student.study_year,
        or_(StudyMaterial.section == student.section, StudyMaterial.section == None, StudyMaterial.section == "", StudyMaterial.section == "null", StudyMaterial.section == "None")
    ).order_by(StudyMaterial.created_at.desc()).all()
    
    logger.info(f"[SUBJECT MATERIALS DEBUG] Filtered materials count: {len(materials)}")
    
    return {
        "status": "success",
        "count": len(materials),
        "student_debug": {
            "study_year": student.study_year,
            "section": student.section,
            "subject_id": subject_id
        },
        "materials": [
            {
                "id": m.id,
                "title": m.title,
                "description": m.description,
                "file_url": f"/uploads/materials/{os.path.basename(m.file_path)}" if m.file_path else None,
                "file_type": m.file_type,
                "created_at": m.created_at.isoformat() if m.created_at else None
            }
            for m in materials
        ]
    }


@router.get("/attendance-summary/{college_id}")
async def get_attendance_summary(college_id: str, db: Session = Depends(get_db), token: str = Depends(validate_token)):
    """
    Get overall attendance summary for a student.
    Returns: Overall percentage, subject-wise breakdown, recent attendance.
    """
    # Auth Check
    token_student = db.query(Student).filter(Student.access_token == token).first()
    if token_student and token_student.college_id != college_id:
        raise HTTPException(status_code=403, detail="Access denied")

    student = db.query(Student).filter(Student.college_id == college_id).first()
    
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    
    # Look up mid-term attendance reset date (graceful if column not yet migrated)
    reset_date = None
    try:
        from app.models.schemas import CollegeSettings
        cs = db.query(CollegeSettings).filter(
            CollegeSettings.study_year == student.study_year,
            CollegeSettings.section == student.section
        ).first()
        reset_date = cs.attendance_reset_date if cs else None
    except Exception:
        db.rollback()
    
    # Get total classes for student's year/section
    total_q = db.query(func.count(Class.id)).filter(
        Class.study_year == student.study_year,
        Class.section == student.section
    )
    if reset_date:
        total_q = total_q.filter(Class.date >= reset_date)
    total_classes = total_q.scalar() or 0
    
    # Get total attended
    attended_q = db.query(func.count(Attendance.id)).join(
        Class, Attendance.class_id == Class.id
    ).filter(
        Attendance.student_id == student.id
    )
    if reset_date:
        attended_q = attended_q.filter(Class.date >= reset_date)
    attended = attended_q.scalar() or 0
    
    overall_percentage = (attended / total_classes * 100) if total_classes > 0 else 0.0
    
    # Get recent attendance (last 10)
    recent = db.query(Attendance, Class).join(
        Class, Attendance.class_id == Class.id
    ).filter(
        Attendance.student_id == student.id
    ).order_by(Class.date.desc()).limit(10).all()
    
    recent_records = [
        {
            "date": cls.date,
            "period": cls.period,
            "time": att.time
        }
        for att, cls in recent
    ]
    
    return {
        "status": "success",
        "student_name": student.name,
        "total_classes": total_classes,
        "attended_classes": attended,
        "overall_percentage": round(overall_percentage, 1),
        "recent_attendance": recent_records
    }


@router.get("/marks/{college_id}")
async def get_student_marks(
    college_id: str,
    exam_type: Optional[str] = None,
    db: Session = Depends(get_db),
    token: str = Depends(validate_token)
):
    """
    Get student's marks for all subjects.
    Optionally filter by exam_type (mid1, mid2).
    """
    student = db.query(Student).filter(Student.college_id == college_id).first()
    
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    
    query = db.query(Marks, Subject).join(
        Subject, Marks.subject_id == Subject.id
    ).filter(Marks.student_id == student.id)
    
    if exam_type:
        query = query.filter(Marks.exam_type == exam_type)
    
    results = query.order_by(Subject.name, Marks.exam_type).all()
    
    # Group by subject
    by_subject = {}
    for m, s in results:
        if s.id not in by_subject:
            by_subject[s.id] = {
                "subject_id": s.id,
                "subject_name": s.name,
                "subject_code": s.code,
                "mid1": None,
                "mid2": None
            }
        
        mark_data = {
            "marks": m.marks,
            "max_marks": m.max_marks,
            "percentage": round((m.marks / m.max_marks) * 100, 1) if m.max_marks else 0,
            "remarks": m.remarks,
            "updated_at": m.updated_at.isoformat() if m.updated_at else (m.created_at.isoformat() if m.created_at else None)
        }
        
        if m.exam_type == "mid1":
            by_subject[s.id]["mid1"] = mark_data
        elif m.exam_type == "mid2":
            by_subject[s.id]["mid2"] = mark_data
    
    # Find the latest update timestamp across all marks
    latest_update = None
    for m, s in results:
        ts = m.updated_at or m.created_at
        if ts and (latest_update is None or ts > latest_update):
            latest_update = ts
    
    return {
        "status": "success",
        "student_name": student.name,
        "college_id": student.college_id,
        "marks_by_subject": list(by_subject.values()),
        "latest_update": latest_update.isoformat() if latest_update else None
    }


# ==================== Leave Application Endpoints ====================

class LeaveApplicationRequest(BaseModel):
    """Leave application request."""
    reason: str
    start_date: str  # "2024-01-15"
    end_date: str    # "2024-01-17"


@router.post("/leave/{college_id}")
async def apply_leave(
    college_id: str,
    reason: str = Form(...),
    start_date: str = Form(...),
    end_date: str = Form(...),
    certificate: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
    token: str = Depends(validate_token)
):
    """Submit a leave application."""
    student = db.query(Student).filter(Student.college_id == college_id).first()
    
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    
    # Find ALL batch admins for this student's section and year (supports multiple admins)
    from app.models.schemas import BatchAdminAssignment
    batch_admin_assignments = db.query(BatchAdminAssignment).filter(
        BatchAdminAssignment.section == student.section,
        BatchAdminAssignment.study_year == student.study_year
    ).all()
    batch_admins = [a.teacher for a in batch_admin_assignments]

    # Fallback: if join table is empty, try legacy inline fields
    if not batch_admins:
        legacy_admin = db.query(Teacher).filter(
            Teacher.is_batch_admin == True,
            Teacher.batch_admin_section == student.section,
            Teacher.batch_admin_year == student.study_year
        ).first()
        if legacy_admin:
            batch_admins = [legacy_admin]

    # Handle certificate upload
    certificate_path = None
    if certificate:
        db_path = os.getenv("DB_PATH", "./database")
        leaves_dir = os.path.join(db_path, "leaves")
        os.makedirs(leaves_dir, exist_ok=True)
        
        file_ext = certificate.filename.split(".")[-1] if "." in (certificate.filename or "") else "jpg"
        filename = f"leave_{student.id}_{uuid.uuid4().hex[:8]}.{file_ext}"
        certificate_path = os.path.join(leaves_dir, filename)
        
        import shutil
        with open(certificate_path, "wb") as buffer:
            shutil.copyfileobj(certificate.file, buffer)
    
    # Use first batch admin as primary (for backward-compat field)
    primary_admin = batch_admins[0] if batch_admins else None

    leave_app = LeaveApplication(
        student_id=student.id,
        reason=reason,
        start_date=start_date,
        end_date=end_date,
        batch_admin_id=primary_admin.id if primary_admin else None,
        certificate_path=certificate_path
    )
    
    db.add(leave_app)
    db.commit()
    db.refresh(leave_app)
    
    # Notify ALL batch admins about the new leave request
    for admin in batch_admins:
        notification = Notification(
            title="📋 New Leave Application",
            message=f"{student.name} ({student.college_id.upper()}) has applied for leave from {start_date} to {end_date}. Reason: {reason[:100]}",
            sender_type="student",
            target_type="batch_admin",
            target_year=student.study_year,
            target_section=student.section,
        )
        db.add(notification)
    db.commit()

    
    return {
        "status": "success",
        "message": "Leave application submitted",
        "application_id": leave_app.id
    }


@router.get("/leave/{college_id}")
async def get_leave_applications(college_id: str, db: Session = Depends(get_db), token: str = Depends(validate_token)):
    """Get all leave applications for a student."""
    student = db.query(Student).filter(Student.college_id == college_id).first()
    
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    
    applications = db.query(LeaveApplication).filter(
        LeaveApplication.student_id == student.id
    ).order_by(LeaveApplication.created_at.desc()).all()
    
    return {
        "status": "success",
        "applications": [
            {
                "id": app.id,
                "reason": app.reason,
                "start_date": app.start_date,
                "end_date": app.end_date,
                "status": app.status,
                "admin_remarks": app.admin_remarks,
                "processed_by": app.batch_admin.name if app.batch_admin else None,
                "processed_at": app.processed_at.isoformat() if app.processed_at else None,
                "created_at": app.created_at.isoformat() if app.created_at else None
            }
            for app in applications
        ]
    }


# ==================== Faculty Rating Endpoints ====================

class FacultyRatingRequest(BaseModel):
    """Faculty rating request."""
    student_id: int
    class_id: int
    teacher_id: Optional[int] = None
    rating: int  # 1-10
    comment: Optional[str] = None


@router.post("/rate-faculty")
async def submit_faculty_rating(request: FacultyRatingRequest, db: Session = Depends(get_db), token: str = Depends(validate_token)):
    """Submit rating for faculty after attendance."""
    # Look up teacher_id from class if not provided
    teacher_id = request.teacher_id
    if not teacher_id:
        cls = db.query(Class).filter(Class.id == request.class_id).first()
        if not cls:
            raise HTTPException(status_code=404, detail="Class not found")
        teacher_id = cls.teacher_id

    # Check if already rated
    existing = db.query(FacultyRating).filter(
        FacultyRating.student_id == request.student_id,
        FacultyRating.class_id == request.class_id
    ).first()
    
    if existing:
        raise HTTPException(status_code=400, detail="Already rated for this class")
    
    if not (1 <= request.rating <= 10):
        raise HTTPException(status_code=400, detail="Rating must be between 1 and 10")
    
    rating = FacultyRating(
        teacher_id=teacher_id,
        student_id=request.student_id,
        class_id=request.class_id,
        rating=request.rating,
        comment=request.comment
    )
    
    db.add(rating)
    db.commit()
    
    return {"status": "success", "message": "Rating submitted successfully", "rating": request.rating}



@router.get("/pending-ratings/{student_id}")
async def get_pending_ratings(student_id: int, db: Session = Depends(get_db), token: str = Depends(validate_token)):
    """Get classes where student attended but hasn't rated yet."""
    attended_classes = db.query(Class).join(
        Attendance, Class.id == Attendance.class_id
    ).filter(Attendance.student_id == student_id).all()
    
    pending = []
    for cls in attended_classes:
        existing_rating = db.query(FacultyRating).filter(
            FacultyRating.student_id == student_id,
            FacultyRating.class_id == cls.id
        ).first()
        
        if not existing_rating:
            teacher = db.query(Teacher).filter(Teacher.id == cls.teacher_id).first()
            subject = db.query(Subject).filter(Subject.id == cls.subject_id).first()
            
            pending.append({
                "class_id": cls.id,
                "teacher_id": cls.teacher_id,
                "teacher_name": teacher.name if teacher else "Unknown",
                "subject_id": cls.subject_id,
                "subject_name": subject.name if subject else "Unknown",
                "subject_code": subject.code if subject else "N/A",
                "date": cls.date.isoformat() if hasattr(cls.date, 'isoformat') else str(cls.date),
                "period": cls.period,
                "section": cls.section,
                "study_year": cls.study_year
            })
    
    return {"status": "success", "pending_ratings": pending, "count": len(pending)}





# ==================== Photo Update Endpoint ====================

@router.post("/update-photo/{college_id}")
async def update_student_photo(college_id: str, db: Session = Depends(get_db), token: str = Depends(validate_token)):
    """Update student photo (placeholder - actual file handling in separate endpoint)."""
    student = db.query(Student).filter(Student.college_id == college_id).first()
    
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    
    # Note: Actual photo upload will be handled with FastAPI's File/UploadFile
    # This is a placeholder endpoint
    return {
        "status": "success",
        "message": "Photo update endpoint ready",
        "student_id": student.id
    }


# ==================== Timetable Endpoint ====================

@router.get("/timetable/{college_id}")
async def get_student_timetable(college_id: str, db: Session = Depends(get_db), token: str = Depends(validate_token)):
    """Get timetable for the student's section."""
    student = db.query(Student).filter(Student.college_id == college_id).first()
    
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    
    from app.models.schemas import PeriodSlot, TimetableEntry, Subject, Teacher, CollegeSettings
    
    # Check if timetable is published
    settings = db.query(CollegeSettings).filter(
        CollegeSettings.study_year == student.study_year,
        CollegeSettings.section == student.section
    ).first()
    
    if not settings or not settings.timetable_published:
        return {
            "status": "success",
            "is_published": False,
            "message": "Timetable not yet published for your section",
            "slots": [],
            "entries": [],
            "version": 0
        }
    
    # Get slots
    slots = db.query(PeriodSlot).filter(
        PeriodSlot.study_year == student.study_year,
        PeriodSlot.section == student.section
    ).order_by(PeriodSlot.slot_number).all()
    
    # Get entries
    entries = db.query(TimetableEntry, Subject, Teacher).join(
        Subject, TimetableEntry.subject_id == Subject.id, isouter=True
    ).join(
        Teacher, TimetableEntry.teacher_id == Teacher.id, isouter=True
    ).filter(
        TimetableEntry.study_year == student.study_year,
        TimetableEntry.section == student.section
    ).all()
    
    return {
        "status": "success",
        "version": settings.timetable_version or 0,
        "slots": [
            {
                "id": s.id,
                "day": s.day_of_week,
                "name": s.slot_name,
                "type": s.slot_type,
                "start": s.start_time,
                "end": s.end_time,
                "duration": s.duration_mins
            }
            for s in slots
        ],
        "entries": [
            {
                "id": e.TimetableEntry.id,
                "day": e.TimetableEntry.day_of_week,
                "slot_id": e.TimetableEntry.period_slot_id,
                "subject_name": e.Subject.name if e.Subject else "Free",
                "teacher_name": e.Teacher.name if e.Teacher else "N/A",
                "room": e.TimetableEntry.room,
                "batch": e.TimetableEntry.batch
            }
            for e in entries
        ]
    }


@router.get("/timetable-version/{college_id}")
async def get_timetable_version(college_id: str, db: Session = Depends(get_db), token: str = Depends(validate_token)):
    """Lightweight endpoint to check current timetable version for auto-refresh polling."""
    student = db.query(Student).filter(Student.college_id == college_id).first()
    
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    
    from app.models.schemas import CollegeSettings
    settings = db.query(CollegeSettings).filter(
        CollegeSettings.study_year == student.study_year,
        CollegeSettings.section == student.section
    ).first()
    
    return {
        "status": "success",
        "version": settings.timetable_version if settings else 0
    }


@router.get("/notifications/{college_id}")
async def get_student_notifications(
    college_id: str,
    db: Session = Depends(get_db),
    token: str = Depends(validate_token)
):
    """Get notifications for a student based on their year/section."""
    student = db.query(Student).filter(Student.college_id == college_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    
    # Get notifications targeted at this student's year/section or "all"
    from sqlalchemy import or_
    from app.models.schemas import DismissedNotification
    from datetime import timedelta
    
    # Auto-cleanup: delete notifications older than 30 days
    cutoff = datetime.utcnow() - timedelta(days=30)
    db.query(Notification).filter(Notification.created_at < cutoff).delete(synchronize_session=False)
    db.commit()
    
    # Subquery: notification IDs this student has dismissed
    dismissed_ids = db.query(DismissedNotification.notification_id).filter(
        DismissedNotification.student_id == student.id
    ).subquery()
    
    notifications = db.query(Notification).filter(
        or_(
            Notification.target_type == "all",
            Notification.target_type == "students",
            (
                (Notification.target_type == "section") &
                (Notification.target_year == student.study_year) &
                (Notification.target_section == student.section)
            ),
            (Notification.target_student_id == student.id),
            (
                (Notification.target_type == "branch") &
                (Notification.target_branch_id == student.branch_id)
            ),
            (
                (Notification.target_type == "year") &
                (Notification.target_year == student.study_year)
            )
        ),
        ~Notification.id.in_(dismissed_ids)  # Exclude dismissed
    ).order_by(Notification.created_at.desc()).limit(50).all()
    
    return {
        "status": "success",
        "notifications": [
            {
                "id": n.id,
                "title": n.title,
                "message": n.message,
                "document_path": n.document_path,
                "created_at": n.created_at.isoformat() if n.created_at else "",
                "is_read": n.is_read
            }
            for n in notifications
        ]
    }


@router.delete("/notifications/{college_id}/{notification_id}")
async def dismiss_student_notification(
    college_id: str,
    notification_id: int,
    db: Session = Depends(get_db),
    token: str = Depends(validate_token)
):
    """Dismiss a notification for this student only (does not affect other students)."""
    from app.models.schemas import DismissedNotification
    
    student = db.query(Student).filter(Student.college_id == college_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    
    # Check if already dismissed
    existing = db.query(DismissedNotification).filter(
        DismissedNotification.student_id == student.id,
        DismissedNotification.notification_id == notification_id
    ).first()
    
    if not existing:
        dismissal = DismissedNotification(
            student_id=student.id,
            notification_id=notification_id
        )
        db.add(dismissal)
        db.commit()
    
    return {"status": "success", "message": "Notification dismissed"}


class PushTokenRequest(BaseModel):
    token: str


@router.put("/push-token/{college_id}")
async def update_push_token(
    college_id: str, 
    request: PushTokenRequest, 
    db: Session = Depends(get_db),
    token: str = Depends(validate_token)
):
    """
    Update student's Expo push token.
    """
    student = db.query(Student).filter(Student.college_id == college_id).first()
    
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    
    student.push_token = request.token
    db.commit()
    
    return {
        "status": "success", 
        "message": "Push token updated"
    }
