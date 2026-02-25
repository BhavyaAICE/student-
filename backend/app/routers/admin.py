"""Admin panel routes for token management and attendance viewing."""
from fastapi import APIRouter, Depends, HTTPException, Response, Cookie, Header
from fastapi.responses import FileResponse
from pydantic import BaseModel
from typing import Optional, List
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.database import get_db
from app.models.schemas import AuthToken, Student, Attendance, Class, Teacher, SubjectTeacher, FacultyRating, Branch
from app.config import settings
from datetime import datetime
import uuid
import os
import json
import pandas as pd
from pathlib import Path
from app.utils.notifications import send_push_notifications

router = APIRouter()


class AdminLoginRequest(BaseModel):
    """Admin login request."""
    password: str


class TokenGenerateRequest(BaseModel):
    """Token generation request."""
    professor_name: str
    subject_ids: Optional[List[int]] = None


class TokenResponse(BaseModel):
    """Token response."""
    status: str
    token: str = None
    name: str = None
    message: str = None


import hashlib

# Simple admin authentication (Stateless)
def get_admin_hash():
    return hashlib.sha256(settings.ADMIN_PASSWORD.encode()).hexdigest()

@router.post("/login")
async def admin_login(request: AdminLoginRequest, response: Response):
    """
    Admin login endpoint.
    """
    if request.password == settings.ADMIN_PASSWORD:
        # Stateless session: Hash of password
        session_token = get_admin_hash()
        
        # Set session cookie
        response.set_cookie(key="admin_session", value=session_token, httponly=True)
        
        return {"status": "success", "message": "Logged in successfully", "session_token": session_token}
    
    raise HTTPException(status_code=401, detail="Invalid password")


@router.post("/logout")
async def admin_logout(response: Response):
    """Admin logout."""
    response.delete_cookie(key="admin_session")
    return {"status": "success", "message": "Logged out"}


def verify_admin_session(
    admin_session: str = Cookie(None),
    x_admin_token: str = Header(None)
):
    """Verify admin session via Cookie OR Header. Accepts both admin and super admin tokens."""
    admin_hash = get_admin_hash()
    super_admin_hash = hashlib.sha256(settings.SUPER_ADMIN_PASSWORD.encode()).hexdigest()
    
    token = admin_session or x_admin_token
    
    if not token or token not in (admin_hash, super_admin_hash):
        raise HTTPException(status_code=401, detail="Unauthorized. Please login as admin.")
    return True


@router.post("/generate_token", response_model=TokenResponse)
async def generate_token(
    request: TokenGenerateRequest,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Generate a new authorization token for a professor/faculty.
    Also creates a Teacher record and optionally assigns to a subject.
    Requires Admin Login.
    
    Args:
        request: Professor name and optional subject_id
        db: Database session
        authorized: Verified admin session
    """
    # Generate short token for convenience
    new_token = str(uuid.uuid4())[:8]
    
    # Create auth token
    token = AuthToken(
        token=new_token,
        professor_name=request.professor_name,
        is_active=True
    )
    db.add(token)
    db.commit()
    db.refresh(token)
    
    # Create teacher record linked to the token
    teacher = Teacher(
        name=request.professor_name,
        token_id=token.id
    )
    db.add(teacher)
    db.commit()
    db.refresh(teacher)
    
    # If subject_ids provided, create subject-teacher assignments
    if request.subject_ids:
        for subject_id in request.subject_ids:
            subject_teacher = SubjectTeacher(
                teacher_id=teacher.id,
                subject_id=subject_id
            )
            db.add(subject_teacher)
        db.commit()
    
    return TokenResponse(
        status="success",
        token=new_token,
        name=request.professor_name
    )


@router.post("/revoke_token", response_model=TokenResponse)
async def revoke_token(
    token: str,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Revoke and DELETE an authorization token from database.
    Requires Admin Login.
    """
    auth_token = db.query(AuthToken).filter_by(token=token).first()
    
    if not auth_token:
        raise HTTPException(status_code=404, detail="Token not found")
    
    professor_name = auth_token.professor_name
    db.delete(auth_token)
    db.commit()
    
    return TokenResponse(
        status="success",
        message=f"Token for {professor_name} deleted"
    )


@router.delete("/token/{token}")
async def delete_token(
    token: str,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Delete a professor token from database.
    Requires Admin Login.
    """
    auth_token = db.query(AuthToken).filter_by(token=token).first()
    
    if not auth_token:
        raise HTTPException(status_code=404, detail="Token not found")
    
    professor_name = auth_token.professor_name
    db.delete(auth_token)
    db.commit()
    
    return {"status": "success", "message": f"Token for {professor_name} deleted"}



@router.get("/tokens")
async def list_tokens(
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    List all authorization tokens.
    Requires Admin Login.
    """
    tokens = db.query(AuthToken).all()

    #region agent log
    try:
        with open(r"c:\Users\raora\Desktop\Student atd sys copy\.cursor\debug.log", "a", encoding="utf-8") as _f:
            _f.write(json.dumps({
                "sessionId": "debug-session",
                "runId": "run1",
                "hypothesisId": "C",
                "location": "app/routers/admin.py:list_tokens",
                "message": "Tokens fetched for dashboard",
                "data": {"count": len(tokens)},
                "timestamp": int(datetime.now().timestamp() * 1000)
            }) + "\n")
    except Exception:
        pass
    #endregion

    return {
        "status": "success",
        "tokens": [
            {
                "token": t.token,
                "professor_name": t.professor_name,
                "created_at": t.created_at.isoformat(),
                "is_active": t.is_active
            }
            for t in tokens
        ]
    }


@router.get("/attendance/export")
async def export_attendance(
    date: str = None,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Export attendance data as Excel file.
    Requires Admin Login.
    """
    # Build query
    query = db.query(
        Student.roll_number,
        Student.name,
        Class.period,
        Class.date,
        Attendance.time
    ).join(
        Attendance, Student.id == Attendance.student_id
    ).join(
        Class, Attendance.class_id == Class.id
    )
    
    if date:
        query = query.filter(Class.date == date)
    
    results = query.all()
    
    # Convert to DataFrame
    df = pd.DataFrame(results, columns=['Roll Number', 'Name', 'Period', 'Date', 'Time'])
    
    # Save to temp file
    filename = f"attendance_{date or 'all'}.xlsx"
    filepath = os.path.join(settings.TEMP_PATH, filename)
    df.to_excel(filepath, index=False)
    
    return FileResponse(
        path=filepath,
        filename=filename,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )


# ---------- Faculty Rating Auto-Cleanup ----------
RATING_RETENTION_DAYS = 120  # ~4 months / 1 semester

def _purge_old_ratings(db: Session):
    """Delete faculty ratings older than 4 months so only current-semester
    ratings influence the displayed stats. Runs automatically when
    ratings are fetched — safe to call repeatedly."""
    from datetime import timedelta
    cutoff = datetime.utcnow() - timedelta(days=RATING_RETENTION_DAYS)
    deleted = db.query(FacultyRating).filter(
        FacultyRating.created_at < cutoff
    ).delete(synchronize_session=False)
    if deleted:
        db.commit()
    return deleted


@router.get("/faculty-ratings")
async def get_faculty_ratings(
    branch_id: int = None,
    study_year: str = None,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Get all faculty ratings, optionally filtered by branch and/or year."""
    _purge_old_ratings(db)  # Auto-cleanup: remove ratings older than 4 months

    query = db.query(FacultyRating)

    # Filter by branch/year through the student relationship
    if branch_id or study_year:
        query = query.join(Student, FacultyRating.student_id == Student.id)
        if branch_id:
            query = query.filter(Student.branch_id == branch_id)
        if study_year:
            query = query.filter(Student.study_year == study_year)

    ratings = query.order_by(FacultyRating.created_at.desc()).all()
    
    return {
        "status": "success",
        "ratings": [
            {
                "id": r.id,
                "teacher_name": r.teacher.name,
                "student_name": r.student.name,
                "subject_name": r.class_session.subject.name if r.class_session.subject else "Unknown",
                "class_date": r.class_session.date,
                "rating": r.rating,
                "comment": r.comment,
                "created_at": r.created_at.isoformat()
            }
            for r in ratings
        ]
    }


@router.get("/faculty-ratings/stats")
async def get_faculty_ratings_stats(
    branch_id: int = None,
    study_year: str = None,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Get aggregate statistics for faculty ratings, optionally filtered by branch and/or year."""
    from collections import defaultdict
    from app.models.schemas import Subject

    _purge_old_ratings(db)  # Auto-cleanup: remove ratings older than 4 months

    query = db.query(FacultyRating)

    if branch_id or study_year:
        query = query.join(Student, FacultyRating.student_id == Student.id)
        if branch_id:
            query = query.filter(Student.branch_id == branch_id)
        if study_year:
            query = query.filter(Student.study_year == study_year)

    ratings = query.all()

    if not ratings:
        return {
            "status": "success",
            "total_ratings": 0,
            "average_rating": 0,
            "rating_distribution": {},
            "teacher_stats": []
        }

    total_ratings = len(ratings)
    total_score = sum(r.rating for r in ratings)
    average_rating = round(total_score / total_ratings, 2) if total_ratings > 0 else 0

    # Rating distribution (1-10)
    distribution = defaultdict(int)
    for r in ratings:
        distribution[r.rating] += 1

    # Teacher-wise stats
    teacher_ratings = defaultdict(list)
    for r in ratings:
        teacher_ratings[r.teacher_id].append(r.rating)

    teacher_stats = []
    for tid, rating_list in teacher_ratings.items():
        teacher = db.query(Teacher).filter(Teacher.id == tid).first()
        avg = round(sum(rating_list) / len(rating_list), 2)
        teacher_stats.append({
            "teacher_id": tid,
            "teacher_name": teacher.name if teacher else "Unknown",
            "total_ratings": len(rating_list),
            "average_rating": avg,
            "min_rating": min(rating_list),
            "max_rating": max(rating_list)
        })

    # Sort by average descending
    teacher_stats.sort(key=lambda x: x["average_rating"], reverse=True)

    return {
        "status": "success",
        "total_ratings": total_ratings,
        "average_rating": average_rating,
        "rating_distribution": dict(distribution),
        "teacher_stats": teacher_stats
    }


@router.get("/stats")
async def get_stats(
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Get dynamic system statistics for the mobile admin dashboard.
    Returns all fields needed by AdminDashboardScreen.
    """
    from app.models.schemas import Section, LeaveApplication

    now = datetime.now()
    today_str = now.strftime('%Y-%m-%d')
    
    # Basic Counts
    total_students = db.query(func.count(Student.id)).scalar() or 0
    total_teachers = db.query(func.count(Teacher.id)).scalar() or 0
    total_branches = db.query(func.count(Branch.id)).scalar() or 0
    total_sections = db.query(func.count(Section.id)).scalar() or 0
    
    # Today's classes (classes with at least one attendance record today)
    total_classes_today = db.query(func.count(Class.id.distinct())).join(
        Attendance, Attendance.class_id == Class.id
    ).filter(Class.date == today_str).scalar() or 0
    
    # Attendance rate (overall average)
    attendance_rate = 0
    total_classes_count = db.query(func.count(Class.id)).scalar() or 0
    if total_students > 0 and total_classes_count > 0:
        total_attendance_records = db.query(func.count(Attendance.id)).scalar() or 0
        # attendance_rate = (records / (students * classes)) * 100 — simplified
        # Better: per-student average
        attendance_rate = round(
            (total_attendance_records / (total_students * max(total_classes_count, 1))) * 100, 1
        ) if total_classes_count > 0 else 0
        # Cap at 100
        attendance_rate = min(attendance_rate, 100)
    
    # Pending leaves
    pending_leaves = 0
    approved_leaves = 0
    rejected_leaves = 0
    try:
        pending_leaves = db.query(func.count(LeaveApplication.id)).filter(
            LeaveApplication.status == "pending"
        ).scalar() or 0
        approved_leaves = db.query(func.count(LeaveApplication.id)).filter(
            LeaveApplication.status == "approved"
        ).scalar() or 0
        rejected_leaves = db.query(func.count(LeaveApplication.id)).filter(
            LeaveApplication.status == "rejected"
        ).scalar() or 0
    except Exception:
        pass
    
    # Debarred students (below 75% attendance) — approximate count
    debarred_students = 0
    try:
        # Count students whose attendance is below 75% across all their classes
        all_students = db.query(Student).all()
        for s in all_students:
            s_total = db.query(func.count(Class.id)).filter(
                Class.study_year == s.study_year,
                Class.section == s.section
            ).scalar() or 0
            if s_total == 0:
                continue
            s_attended = db.query(func.count(Attendance.id)).filter(
                Attendance.student_id == s.id
            ).scalar() or 0
            if s_total > 0 and (s_attended / s_total * 100) < 75:
                debarred_students += 1
    except Exception:
        pass
    
    # Branch-wise stats with section breakdown
    branches = db.query(Branch).all()
    branch_stats = []
    for branch in branches:
        branch_student_count = db.query(func.count(Student.id)).filter(
            Student.branch_id == branch.id
        ).scalar() or 0
        
        # Get sections for this branch
        sections = db.query(Section).filter(Section.branch_id == branch.id).all()
        section_list = []
        for sec in sections:
            sec_count = db.query(func.count(Student.id)).filter(
                Student.branch_id == branch.id,
                Student.study_year == sec.study_year,
                Student.section == sec.name
            ).scalar() or 0
            section_list.append({
                "year": sec.study_year,
                "section": sec.name,
                "count": sec_count
            })
        
        branch_stats.append({
            "branch": branch.name,
            "code": branch.code,
            "count": branch_student_count,
            "sections": section_list
        })

    return {
        "total_students": total_students,
        "total_teachers": total_teachers,
        "total_branches": total_branches,
        "total_sections": total_sections,
        "total_classes_today": total_classes_today,
        "attendance_rate": attendance_rate,
        "pending_leaves": pending_leaves,
        "approved_leaves": approved_leaves,
        "rejected_leaves": rejected_leaves,
        "debarred_students": debarred_students,
        "branch_stats": branch_stats,
    }


# --- NOTIFICATIONS ---

class NotificationRequest(BaseModel):
    """Notification creation request."""
    title: str
    message: str
    target_type: str  # "all", "students", "teachers", "branch", "year", "section"
    branch_id: Optional[int] = None
    target_year: Optional[str] = None
    target_section: Optional[str] = None


from fastapi import File, UploadFile, Form
import shutil
from pathlib import Path

@router.post("/notifications")
async def create_notification(
    title: str = Form(...),
    message: str = Form(...),
    target_type: str = Form(...),
    branch_id: Optional[int] = Form(None),
    target_year: Optional[str] = Form(None),
    target_section: Optional[str] = Form(None),
    attachments: List[UploadFile] = File(default=[]),
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Create and send a notification with optional file attachments.
    Supports images and PDF documents (max 10MB per file).
    """
    from app.models.schemas import Notification
    
    # Create notification record first to get ID
    notification = Notification(
        title=title,
        message=message,
        sender_type="admin",
        target_type=target_type,
        target_branch_id=branch_id,
        target_year=target_year,
        target_section=target_section
    )
    db.add(notification)
    db.commit()
    db.refresh(notification)
    
    # Handle file uploads if any
    attachment_paths = []
    if attachments and len(attachments) > 0 and attachments[0].filename:
        # Create upload directory
        upload_dir = Path("uploads") / "notifications" / str(notification.id)
        upload_dir.mkdir(parents=True, exist_ok=True)
        
        for file in attachments:
            if file.filename:
                # Validate file size (10MB max)
                file_content = await file.read()
                if len(file_content) > 10 * 1024 * 1024:  # 10MB
                    db.delete(notification)
                    db.commit()
                    raise HTTPException(status_code=400, detail=f"File {file.filename} exceeds 10MB limit")
                
                # Validate file type
                allowed_extensions = {'.jpg', '.jpeg', '.png', '.gif', '.pdf', '.doc', '.docx'}
                file_ext = Path(file.filename).suffix.lower()
                if file_ext not in allowed_extensions:
                    db.delete(notification)
                    db.commit()
                    raise HTTPException(status_code=400, detail=f"File type {file_ext} not allowed")
                
                # Save file
                file_path = upload_dir / file.filename
                with open(file_path, "wb") as f:
                    f.write(file_content)
                
                # Store relative path
                attachment_paths.append(str(file_path))
    
    # Update notification with attachment paths
        notification.document_path = json.dumps(attachment_paths)
        db.commit()

    # --- SEND PUSH NOTIFICATION ---
    try:
        tokens = []
        if target_type == "all":
            # Get all students and teachers
            s_tokens = db.query(Student.push_token).filter(Student.push_token.isnot(None)).all()
            t_tokens = db.query(Teacher.push_token).filter(Teacher.push_token.isnot(None)).all()
            tokens = [t[0] for t in s_tokens] + [t[0] for t in t_tokens]
            
        elif target_type == "students":
            s_tokens = db.query(Student.push_token).filter(Student.push_token.isnot(None)).all()
            tokens = [t[0] for t in s_tokens]
            
        elif target_type == "teachers":
            t_tokens = db.query(Teacher.push_token).filter(Teacher.push_token.isnot(None)).all()
            tokens = [t[0] for t in t_tokens]
            
        elif target_type == "section":
            query = db.query(Student.push_token).filter(Student.push_token.isnot(None))
            if target_year:
                query = query.filter(Student.study_year == target_year)
            if target_section:
                query = query.filter(Student.section == target_section)
            s_tokens = query.all()
            tokens = [t[0] for t in s_tokens]
            
        elif target_type == "branch":
            query = db.query(Student.push_token).filter(Student.push_token.isnot(None))
            if branch_id:
                query = query.filter(Student.branch_id == branch_id)
            s_tokens = query.all()
            tokens = [t[0] for t in s_tokens]
            
        elif target_type == "year":
            query = db.query(Student.push_token).filter(Student.push_token.isnot(None))
            if target_year:
                query = query.filter(Student.study_year == target_year)
            if branch_id:
                query = query.filter(Student.branch_id == branch_id)
            s_tokens = query.all()
            tokens = [t[0] for t in s_tokens]
            
        if tokens:
            # Remove duplicates and empty strings
            tokens = list(set([t for t in tokens if t]))
            send_push_notifications(
                tokens, 
                title, 
                message, 
                data={"notification_id": notification.id}
            )
    except Exception as e:
        print(f"Push notification error: {e}")
            
    
    
    return {
        "status": "success",
        "message": "Notification sent successfully",
        "notification_id": notification.id,
        "attachments_count": len(attachment_paths)
    }


@router.get("/notifications")
async def get_notifications(
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Get all notifications."""
    from app.models.schemas import Notification
    
    notifications = db.query(Notification).order_by(Notification.created_at.desc()).all()
    
    return {
        "status": "success",
        "notifications": [
            {
                "id": n.id,
                "title": n.title,
                "message": n.message,
                "target_type": n.target_type,
                "attachments": json.loads(n.document_path) if n.document_path else [],
                "created_at": n.created_at.isoformat()
            }
            for n in notifications
        ]
    }


@router.delete("/notifications/{notification_id}")
async def delete_notification(
    notification_id: int,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Delete a notification permanently from the system."""
    from app.models.schemas import Notification
    import shutil
    
    notification = db.query(Notification).filter(Notification.id == notification_id).first()
    if not notification:
        raise HTTPException(status_code=404, detail="Notification not found")
    
    # Clean up attachment files if they exist
    upload_dir = Path("uploads") / "notifications" / str(notification_id)
    if upload_dir.exists():
        shutil.rmtree(upload_dir, ignore_errors=True)
    
    db.delete(notification)
    db.commit()
    
    return {"status": "success", "message": "Notification deleted permanently"}


# ============================================================================
# DEBARRED STUDENTS REPORT
# ============================================================================

@router.get("/debarred-report")
async def get_debarred_report(
    start_date: str,
    end_date: str,
    branch_id: Optional[int] = None,
    study_year: Optional[str] = None,
    section: Optional[str] = None,
    threshold: float = 75.0,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Get comprehensive debarred students report with date range and filters.
    Returns students with attendance below threshold, including subject-wise breakdown.
    Optimized: uses batch queries instead of per-student queries.
    """
    from app.models.schemas import Subject
    from collections import defaultdict
    
    try:
        # 1. Fetch all matching students (1 query)
        students_query = db.query(Student)
        if branch_id:
            students_query = students_query.filter(Student.branch_id == branch_id)
        if study_year:
            students_query = students_query.filter(Student.study_year == study_year)
        if section:
            students_query = students_query.filter(Student.section == section)
        students = students_query.all()
        
        if not students:
            return {
                "status": "success",
                "students": [],
                "summary": {"total_debarred": 0, "threshold": threshold,
                            "date_range": {"start": start_date, "end": end_date},
                            "filters": {"branch_id": branch_id, "study_year": study_year, "section": section}}
            }
        
        # 2. Batch: total classes per (section, study_year) in date range (1 query)
        class_counts = db.query(
            Class.section, Class.study_year, func.count(Class.id)
        ).filter(
            Class.date >= start_date,
            Class.date <= end_date
        ).group_by(Class.section, Class.study_year).all()
        
        total_classes_map = {}  # (section, year) -> count
        for sec, yr, cnt in class_counts:
            total_classes_map[(sec, yr)] = cnt
        
        # 3. Batch: attended classes per student in date range (1 query)
        attendance_counts = db.query(
            Attendance.student_id, func.count(Attendance.id)
        ).join(Class, Attendance.class_id == Class.id).filter(
            Class.date >= start_date,
            Class.date <= end_date
        ).group_by(Attendance.student_id).all()
        
        attended_map = {}  # student_id -> count
        for sid, cnt in attendance_counts:
            attended_map[sid] = cnt
        
        # 4. Identify debarred students first (in-memory filtering)
        debarred_students = []
        for student in students:
            total = total_classes_map.get((student.section, student.study_year), 0)
            if total == 0:
                continue
            attended = attended_map.get(student.id, 0)
            pct = (attended / total * 100)
            if pct < threshold:
                debarred_students.append((student, attended, total, round(pct, 2)))
        
        if not debarred_students:
            return {
                "status": "success",
                "students": [],
                "summary": {"total_debarred": 0, "threshold": threshold,
                            "date_range": {"start": start_date, "end": end_date},
                            "filters": {"branch_id": branch_id, "study_year": study_year, "section": section}}
            }
        
        # 5. Batch: subject-wise class counts per (subject_id, section, year) (1 query)
        subject_class_counts = db.query(
            Class.subject_id, Class.section, Class.study_year, func.count(Class.id)
        ).filter(
            Class.date >= start_date,
            Class.date <= end_date,
            Class.subject_id.isnot(None)
        ).group_by(Class.subject_id, Class.section, Class.study_year).all()
        
        subject_total_map = {}  # (subject_id, section, year) -> count
        for subj_id, sec, yr, cnt in subject_class_counts:
            subject_total_map[(subj_id, sec, yr)] = cnt
        
        # 6. Batch: subject-wise attendance per (student_id, subject_id) (1 query)
        debarred_ids = [s[0].id for s in debarred_students]
        subject_att_counts = db.query(
            Attendance.student_id, Class.subject_id, func.count(Attendance.id)
        ).join(Class, Attendance.class_id == Class.id).filter(
            Attendance.student_id.in_(debarred_ids),
            Class.date >= start_date,
            Class.date <= end_date,
            Class.subject_id.isnot(None)
        ).group_by(Attendance.student_id, Class.subject_id).all()
        
        subject_att_map = defaultdict(dict)  # student_id -> {subject_id: count}
        for sid, subj_id, cnt in subject_att_counts:
            subject_att_map[sid][subj_id] = cnt
        
        # 7. Batch: all relevant subjects (1 query)
        # Collect unique (branch_id, study_year) pairs from debarred students
        branch_year_pairs = set((s[0].branch_id, s[0].study_year) for s in debarred_students)
        subjects_query = db.query(Subject)
        from sqlalchemy import or_, and_
        if branch_year_pairs:
            conditions = [and_(Subject.branch_id == bid, Subject.study_year == yr) for bid, yr in branch_year_pairs]
            subjects_query = subjects_query.filter(or_(*conditions))
        all_subjects = subjects_query.all()
        
        # Group subjects by (branch_id, study_year)
        subjects_by_group = defaultdict(list)
        for subj in all_subjects:
            subjects_by_group[(subj.branch_id, subj.study_year)].append(subj)
        
        # 8. Build result list (all in-memory, no more DB queries)
        debarred_list = []
        for student, attended, total, pct in debarred_students:
            # Subject-wise breakdown
            subject_wise = []
            student_subjects = subjects_by_group.get((student.branch_id, student.study_year), [])
            
            for subj in student_subjects:
                subj_total = subject_total_map.get((subj.id, student.section, student.study_year), 0)
                if subj_total > 0:
                    subj_attended = subject_att_map.get(student.id, {}).get(subj.id, 0)
                    subj_pct = (subj_attended / subj_total * 100)
                    subject_wise.append({
                        "subject": subj.name,
                        "subject_code": subj.code,
                        "attendance": round(subj_pct, 2),
                        "attended": subj_attended,
                        "total": subj_total
                    })
            
            debarred_list.append({
                "id": student.id,
                "name": student.name,
                "college_id": student.college_id,
                "branch": student.branch.name if student.branch else "N/A",
                "branch_code": student.branch.code if student.branch else "N/A",
                "study_year": student.study_year,
                "section": student.section,
                "overall_attendance": pct,
                "attended_classes": attended,
                "total_classes": total,
                "phone": student.phone,
                "father_phone": student.father_phone,
                "subject_wise": subject_wise
            })
        
        # Sort by attendance ascending (worst first)
        debarred_list.sort(key=lambda x: x["overall_attendance"])
        
        return {
            "status": "success",
            "students": debarred_list,
            "summary": {
                "total_debarred": len(debarred_list),
                "threshold": threshold,
                "date_range": {
                    "start": start_date,
                    "end": end_date
                },
                "filters": {
                    "branch_id": branch_id,
                    "study_year": study_year,
                    "section": section
                }
            }
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error generating report: {str(e)}")


@router.get("/debarred-report/export")
async def export_debarred_report(
    start_date: str,
    end_date: str,
    branch_id: Optional[int] = None,
    study_year: Optional[str] = None,
    section: Optional[str] = None,
    threshold: float = 75.0,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Export debarred students report as a comprehensive Excel file."""
    from openpyxl import Workbook
    from openpyxl.styles import Font, Alignment, PatternFill, Border, Side
    from pathlib import Path
    
    # Get report data
    report_response = await get_debarred_report(
        start_date, end_date, branch_id, study_year, section, threshold, db, authorized
    )
    
    students = report_response["students"]
    
    if not students:
        raise HTTPException(status_code=404, detail="No debarred students found for the selected filters")
    
    wb = Workbook()
    
    # Styles
    header_font = Font(bold=True, color="FFFFFF", size=11)
    header_fill = PatternFill(start_color="C0392B", end_color="C0392B", fill_type="solid")
    blue_fill = PatternFill(start_color="2980B9", end_color="2980B9", fill_type="solid")
    green_fill = PatternFill(start_color="27AE60", end_color="27AE60", fill_type="solid")
    center_align = Alignment(horizontal="center", vertical="center")
    left_align = Alignment(horizontal="left", vertical="center")
    thin_border = Border(
        left=Side(style='thin'), right=Side(style='thin'),
        top=Side(style='thin'), bottom=Side(style='thin')
    )
    red_font = Font(color="C0392B", bold=True)
    orange_font = Font(color="E67E22", bold=True)
    
    # ─── Sheet 1: Student Summary ───
    ws1 = wb.active
    ws1.title = "Debarred Students"
    
    # Title row
    ws1.merge_cells('A1:J1')
    title_cell = ws1['A1']
    title_cell.value = f"DEBARRED STUDENTS REPORT — {start_date} to {end_date} (Below {threshold}%)"
    title_cell.font = Font(bold=True, size=14, color="C0392B")
    title_cell.alignment = center_align
    ws1.row_dimensions[1].height = 30
    
    # Info row
    ws1.merge_cells('A2:J2')
    filter_parts = []
    if branch_id:
        br = db.query(Branch).filter(Branch.id == branch_id).first()
        filter_parts.append(f"Branch: {br.name if br else branch_id}")
    if study_year:
        filter_parts.append(f"Year: {study_year}")
    if section:
        filter_parts.append(f"Section: {section}")
    filter_text = " | ".join(filter_parts) if filter_parts else "All Branches, All Years, All Sections"
    ws1['A2'].value = f"Filters: {filter_text}  |  Total Debarred: {len(students)}"
    ws1['A2'].font = Font(italic=True, size=10, color="666666")
    ws1['A2'].alignment = center_align
    
    # Headers
    headers = ["S.No", "College ID", "Name", "Branch", "Year", "Section",
               "Overall %", "Attended", "Total Classes", "Phone", "Father Phone"]
    for col_idx, header in enumerate(headers, 1):
        cell = ws1.cell(row=3, column=col_idx, value=header)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = center_align
        cell.border = thin_border
    
    # Data rows
    for row_idx, student in enumerate(students, 4):
        ws1.cell(row=row_idx, column=1, value=row_idx - 3).alignment = center_align
        ws1.cell(row=row_idx, column=2, value=student["college_id"]).alignment = left_align
        ws1.cell(row=row_idx, column=3, value=student["name"]).alignment = left_align
        ws1.cell(row=row_idx, column=4, value=student["branch_code"]).alignment = center_align
        ws1.cell(row=row_idx, column=5, value=student["study_year"]).alignment = center_align
        ws1.cell(row=row_idx, column=6, value=student["section"]).alignment = center_align
        
        att_cell = ws1.cell(row=row_idx, column=7, value=student["overall_attendance"])
        att_cell.alignment = center_align
        att_cell.font = red_font if student["overall_attendance"] < 60 else orange_font
        
        ws1.cell(row=row_idx, column=8, value=student["attended_classes"]).alignment = center_align
        ws1.cell(row=row_idx, column=9, value=student["total_classes"]).alignment = center_align
        ws1.cell(row=row_idx, column=10, value=student.get("phone", "")).alignment = left_align
        ws1.cell(row=row_idx, column=11, value=student.get("father_phone", "")).alignment = left_align
        
        for col in range(1, 12):
            ws1.cell(row=row_idx, column=col).border = thin_border
    
    # ─── Sheet 2: Subject-wise Breakdown ───
    ws2 = wb.create_sheet("Subject-wise Breakdown")
    
    # Title
    ws2.merge_cells('A1:H1')
    ws2['A1'].value = "SUBJECT-WISE ATTENDANCE BREAKDOWN FOR DEBARRED STUDENTS"
    ws2['A1'].font = Font(bold=True, size=14, color="2980B9")
    ws2['A1'].alignment = center_align
    ws2.row_dimensions[1].height = 30
    
    headers2 = ["S.No", "College ID", "Student Name", "Subject", "Subject Code",
                "Attendance %", "Attended", "Total Classes"]
    for col_idx, header in enumerate(headers2, 1):
        cell = ws2.cell(row=2, column=col_idx, value=header)
        cell.font = header_font
        cell.fill = blue_fill
        cell.alignment = center_align
        cell.border = thin_border
    
    row_num = 3
    serial = 1
    for student in students:
        if not student.get("subject_wise"):
            continue
        for subject in student["subject_wise"]:
            ws2.cell(row=row_num, column=1, value=serial).alignment = center_align
            ws2.cell(row=row_num, column=2, value=student["college_id"]).alignment = left_align
            ws2.cell(row=row_num, column=3, value=student["name"]).alignment = left_align
            ws2.cell(row=row_num, column=4, value=subject["subject"]).alignment = left_align
            ws2.cell(row=row_num, column=5, value=subject["subject_code"]).alignment = center_align
            
            att_cell = ws2.cell(row=row_num, column=6, value=subject["attendance"])
            att_cell.alignment = center_align
            if subject["attendance"] < 50:
                att_cell.font = red_font
            elif subject["attendance"] < 75:
                att_cell.font = orange_font
            
            ws2.cell(row=row_num, column=7, value=subject["attended"]).alignment = center_align
            ws2.cell(row=row_num, column=8, value=subject["total"]).alignment = center_align
            
            for col in range(1, 9):
                ws2.cell(row=row_num, column=col).border = thin_border
            
            serial += 1
            row_num += 1
    
    # ─── Auto-adjust column widths ───
    for ws in [ws1, ws2]:
        for column in ws.columns:
            max_length = 0
            column_letter = column[0].column_letter
            for cell in column:
                try:
                    if len(str(cell.value)) > max_length:
                        max_length = len(str(cell.value))
                except:
                    pass
            adjusted_width = min(max_length + 3, 50)
            ws.column_dimensions[column_letter].width = max(adjusted_width, 10)
    
    filename = f"debarred_report_{start_date}_to_{end_date}.xlsx"
    filepath = Path("uploads") / "reports" / filename
    filepath.parent.mkdir(parents=True, exist_ok=True)
    
    wb.save(filepath)
    
    return FileResponse(
        path=str(filepath),
        filename=filename,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )


# --- LEAVE LOG ---

@router.get("/leave-log")
async def get_leave_log(
    status: Optional[str] = None,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Get all processed leave applications for admin read-only view.
    Returns full student details, batch admin info, attendance days, certificate URL.
    """
    from app.models.schemas import LeaveApplication, Teacher

    query = db.query(LeaveApplication).join(
        Student, LeaveApplication.student_id == Student.id
    ).outerjoin(Branch, Student.branch_id == Branch.id)

    if status and status in ("approved", "rejected", "pending"):
        query = query.filter(LeaveApplication.status == status)

    leaves = query.order_by(LeaveApplication.created_at.desc()).all()

    results = []
    for leave in leaves:
        student = leave.student
        branch_name = ""
        branch_code = ""
        if student and student.branch:
            branch_name = student.branch.name
            branch_code = student.branch.code or ""

        admin_name = ""
        if leave.batch_admin_id:
            batch_admin = db.query(Teacher).filter(Teacher.id == leave.batch_admin_id).first()
            if batch_admin:
                admin_name = batch_admin.name

        approved_dates_list = leave.approved_dates.split(",") if leave.approved_dates else []

        results.append({
            "id": leave.id,
            "student_name": student.name if student else "Unknown",
            "college_id": student.college_id if student else "",
            "branch": branch_name,
            "branch_code": branch_code,
            "study_year": student.study_year if student else "",
            "section": student.section if student else "",
            "reason": leave.reason,
            "start_date": leave.start_date,
            "end_date": leave.end_date,
            "status": leave.status,
            "batch_admin_name": admin_name,
            "admin_remarks": leave.admin_remarks,
            "attendance_days": len(approved_dates_list),
            "approved_dates": approved_dates_list,
            "certificate_url": f"/storage/leaves/{os.path.basename(leave.certificate_path)}" if leave.certificate_path else None,
            "created_at": leave.created_at.isoformat() if leave.created_at else None,
            "processed_at": leave.processed_at.isoformat() if leave.processed_at else None,
        })

    return {
        "status": "success",
        "leaves": results,
        "total": len(results)
    }


# --- ATTENDANCE OVERVIEW ---

@router.get("/attendance-overview")
async def get_attendance_overview(
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Get branch-wise and section-wise attendance summary for admin overview.
    """
    from app.models.schemas import Branch as BranchModel

    now = datetime.now()
    today_str = now.strftime('%Y-%m-%d')

    # Overall stats
    total_classes_all = db.query(func.count(Class.id)).scalar() or 0
    total_attendance_all = db.query(func.count(Attendance.id)).scalar() or 0
    total_students_all = db.query(func.count(Student.id)).scalar() or 0

    today_classes = db.query(func.count(Class.id.distinct())).join(
        Attendance, Attendance.class_id == Class.id
    ).filter(Class.date == today_str).scalar() or 0

    today_present = db.query(func.count(Attendance.student_id.distinct())).join(
        Class, Attendance.class_id == Class.id
    ).filter(Class.date == today_str).scalar() or 0

    # Overall attendance %
    overall_pct = 0
    if total_classes_all > 0 and total_students_all > 0:
        possible = total_classes_all * total_students_all
        if possible > 0:
            overall_pct = round((total_attendance_all / possible) * 100, 1)

    # Branch-wise breakdown
    branches = db.query(BranchModel).all()
    branch_data = []

    for branch in branches:
        branch_students = db.query(Student).filter(Student.branch_id == branch.id).all()
        student_ids = [s.id for s in branch_students]
        student_count = len(student_ids)

        if student_count == 0:
            branch_data.append({
                "id": branch.id,
                "name": branch.name,
                "code": branch.code,
                "student_count": 0,
                "attendance_pct": 0,
                "sections": []
            })
            continue

        # Get unique study_year + section combos for this branch
        section_combos = db.query(
            Student.study_year, Student.section
        ).filter(Student.branch_id == branch.id).distinct().all()

        branch_total_classes = 0
        branch_total_attendance = 0
        sections_data = []

        for year, section in section_combos:
            sec_students = [s for s in branch_students if s.study_year == year and s.section == section]
            sec_ids = [s.id for s in sec_students]
            sec_count = len(sec_ids)
            if sec_count == 0:
                continue

            sec_classes = db.query(func.count(Class.id)).filter(
                Class.study_year == year,
                Class.section == section
            ).scalar() or 0

            sec_attendance = 0
            if sec_ids:
                sec_attendance = db.query(func.count(Attendance.id)).filter(
                    Attendance.student_id.in_(sec_ids)
                ).scalar() or 0

            sec_pct = 0
            possible = sec_classes * sec_count
            if possible > 0:
                sec_pct = round((sec_attendance / possible) * 100, 1)

            branch_total_classes += sec_classes
            branch_total_attendance += sec_attendance

            sections_data.append({
                "year": year,
                "section": section,
                "student_count": sec_count,
                "total_classes": sec_classes,
                "attendance_pct": sec_pct,
            })

        branch_pct = 0
        branch_possible = branch_total_classes * student_count
        if branch_possible > 0:
            branch_pct = round((branch_total_attendance / branch_possible) * 100, 1)

        branch_data.append({
            "id": branch.id,
            "name": branch.name,
            "code": branch.code,
            "student_count": student_count,
            "attendance_pct": branch_pct,
            "sections": sorted(sections_data, key=lambda x: (x["year"], x["section"]))
        })

    return {
        "status": "success",
        "overview": {
            "overall_pct": overall_pct,
            "total_students": total_students_all,
            "total_classes": total_classes_all,
            "today_classes": today_classes,
            "today_present": today_present,
            "branches": branch_data
        }
    }


# ============================================================================
# STUDENT TRANSFER / ROLLOVER
# ============================================================================

class StudentTransferRequest(BaseModel):
    """Request to transfer students to a new branch/year/section."""
    student_ids: List[int]
    target_branch_id: int
    target_study_year: str
    target_section: str


@router.post("/students/transfer")
async def transfer_students(
    request: StudentTransferRequest,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    ADMIN: Transfer selected students to a target branch, year, and section.
    
    Clears old attendance, marks, and leave data for each transferred student
    since they will start fresh in their new section.
    """
    from app.models.schemas import Marks, LeaveApplication
    
    # Verify target branch exists
    target_branch = db.query(Branch).filter(Branch.id == request.target_branch_id).first()
    if not target_branch:
        raise HTTPException(status_code=404, detail="Target branch not found")
    
    valid_years = ["1st Year", "2nd Year", "3rd Year", "4th Year", "Alumni"]
    if request.target_study_year not in valid_years:
        raise HTTPException(status_code=400, detail=f"Invalid study year. Must be one of: {valid_years}")
    
    if not request.target_section or not request.target_section.strip():
        raise HTTPException(status_code=400, detail="Target section is required")
    
    transferred = []
    errors = []
    data_cleaned = {"attendance_records": 0, "marks_entries": 0, "leave_applications": 0}
    
    for student_id in request.student_ids:
        try:
            student = db.query(Student).filter(Student.id == student_id).first()
            if not student:
                errors.append({"student_id": student_id, "error": "Student not found"})
                continue
            
            old_info = {
                "branch_id": student.branch_id,
                "study_year": student.study_year,
                "section": student.section,
            }
            
            # Delete old data for this student
            att_del = db.query(Attendance).filter(Attendance.student_id == student_id).delete()
            marks_del = db.query(Marks).filter(Marks.student_id == student_id).delete()
            leave_del = db.query(LeaveApplication).filter(LeaveApplication.student_id == student_id).delete()
            
            data_cleaned["attendance_records"] += att_del
            data_cleaned["marks_entries"] += marks_del
            data_cleaned["leave_applications"] += leave_del
            
            # Update student's branch/year/section
            student.branch_id = request.target_branch_id
            student.study_year = request.target_study_year
            student.section = request.target_section.strip()
            
            transferred.append({
                "id": student.id,
                "name": student.name,
                "college_id": student.college_id,
                "from": old_info,
                "to": {
                    "branch_id": request.target_branch_id,
                    "study_year": request.target_study_year,
                    "section": request.target_section.strip(),
                }
            })
        except Exception as e:
            errors.append({"student_id": student_id, "error": str(e)})
    
    db.commit()
    
    return {
        "status": "success",
        "message": f"Successfully transferred {len(transferred)} student(s) to {target_branch.name} - {request.target_study_year} - Section {request.target_section.strip()}",
        "transferred_count": len(transferred),
        "data_cleaned": data_cleaned,
        "transferred_students": transferred,
        "errors": errors,
    }


@router.get("/branches/{branch_id}/sections")
async def get_branch_sections(
    branch_id: int,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Get all sections for a specific branch, grouped by year."""
    from app.models.schemas import Section
    
    sections = db.query(Section).filter(Section.branch_id == branch_id).all()
    
    # Group by study_year for frontend consumption
    grouped = {}
    for s in sections:
        year = s.study_year
        if year not in grouped:
            grouped[year] = []
        grouped[year].append({
            "id": s.id,
            "name": s.name,
            "study_year": s.study_year,
        })
    
    return {
        "status": "success",
        "sections": grouped
    }


@router.get("/students")
async def get_all_students(
    branch_id: Optional[int] = None,
    year: Optional[str] = None,
    section: Optional[str] = None,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    ADMIN: Get all students with optional filters.
    Used by the rollover/branch allocation screen.
    """
    query = db.query(Student)
    
    if branch_id:
        query = query.filter(Student.branch_id == branch_id)
    if year:
        query = query.filter(Student.study_year == year)
    if section:
        query = query.filter(Student.section == section)
    
    students = query.all()
    
    return {
        "students": [
            {
                "id": s.id,
                "name": s.name,
                "college_id": s.college_id,
                "branch_id": s.branch_id,
                "branch_name": s.branch.name if s.branch else None,
                "year": s.study_year,
                "section": s.section
            }
            for s in students
        ],
        "count": len(students)
    }


@router.get("/sections/students-count")
async def get_section_student_counts(
    branch_id: int,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    ADMIN: Get student counts per year/section for a branch.
    Used by BranchDetailScreen and ManageSectionsScreen.
    """
    counts = db.query(
        Student.study_year,
        Student.section,
        func.count(Student.id).label('count')
    ).filter(Student.branch_id == branch_id)\
     .group_by(Student.study_year, Student.section)\
     .all()
    
    result = {}
    for year, section, count in counts:
        key = f"{year}-{section}"
        result[key] = count
    
    # Count non-active students (Alumni, Archived, etc.) still linked to this branch
    active_years = ["1st Year", "2nd Year", "3rd Year", "4th Year"]
    non_active_count = db.query(func.count(Student.id)).filter(
        Student.branch_id == branch_id,
        ~Student.study_year.in_(active_years)
    ).scalar() or 0
    
    return {"counts": result, "non_active_count": non_active_count}

