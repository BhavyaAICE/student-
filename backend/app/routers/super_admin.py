"""
Super Admin Module - Enhanced Admin Capabilities
Provides powerful admin features while preserving all existing functionality
"""
from fastapi import APIRouter, Depends, HTTPException, Response, Body
from sqlalchemy.orm import Session
from sqlalchemy import func, and_, or_, desc, text
import sqlalchemy
from app.database import get_db
from app.models.schemas import AuthToken, Student, Attendance, Class, Marks, Subject, Branch, TimetableEntry, LeaveApplication
from app.routers.admin import verify_admin_session
from pydantic import BaseModel
from datetime import datetime, timedelta
from typing import List, Optional, Dict, Any
import os
import json

router = APIRouter()

# Super Admin login with separate password
from app.config import settings
import hashlib

class SuperAdminLoginRequest(BaseModel):
    password: str

def get_super_admin_hash():
    return hashlib.sha256(settings.SUPER_ADMIN_PASSWORD.encode()).hexdigest()

@router.post("/login")
async def super_admin_login(request: SuperAdminLoginRequest, response: Response):
    """Super Admin login with separate password."""
    if request.password == settings.SUPER_ADMIN_PASSWORD:
        session_token = get_super_admin_hash()
        response.set_cookie(key="admin_session", value=session_token, httponly=True)
        return {"status": "success", "message": "Logged in successfully", "session_token": session_token}
    raise HTTPException(status_code=401, detail="Invalid password")



# ============================================================================
# MODELS
# ============================================================================

class BulkOperationRequest(BaseModel):
    """Request for bulk operations"""
    student_ids: List[int]
    action: str  # delete, export, etc.


class SystemConfigUpdate(BaseModel):
    """System configuration update"""
    key: str
    value: Any


class AuditLogEntry(BaseModel):
    """Audit log entry"""
    timestamp: str
    admin_action: str
    details: dict
    user: str = "admin"


class BatchAdminAssignmentRequest(BaseModel):
    """Request to assign batch admin role"""
    teacher_id: int
    branch_id: int
    section: str
    study_year: str


# ============================================================================
# SUPER ADMIN ANALYTICS & INSIGHTS
# ============================================================================

@router.get("/analytics/overview")
async def get_analytics_overview(
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    SUPER ADMIN: Comprehensive system analytics overview
    """
    now = datetime.now()
    
    # Time periods
    today = now.strftime('%Y-%m-%d')
    week_ago = (now - timedelta(days=7)).strftime('%Y-%m-%d')
    month_ago = (now - timedelta(days=30)).strftime('%Y-%m-%d')
    
    from app.models.schemas import Branch, Teacher
    
    # Core metrics
    total_students = db.query(func.count(Student.id)).scalar() or 0
    total_professors = db.query(func.count(Teacher.id)).scalar() or 0
    total_classes = db.query(func.count(Class.id)).scalar() or 0
    total_attendance_records = db.query(func.count(Attendance.id)).scalar() or 0
    
    # Today's metrics
    today_classes = db.query(func.count(Class.id)).filter(Class.date == today).scalar() or 0
    today_attendance = db.query(func.count(Attendance.id))\
        .join(Class).filter(Class.date == today).scalar() or 0
    
    # Week metrics
    week_classes = db.query(func.count(Class.id)).filter(Class.date >= week_ago).scalar() or 0
    week_attendance = db.query(func.count(Attendance.id))\
        .join(Class).filter(Class.date >= week_ago).scalar() or 0
    
    # Month metrics
    month_classes = db.query(func.count(Class.id)).filter(Class.date >= month_ago).scalar() or 0
    month_attendance = db.query(func.count(Attendance.id))\
        .join(Class).filter(Class.date >= month_ago).scalar() or 0
    
    # Average attendance per class
    avg_attendance_per_class = 0
    if total_classes > 0:
        avg_attendance_per_class = round(total_attendance_records / total_classes, 2)
    
    # Attendance rate
    attendance_rate = 0
    if total_students > 0 and total_classes > 0:
        possible_attendance = total_students * total_classes
        if possible_attendance > 0:
            attendance_rate = round((total_attendance_records / possible_attendance) * 100, 2)
    
    # Most active sections
    section_stats = db.query(
        Student.section,
        func.count(Attendance.id).label('attendance_count')
    ).join(Attendance, Student.id == Attendance.student_id)\
     .group_by(Student.section)\
     .order_by(desc('attendance_count'))\
     .limit(5).all()
    
    return {
        "status": "success",
        "analytics": {
            "overview": {
                "total_students": total_students,
                "total_professors": total_professors,
                "total_classes": total_classes,
                "total_attendance_records": total_attendance_records,
                "avg_attendance_per_class": avg_attendance_per_class,
                "overall_attendance_rate": attendance_rate
            },
            "today": {
                "classes": today_classes,
                "attendance_marked": today_attendance,
                "date": today
            },
            "this_week": {
                "classes": week_classes,
                "attendance_marked": week_attendance,
                "period": f"{week_ago} to {today}"
            },
            "this_month": {
                "classes": month_classes,
                "attendance_marked": month_attendance,
                "period": f"{month_ago} to {today}"
            },
            "top_sections": [
                {"section": s[0], "attendance_count": s[1]} 
                for s in section_stats
            ]
        },
        "generated_at": now.isoformat()
    }


@router.get("/analytics/trends")
async def get_attendance_trends(
    days: int = 30,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    SUPER ADMIN: Attendance trends over time
    """
    # Get daily attendance for last N days
    start_date = (datetime.now() - timedelta(days=days)).strftime('%Y-%m-%d')
    
    daily_stats = db.query(
        Class.date,
        func.count(Attendance.id).label('attendance_count'),
        func.count(func.distinct(Class.id)).label('class_count')
    ).join(Attendance, Class.id == Attendance.class_id)\
     .filter(Class.date >= start_date)\
     .group_by(Class.date)\
     .order_by(Class.date).all()
    
    trends = [
        {
            "date": stat[0],
            "attendance_count": stat[1],
            "classes_held": stat[2],
            "avg_per_class": round(stat[1] / stat[2], 2) if stat[2] > 0 else 0
        }
        for stat in daily_stats
    ]
    
    return {
        "status": "success",
        "trends": trends,
        "period": f"Last {days} days",
        "total_days": len(trends)
    }


@router.get("/analytics/students/performance")
async def get_student_performance(
    limit: int = 20,
    sort_by: str = "attendance_rate",  # attendance_rate, total_attendance
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    SUPER ADMIN: Student attendance performance analysis
    """
    # Get student attendance stats
    student_stats = db.query(
        Student.id,
        Student.name,
        Student.roll_number,
        Student.section,
        Student.study_year,
        func.count(Attendance.id).label('total_attendance')
    ).outerjoin(Attendance, Student.id == Attendance.student_id)\
     .group_by(Student.id, Student.name, Student.roll_number, Student.section, Student.study_year)\
     .all()
    
    # Calculate total classes
    total_classes = db.query(func.count(Class.id)).scalar() or 0
    
    # Build performance data
    performance = []
    for stat in student_stats:
        attendance_count = stat[5]
        attendance_rate = 0
        if total_classes > 0:
            attendance_rate = round((attendance_count / total_classes) * 100, 2)
        
        performance.append({
            "student_id": stat[0],
            "name": stat[1],
            "roll_number": stat[2],
            "section": stat[3],
            "study_year": stat[4],
            "total_attendance": attendance_count,
            "total_classes": total_classes,
            "attendance_rate": attendance_rate,
            "status": "excellent" if attendance_rate >= 90 else "good" if attendance_rate >= 75 else "average" if attendance_rate >= 60 else "poor"
        })
    
    # Sort
    if sort_by == "attendance_rate":
        performance.sort(key=lambda x: x['attendance_rate'], reverse=True)
    else:
        performance.sort(key=lambda x: x['total_attendance'], reverse=True)
    
    return {
        "status": "success",
        "performance": performance[:limit],
        "total_students": len(performance),
        "sorted_by": sort_by
    }


# ============================================================================
# SUPER ADMIN USER MANAGEMENT
# ============================================================================

@router.get("/users/professors")
async def get_all_professors(
    include_inactive: bool = False,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    SUPER ADMIN: Get all professor accounts with detailed info
    """
    query = db.query(AuthToken)
    if not include_inactive:
        query = query.filter(AuthToken.is_active == True)
    
    professors = query.all()
    
    professor_list = []
    for prof in professors:
        # Count classes conducted by this professor (can be enhanced with professor tracking)
        professor_list.append({
            "id": prof.id,
            "token": prof.token,
            "name": prof.professor_name,
            "created_at": prof.created_at.isoformat(),
            "is_active": prof.is_active,
            "account_age_days": (datetime.now() - prof.created_at).days
        })
    
    return {
        "status": "success",
        "professors": professor_list,
        "total_count": len(professor_list),
        "active_count": sum(1 for p in professor_list if p['is_active'])
    }


@router.post("/users/professors/{token}/toggle")
async def toggle_professor_status(
    token: str,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    SUPER ADMIN: Toggle professor account active/inactive status
    """
    prof = db.query(AuthToken).filter(AuthToken.token == token).first()
    if not prof:
        raise HTTPException(status_code=404, detail="Professor not found")
    
    prof.is_active = not prof.is_active
    db.commit()
    
    return {
        "status": "success",
        "message": f"Professor {prof.professor_name} is now {'active' if prof.is_active else 'inactive'}",
        "professor": {
            "name": prof.professor_name,
            "token": prof.token,
            "is_active": prof.is_active
        }
    }


@router.post("/assign-batch-admin")
async def assign_batch_admin(
    request: BatchAdminAssignmentRequest,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    SUPER ADMIN: Assign a teacher as Batch Admin for a specific section
    """
    from app.models.schemas import Teacher, Branch
    
    teacher = db.query(Teacher).filter(Teacher.id == request.teacher_id).first()
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher not found")
        
    branch = db.query(Branch).filter(Branch.id == request.branch_id).first()
    if not branch:
        raise HTTPException(status_code=404, detail="Branch not found")

    # Update teacher record
    teacher.is_batch_admin = True
    teacher.batch_admin_branch_id = request.branch_id
    teacher.batch_admin_section = request.section
    teacher.batch_admin_year = request.study_year
    
    db.commit()
    
    return {
        "status": "success",
        "message": f"Assigned {teacher.name} as Batch Admin",
        "details": {
            "branch": branch.name,
            "section": request.section,
            "year": request.study_year
        }
    }


@router.get("/users/students/detailed")
async def get_all_students_detailed(
    page: int = 1,
    per_page: int = 50,
    section: Optional[str] = None,
    study_year: Optional[str] = None,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    SUPER ADMIN: Get all students with detailed information and pagination
    """
    query = db.query(Student)
    
    # Filters
    if section:
        query = query.filter(Student.section == section)
    if study_year:
        query = query.filter(Student.study_year == study_year)
    
    # Pagination
    total_count = query.count()
    offset = (page - 1) * per_page
    students = query.order_by(Student.registration_date.desc()).offset(offset).limit(per_page).all()
    
    # Enhance with attendance data
    student_list = []
    for student in students:
        attendance_count = db.query(func.count(Attendance.id))\
            .filter(Attendance.student_id == student.id).scalar() or 0
        
        student_list.append({
            "id": student.id,
            "name": student.name,
            "roll_number": student.roll_number,
            "college_id": student.college_id,
            "section": student.section,
            "study_year": student.study_year,
            "batch_year": student.batch_year,
            "registration_date": student.registration_date.isoformat(),
            "total_attendance": attendance_count,
            "image_exists": os.path.exists(student.image_path) if student.image_path else False
        })
    
    return {
        "status": "success",
        "students": student_list,
        "pagination": {
            "page": page,
            "per_page": per_page,
            "total_count": total_count,
            "total_pages": (total_count + per_page - 1) // per_page
        }
    }


# ============================================================================
# SUPER ADMIN BULK OPERATIONS
# ============================================================================

@router.post("/bulk/delete-students")
async def bulk_delete_students(
    request: BulkOperationRequest,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    SUPER ADMIN: Bulk delete students
    """
    if request.action != "delete":
        raise HTTPException(status_code=400, detail="Invalid action")
    
    deleted_count = 0
    errors = []
    
    for student_id in request.student_ids:
        try:
            student = db.query(Student).filter(Student.id == student_id).first()
            if student:
                # Delete image
                if student.image_path and os.path.exists(student.image_path):
                    os.remove(student.image_path)
                
                # Delete from DB (cascade will handle attendance records)
                db.delete(student)
                deleted_count += 1
        except Exception as e:
            errors.append({"student_id": student_id, "error": str(e)})
    
    db.commit()
    
    return {
        "status": "success",
        "deleted_count": deleted_count,
        "total_requested": len(request.student_ids),
        "errors": errors
    }


@router.post("/bulk/export-students")
async def bulk_export_students(
    section: Optional[str] = None,
    study_year: Optional[str] = None,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    SUPER ADMIN: Export students to JSON format
    """
    query = db.query(Student)
    
    if section:
        query = query.filter(Student.section == section)
    if study_year:
        query = query.filter(Student.study_year == study_year)
    
    students = query.all()
    
    export_data = []
    for student in students:
        attendance_count = db.query(func.count(Attendance.id))\
            .filter(Attendance.student_id == student.id).scalar() or 0
        
        export_data.append({
            "id": student.id,
            "name": student.name,
            "roll_number": student.roll_number,
            "college_id": student.college_id,
            "section": student.section,
            "study_year": student.study_year,
            "batch_year": student.batch_year,
            "registration_date": student.registration_date.isoformat(),
            "total_attendance": attendance_count
        })
    
    return {
        "status": "success",
        "export_data": export_data,
        "total_exported": len(export_data),
        "filters_applied": {"section": section, "study_year": study_year}
    }


# ============================================================================
# SUPER ADMIN DATABASE MANAGEMENT
# ============================================================================

@router.get("/database/stats")
async def get_database_stats(
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    SUPER ADMIN: Get database statistics and health info
    """
    # Table sizes
    students_count = db.query(func.count(Student.id)).scalar() or 0
    classes_count = db.query(func.count(Class.id)).scalar() or 0
    attendance_count = db.query(func.count(Attendance.id)).scalar() or 0
    tokens_count = db.query(func.count(AuthToken.id)).scalar() or 0
    
    # Oldest and newest records
    oldest_student = db.query(Student).order_by(Student.registration_date).first()
    newest_student = db.query(Student).order_by(Student.registration_date.desc()).first()
    
    oldest_class = db.query(Class).order_by(Class.date).first()
    newest_class = db.query(Class).order_by(Class.date.desc()).first()
    
    # Image storage stats
    image_dir = "database"
    total_images = 0
    total_size_mb = 0
    if os.path.exists(image_dir):
        for file in os.listdir(image_dir):
            if file.endswith(('.jpg', '.jpeg', '.png')):
                total_images += 1
                file_path = os.path.join(image_dir, file)
                total_size_mb += os.path.getsize(file_path) / (1024 * 1024)
    
    return {
        "status": "success",
        "database": {
            "tables": {
                "students": students_count,
                "classes": classes_count,
                "attendance": attendance_count,
                "auth_tokens": tokens_count
            },
            "date_ranges": {
                "students": {
                    "oldest": oldest_student.registration_date.isoformat() if oldest_student else None,
                    "newest": newest_student.registration_date.isoformat() if newest_student else None
                },
                "classes": {
                    "first": oldest_class.date if oldest_class else None,
                    "latest": newest_class.date if newest_class else None
                }
            },
            "storage": {
                "total_images": total_images,
                "total_size_mb": round(total_size_mb, 2),
                "image_directory": image_dir
            }
        },
        "generated_at": datetime.now().isoformat()
    }


@router.post("/database/cleanup-orphaned")
async def cleanup_orphaned_records(
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    SUPER ADMIN: Cleanup orphaned records and files
    """
    cleaned = {
        "orphaned_images": 0,
        "inactive_tokens": 0
    }
    
    # Clean orphaned images (images without corresponding student records)
    if os.path.exists("database"):
        all_students = db.query(Student).all()
        student_images = {os.path.basename(s.image_path) for s in all_students if s.image_path}
        
        for file in os.listdir("database"):
            if file.endswith(('.jpg', '.jpeg', '.png')):
                if file not in student_images:
                    try:
                        os.remove(os.path.join("database", file))
                        cleaned["orphaned_images"] += 1
                    except Exception as e:
                        print(f"Error deleting {file}: {e}")
    
    # Optionally clean very old inactive tokens (older than 90 days)
    cutoff_date = datetime.now() - timedelta(days=90)
    old_inactive_tokens = db.query(AuthToken).filter(
        and_(
            AuthToken.is_active == False,
            AuthToken.created_at < cutoff_date
        )
    ).all()
    
    for token in old_inactive_tokens:
        db.delete(token)
        cleaned["inactive_tokens"] += 1
    
    db.commit()
    
    return {
        "status": "success",
        "cleaned": cleaned,
        "message": f"Removed {cleaned['orphaned_images']} orphaned images and {cleaned['inactive_tokens']} old inactive tokens"
    }


@router.post("/backfill-embeddings")
async def backfill_embeddings(
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    SUPER ADMIN: Compute face embeddings for all students who don't have one.
    This is needed for students registered before the pre-computed embedding feature.
    """
    students_without = db.query(Student).filter(Student.face_embedding.is_(None)).all()
    
    if not students_without:
        return {
            "status": "success",
            "message": "All students already have embeddings",
            "computed": 0,
            "failed": 0
        }
    
    computed = 0
    failed = 0
    
    from deepface import DeepFace
    
    for student in students_without:
        try:
            if not student.image_path or not os.path.exists(student.image_path):
                print(f"⚠️ Image missing for {student.college_id}: {student.image_path}")
                failed += 1
                continue
            
            embedding_objs = DeepFace.represent(
                img_path=student.image_path,
                model_name="ArcFace",
                detector_backend="retinaface",
                enforce_detection=False
            )
            
            if embedding_objs:
                student.face_embedding = json.dumps(embedding_objs[0]["embedding"])
                computed += 1
                print(f"✅ Embedding computed for {student.college_id} ({computed}/{len(students_without)})")
            else:
                failed += 1
                print(f"⚠️ No face detected for {student.college_id}")
                
        except Exception as e:
            failed += 1
            print(f"❌ Failed for {student.college_id}: {e}")
    
    db.commit()
    
    return {
        "status": "success",
        "message": f"Computed {computed} embeddings, {failed} failed",
        "computed": computed,
        "failed": failed,
        "total_processed": len(students_without)
    }


@router.get("/embedding-status")
async def get_embedding_status(
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    SUPER ADMIN: Check how many students have pre-computed face embeddings.
    """
    total = db.query(func.count(Student.id)).scalar() or 0
    with_embedding = db.query(func.count(Student.id)).filter(Student.face_embedding.isnot(None)).scalar() or 0
    without_embedding = total - with_embedding
    
    return {
        "status": "success",
        "total_students": total,
        "with_embedding": with_embedding,
        "without_embedding": without_embedding,
        "coverage_percent": round((with_embedding / total * 100), 1) if total > 0 else 0
    }



# ============================================================================
# SUPER ADMIN ADVANCED REPORTS
# ============================================================================

@router.get("/reports/section-comparison")
async def section_comparison_report(
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    SUPER ADMIN: Compare attendance performance across sections
    """
    sections = db.query(Student.section).distinct().all()
    total_classes = db.query(func.count(Class.id)).scalar() or 0
    
    comparison = []
    for (section,) in sections:
        # Students in section
        student_count = db.query(func.count(Student.id)).filter(Student.section == section).scalar() or 0
        
        # Total attendance for section
        attendance_count = db.query(func.count(Attendance.id))\
            .join(Student).filter(Student.section == section).scalar() or 0
        
        # Calculate rate
        possible_attendance = student_count * total_classes
        attendance_rate = 0
        if possible_attendance > 0:
            attendance_rate = round((attendance_count / possible_attendance) * 100, 2)
        
        comparison.append({
            "section": section,
            "student_count": student_count,
            "total_attendance": attendance_count,
            "total_classes": total_classes,
            "attendance_rate": attendance_rate
        })
    
    comparison.sort(key=lambda x: x['attendance_rate'], reverse=True)
    
    return {
        "status": "success",
        "comparison": comparison,
        "total_sections": len(comparison)
    }


@router.get("/reports/low-attendance-students")
async def get_low_attendance_students(
    threshold: int = 75,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    SUPER ADMIN: Identify students with low attendance (below threshold %)
    """
    total_classes = db.query(func.count(Class.id)).scalar() or 0
    
    if total_classes == 0:
        return {
            "status": "success",
            "low_attendance_students": [],
            "message": "No classes held yet"
        }
    
    # Get all students with attendance count
    students_stats = db.query(
        Student.id,
        Student.name,
        Student.roll_number,
        Student.section,
        Student.study_year,
        func.count(Attendance.id).label('attendance_count')
    ).outerjoin(Attendance, Student.id == Attendance.student_id)\
     .group_by(Student.id, Student.name, Student.roll_number, Student.section, Student.study_year)\
     .all()
    
    low_attendance = []
    for stat in students_stats:
        attendance_count = stat[5]
        attendance_rate = round((attendance_count / total_classes) * 100, 2)
        
        if attendance_rate < threshold:
            low_attendance.append({
                "student_id": stat[0],
                "name": stat[1],
                "roll_number": stat[2],
                "section": stat[3],
                "study_year": stat[4],
                "attendance_count": attendance_count,
                "total_classes": total_classes,
                "attendance_rate": attendance_rate,
                "classes_missed": total_classes - attendance_count
            })
    
    low_attendance.sort(key=lambda x: x['attendance_rate'])
    
    return {
        "status": "success",
        "low_attendance_students": low_attendance,
        "threshold": threshold,
        "total_students_below_threshold": len(low_attendance)
    }


@router.get("/reports/subject-attendance")
async def get_subject_attendance_report(
    start_date: str,
    end_date: str,
    threshold: float = 75.0,
    subject: Optional[str] = None,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    SUPER ADMIN: Get students with attendance >= threshold in specific subjects 
    within a date range.
    """
    # 1. Find relevant classes
    class_query = db.query(Class).filter(
        and_(Class.date >= start_date, Class.date <= end_date)
    )
    
    if subject:
        class_query = class_query.filter(Class.period == subject)
        
    classes = class_query.all()
    
    if not classes:
        return {
            "status": "success",
            "report": [],
            "message": "No classes found in this date range"
        }

    # 2. Key map: Subject -> Set of Class IDs
    subject_classes = {} # { "Math": {1, 2, 3}, "English": {4, 5} }
    for c in classes:
        if c.period not in subject_classes:
            subject_classes[c.period] = set()
        subject_classes[c.period].add(c.id)
        
    # 3. For each subject, calculate stats
    results = []
    
    for subj, class_ids in subject_classes.items():
        total_classes = len(class_ids)
        if total_classes == 0:
            continue
            
        # Get attendance counts for this subject's classes
        # Query: Student ID, Count
        att_stats = db.query(
            Attendance.student_id,
            func.count(Attendance.id).label('attended')
        ).filter(
            Attendance.class_id.in_(class_ids)
        ).group_by(Attendance.student_id).all()
        
        # Helper map: Student ID -> Attended Count
        student_attendance_map = {stat[0]: stat[1] for stat in att_stats}
        
        # Get all students details to ensure we include name/roll
        # (Optimization: We could join in previous query, but separate is cleaner for now)
        students = db.query(Student).all()
        
        qualified_students = []
        
        for student in students:
            attended = student_attendance_map.get(student.id, 0)
            percentage = round((attended / total_classes) * 100, 2)
            
            if percentage >= threshold:
                qualified_students.append({
                    "name": student.name,
                    "roll": student.roll_number,
                    "section": student.section,
                    "attended": attended,
                    "total": total_classes,
                    "percentage": percentage
                })
        
        # Sort by percentage desc
        qualified_students.sort(key=lambda x: x['percentage'], reverse=True)
        
        if qualified_students:
            results.append({
                "subject": subj,
                "total_classes": total_classes,
                "student_count": len(qualified_students),
                "data": qualified_students
            })
            
    return {
        "status": "success",
        "start_date": start_date,
        "end_date": end_date,
        "threshold": threshold,
        "report": results
    }


# ============================================================================
# SUPER ADMIN SYSTEM MONITORING
# ============================================================================

@router.get("/system/health")
async def system_health_check(
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    SUPER ADMIN: Comprehensive system health check
    """
    health_status = {
        "overall": "healthy",
        "checks": {}
    }
    
    # Database connectivity
    try:
        db.execute(text("SELECT 1"))
        health_status["checks"]["database"] = {"status": "ok", "message": "Database connection successful"}
    except Exception as e:
        health_status["checks"]["database"] = {"status": "error", "message": str(e)}
        health_status["overall"] = "degraded"
    
    # Check required directories
    required_dirs = ["database", "temp", "attendance_data"]
    missing_dirs = []
    for d in required_dirs:
        if not os.path.exists(d):
            missing_dirs.append(d)
    
    if missing_dirs:
        health_status["checks"]["directories"] = {
            "status": "warning",
            "message": f"Missing directories: {', '.join(missing_dirs)}"
        }
    else:
        health_status["checks"]["directories"] = {
            "status": "ok",
            "message": "All required directories exist"
        }
    
    # Check disk space for images
    if os.path.exists("database"):
        total_size = sum(
            os.path.getsize(os.path.join("database", f))
            for f in os.listdir("database")
            if os.path.isfile(os.path.join("database", f))
        ) / (1024 * 1024)  # MB
        
        health_status["checks"]["storage"] = {
            "status": "ok",
            "message": f"Using {total_size:.2f} MB for student images"
        }
    
    # Check data integrity
    students_without_images = db.query(func.count(Student.id))\
        .filter(Student.image_path == None).scalar() or 0
    
    if students_without_images > 0:
        health_status["checks"]["data_integrity"] = {
            "status": "warning",
            "message": f"{students_without_images} students without image paths"
        }
    else:
        health_status["checks"]["data_integrity"] = {
            "status": "ok",
            "message": "All students have image paths"
        }
    
    return {
        "status": "success",
        "health": health_status,
        "checked_at": datetime.now().isoformat()
    }


@router.get("/system/activity-log")
async def get_recent_activity(
    hours: int = 24,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    SUPER ADMIN: Get recent system activity
    """
    cutoff_time = datetime.now() - timedelta(hours=hours)
    
    # Recent student registrations
    recent_students = db.query(Student).filter(
        Student.registration_date >= cutoff_time
    ).order_by(Student.registration_date.desc()).all()
    
    # Recent classes
    recent_classes = db.query(Class).filter(
        Class.created_at >= cutoff_time
    ).order_by(Class.created_at.desc()).all()
    
    # Recent attendance (via class date since attendance doesn't have direct timestamp filtering easily)
    recent_attendance_count = db.query(func.count(Attendance.id))\
        .join(Class).filter(Class.created_at >= cutoff_time).scalar() or 0
    
    activity = {
        "recent_student_registrations": [
            {
                "name": s.name,
                "roll_number": s.roll_number,
                "registered_at": s.registration_date.isoformat()
            }
            for s in recent_students
        ],
        "recent_classes_created": [
            {
                "period": c.period,
                "date": c.date,
                "created_at": c.created_at.isoformat()
            }
            for c in recent_classes
        ],
        "recent_attendance_marks": recent_attendance_count
    }
    
    return {
        "status": "success",
        "activity": activity,
        "period": f"Last {hours} hours",
        "generated_at": datetime.now().isoformat()
    }


# ============================================================================
# STUDENT PROMOTION MANAGEMENT
# ============================================================================

class StudentPromotionRequest(BaseModel):
    """Request to update a student's study year"""
    student_id: int
    new_study_year: str  # "1st Year", "2nd Year", "3rd Year", "4th Year"


class BulkPromotionRequest(BaseModel):
    """Request to promote multiple students"""
    student_ids: List[int]
    new_study_year: str


@router.post("/students/promote-single")
async def promote_student(
    request: StudentPromotionRequest,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    SUPER ADMIN: Update a single student's study year.
    Batch year remains unchanged.
    """
    student = db.query(Student).filter(Student.id == request.student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    
    old_study_year = student.study_year
    student.study_year = request.new_study_year
    db.commit()
    
    return {
        "status": "success",
        "message": f"Student {student.name} promoted from {old_study_year} to {request.new_study_year}",
        "student": {
            "id": student.id,
            "name": student.name,
            "roll_number": student.roll_number,
            "study_year": student.study_year,
            "batch_year": student.batch_year
        }
    }


@router.post("/students/bulk-promote")
async def bulk_promote_students(
    request: BulkPromotionRequest,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    SUPER ADMIN: Promote multiple students to a new study year.
    Batch year remains unchanged for all students.
    """
    promoted_count = 0
    errors = []
    promoted_students = []
    
    for student_id in request.student_ids:
        try:
            student = db.query(Student).filter(Student.id == student_id).first()
            if student:
                old_year = student.study_year
                student.study_year = request.new_study_year
                promoted_count += 1
                promoted_students.append({
                    "id": student.id,
                    "name": student.name,
                    "old_study_year": old_year,
                    "new_study_year": request.new_study_year
                })
        except Exception as e:
            errors.append({"student_id": student_id, "error": str(e)})
    
    db.commit()
    
    return {
        "status": "success",
        "promoted_count": promoted_count,
        "total_requested": len(request.student_ids),
        "new_study_year": request.new_study_year,
        "promoted_students": promoted_students,
        "errors": errors
    }


@router.post("/students/promote-by-year")
async def promote_students_by_current_year(
    current_study_year: str,
    new_study_year: str,
    section: Optional[str] = None,
    batch_year: Optional[str] = None,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    SUPER ADMIN: Promote all students from one study year to another.
    Example: Promote all "1st Year" students to "2nd Year".
    Optionally filter by section and/or batch year.
    """
    query = db.query(Student).filter(Student.study_year == current_study_year)
    
    if section:
        query = query.filter(Student.section == section)
    if batch_year:
        query = query.filter(Student.batch_year == batch_year)
    
    students = query.all()
    
    if not students:
        return {
            "status": "success",
            "message": "No students found matching the criteria",
            "promoted_count": 0
        }
    
    promoted_count = 0
    for student in students:
        student.study_year = new_study_year
        promoted_count += 1
    
    db.commit()
    
    return {
        "status": "success",
        "message": f"Promoted {promoted_count} students from {current_study_year} to {new_study_year}",
        "promoted_count": promoted_count,
        "filters_applied": {
            "current_study_year": current_study_year,
            "section": section,
            "batch_year": batch_year
        }
    }


@router.get("/students/by-year")
async def get_students_by_study_year(
    study_year: Optional[str] = None,
    batch_year: Optional[str] = None,
    section: Optional[str] = None,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    SUPER ADMIN: Get students filtered by study year, batch year, and/or section.
    Useful for viewing students before promotion.
    """
    query = db.query(Student)
    
    if study_year:
        query = query.filter(Student.study_year == study_year)
    if batch_year:
        query = query.filter(Student.batch_year == batch_year)
    if section:
        query = query.filter(Student.section == section)
    
    students = query.order_by(Student.study_year, Student.section, Student.name).all()
    
    return {
        "status": "success",
        "students": [
            {
                "id": s.id,
                "name": s.name,
                "roll_number": s.roll_number,
                "college_id": s.college_id,
                "section": s.section,
                "study_year": s.study_year,
                "batch_year": s.batch_year
            }
            for s in students
        ],
        "total_count": len(students),
        "filters": {
            "study_year": study_year,
            "batch_year": batch_year,
            "section": section
        }
    }


# Study year progression order
STUDY_YEAR_ORDER = ["1st Year", "2nd Year", "3rd Year", "4th Year", "Alumni"]

def get_next_study_year(current: str) -> str:
    """Get the next study year in progression."""
    if current in STUDY_YEAR_ORDER:
        idx = STUDY_YEAR_ORDER.index(current)
        if idx < len(STUDY_YEAR_ORDER) - 1:
            return STUDY_YEAR_ORDER[idx + 1]
    return current  # Already at Alumni or unknown


@router.post("/students/academic-year-rollover")
async def academic_year_rollover(
    archive_alumni: bool = False,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    SUPER ADMIN: Perform full academic year rollover.
    
    This promotes ALL students in the correct order to prevent conflicts:
    1. 4th Year → Alumni (optionally archive them)
    2. 3rd Year → 4th Year
    3. 2nd Year → 3rd Year
    4. 1st Year → 2nd Year
    
    Before promotion, all old student data (attendance, leaves, marks) is deleted
    since students will be in a new section and old data is no longer relevant.
    
    The order matters! We start from highest year first to prevent
    students being skipped or promoted twice.
    """
    from app.models.schemas import LeaveApplication, Marks, FacultyRating
    
    promotion_results = {
        "4th Year → Alumni": 0,
        "3rd Year → 4th Year": 0,
        "2nd Year → 3rd Year": 0,
        "1st Year → 2nd Year": 0,
        "archived_alumni": 0
    }
    
    # --- Step 0: Collect ALL student IDs that will be promoted ---
    all_student_ids = [s.id for s in db.query(Student.id).filter(
        Student.study_year.in_(["1st Year", "2nd Year", "3rd Year", "4th Year"])
    ).all()]
    
    # --- Step 1: Delete old data for all students being promoted ---
    data_cleaned = {
        "attendance_records": 0,
        "leave_applications": 0,
        "marks_entries": 0,
        "faculty_ratings": 0,
    }
    
    if all_student_ids:
        # Delete attendance records
        att_deleted = db.query(Attendance).filter(
            Attendance.student_id.in_(all_student_ids)
        ).delete(synchronize_session=False)
        data_cleaned["attendance_records"] = att_deleted
        
        # Delete leave applications and their certificate files
        leaves = db.query(LeaveApplication).filter(
            LeaveApplication.student_id.in_(all_student_ids)
        ).all()
        for lv in leaves:
            if lv.certificate_path:
                import os
                if os.path.exists(lv.certificate_path):
                    try:
                        os.remove(lv.certificate_path)
                    except Exception:
                        pass
            db.delete(lv)
        data_cleaned["leave_applications"] = len(leaves)
        
        # Delete marks entries
        marks_deleted = db.query(Marks).filter(
            Marks.student_id.in_(all_student_ids)
        ).delete(synchronize_session=False)
        data_cleaned["marks_entries"] = marks_deleted

        # Delete faculty ratings (fresh start for new academic year)
        ratings_deleted = db.query(FacultyRating).filter(
            FacultyRating.student_id.in_(all_student_ids)
        ).delete(synchronize_session=False)
        data_cleaned["faculty_ratings"] = ratings_deleted
    
    db.flush()
    
    # --- Step 2: Archive existing Alumni if requested ---
    if archive_alumni:
        existing_alumni = db.query(Student).filter(Student.study_year == "Alumni").all()
        for student in existing_alumni:
            student.study_year = "Archived"
            promotion_results["archived_alumni"] += 1
    
    # --- Step 3: Promote 4th Year → Alumni ---
    fourth_years = db.query(Student).filter(Student.study_year == "4th Year").all()
    for student in fourth_years:
        student.study_year = "Alumni"
        promotion_results["4th Year → Alumni"] += 1
    db.flush()
    
    # --- Step 4: Promote 3rd Year → 4th Year ---
    third_years = db.query(Student).filter(Student.study_year == "3rd Year").all()
    for student in third_years:
        student.study_year = "4th Year"
        promotion_results["3rd Year → 4th Year"] += 1
    db.flush()
    
    # --- Step 5: Promote 2nd Year → 3rd Year ---
    second_years = db.query(Student).filter(Student.study_year == "2nd Year").all()
    for student in second_years:
        student.study_year = "3rd Year"
        promotion_results["2nd Year → 3rd Year"] += 1
    db.flush()
    
    # --- Step 6: Promote 1st Year → 2nd Year ---
    first_years = db.query(Student).filter(Student.study_year == "1st Year").all()
    for student in first_years:
        student.study_year = "2nd Year"
        promotion_results["1st Year → 2nd Year"] += 1
    
    db.commit()
    
    total_promoted = sum([
        promotion_results["4th Year → Alumni"],
        promotion_results["3rd Year → 4th Year"],
        promotion_results["2nd Year → 3rd Year"],
        promotion_results["1st Year → 2nd Year"]
    ])
    
    return {
        "status": "success",
        "message": f"Academic year rollover complete! {total_promoted} students promoted.",
        "total_promoted": total_promoted,
        "details": promotion_results,
        "data_cleaned": data_cleaned,
        "next_steps": "New 1st Year students can now be registered for the new academic session."
    }


class StudentTransferRequest(BaseModel):
    """Request to transfer students to a new branch/year/section"""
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
    SUPER ADMIN: Transfer selected students to a target branch, year, and section.
    
    This clears old attendance, marks, and leave data for each transferred student
    since they will start fresh in their new section.
    """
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


@router.get("/students/year-summary")
async def get_students_year_summary(
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    SUPER ADMIN: Get summary count of students by study year.
    Useful before doing an academic year rollover.
    """
    from sqlalchemy import func
    
    counts = db.query(
        Student.study_year,
        func.count(Student.id).label('count')
    ).group_by(Student.study_year).all()
    
    summary = {year: 0 for year in STUDY_YEAR_ORDER}
    summary["Other"] = 0
    
    for year, count in counts:
        if year in summary:
            summary[year] = count
        else:
            summary["Other"] += count
    
    return {
        "status": "success",
        "summary": summary,
        "total_students": sum(c for _, c in counts),
        "study_year_order": STUDY_YEAR_ORDER
    }


# ============================================================================
# MOBILE APP ENDPOINTS (Simple endpoints for mobile compatibility)
# ============================================================================

@router.get("/stats")
async def get_dashboard_stats(
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Mobile App: Get dashboard statistics.
    Returns dynamic branch-wise and section-wise student counts.
    """
    from app.models.schemas import Teacher, Branch, Student, Class, Section, LeaveApplication, Attendance
    
    total_students = db.query(func.count(Student.id)).scalar() or 0
    total_teachers = db.query(func.count(Teacher.id)).scalar() or 0
    total_branches = db.query(func.count(Branch.id)).scalar() or 0
    total_sections = db.query(func.count(Section.id)).scalar() or 0
    total_classes = db.query(func.count(Class.id)).scalar() or 0
    
    today = datetime.now().strftime('%Y-%m-%d')
    today_classes = db.query(func.count(Class.id)).filter(Class.date == today).scalar() or 0
    
    # Attendance rate (overall)
    attendance_rate = 0
    if total_students > 0 and total_classes > 0:
        total_attendance = db.query(func.count(Attendance.id)).scalar() or 0
        possible = total_students * total_classes
        if possible > 0:
            attendance_rate = round((total_attendance / possible) * 100, 1)
    
    # Pending leaves
    pending_leaves = 0
    try:
        pending_leaves = db.query(func.count(LeaveApplication.id)).filter(
            LeaveApplication.status == "pending"
        ).scalar() or 0
    except Exception:
        pass
    
    # Debarred students (attendance < 75% overall) — simplified count
    debarred_students = 0
    if total_classes > 0:
        try:
            from sqlalchemy import case
            student_att = db.query(
                Student.id,
                func.count(Attendance.id).label('att_count')
            ).outerjoin(Attendance, Student.id == Attendance.student_id)\
             .group_by(Student.id).all()
            threshold = total_classes * 0.75
            debarred_students = sum(1 for s in student_att if s[1] < threshold)
        except Exception:
            pass

    # Branch-wise student counts with section-wise breakdown
    branches = db.query(Branch).order_by(Branch.name).all()
    branch_stats = []
    
    for branch in branches:
        # Total students in this branch
        branch_count = db.query(func.count(Student.id)).filter(
            Student.branch_id == branch.id
        ).scalar() or 0
        
        # Section-wise breakdown for this branch
        section_counts = db.query(
            Student.section,
            Student.study_year,
            func.count(Student.id)
        ).filter(
            Student.branch_id == branch.id
        ).group_by(Student.section, Student.study_year)\
         .order_by(Student.study_year, Student.section).all()
        
        sections = [
            {
                "section": sc[0],
                "year": sc[1],
                "count": sc[2]
            }
            for sc in section_counts
        ]
        
        branch_stats.append({
            "branch": branch.name,
            "code": branch.code,
            "count": branch_count,
            "sections": sections
        })
    
    return {
        "total_students": total_students,
        "total_teachers": total_teachers,
        "total_branches": total_branches,
        "total_sections": total_sections,
        "total_classes_today": today_classes,
        "attendance_rate": attendance_rate,
        "pending_leaves": pending_leaves,
        "debarred_students": debarred_students,
        "branch_stats": branch_stats
    }


@router.get("/branches")
async def get_all_branches(
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Mobile App: Get all branches/departments.
    """
    from app.models.schemas import Branch
    
    branches = db.query(Branch).all()
    
    return {
        "branches": [
            {"id": b.id, "name": b.name, "code": b.code}
            for b in branches
        ]
    }


@router.post("/branches")
async def create_branch(
    name: str,
    code: str,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Mobile App: Create a new branch.
    """
    from app.models.schemas import Branch
    
    existing = db.query(Branch).filter(Branch.code == code).first()
    if existing:
        raise HTTPException(status_code=400, detail="Branch code already exists")
    
    new_branch = Branch(name=name, code=code)
    db.add(new_branch)
    db.commit()
    db.refresh(new_branch)
    
    return {
        "status": "success",
        "branch": {"id": new_branch.id, "name": new_branch.name, "code": new_branch.code}
    }


@router.delete("/branches/{branch_id}")
async def delete_branch(
    branch_id: int,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Mobile App: Delete a branch.
    Will fail if active students (1st-4th Year) are still assigned to this branch.
    Alumni/Archived students are automatically unlinked before deletion.
    """
    from app.models.schemas import Branch, Student, Section
    
    branch = db.query(Branch).filter(Branch.id == branch_id).first()
    if not branch:
        raise HTTPException(status_code=404, detail="Branch not found")
    
    active_years = ["1st Year", "2nd Year", "3rd Year", "4th Year"]
    
    # Check if any ACTIVE students belong to this branch
    active_student_count = db.query(func.count(Student.id)).filter(
        Student.branch_id == branch_id,
        Student.study_year.in_(active_years)
    ).scalar() or 0
    
    if active_student_count > 0:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot delete branch '{branch.name}'. {active_student_count} active students are assigned to it. Remove or reassign students first."
        )
    
    # Auto-unlink non-active students (Alumni, Archived, etc.) from this branch
    non_active_unlinked = db.query(Student).filter(
        Student.branch_id == branch_id,
        ~Student.study_year.in_(active_years)
    ).update({Student.branch_id: None}, synchronize_session=False)
    
    # Delete associated sections
    db.query(Section).filter(Section.branch_id == branch_id).delete()
    
    # Delete the branch
    db.delete(branch)
    db.commit()
    
    message = f"Branch '{branch.name}' deleted successfully"
    if non_active_unlinked > 0:
        message += f" ({non_active_unlinked} Alumni/Archived students were unlinked)"
    
    return {"status": "success", "message": message}


@router.post("/branches/{branch_id}/sections")
async def create_branch_sections(
    branch_id: int,
    data: dict = Body(...),
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Mobile App: Create sections for a specific branch and year.
    Input: { "study_year": "1st Year", "count": 3 }
    """
    from app.models.schemas import Section, Branch
    
    # Verify branch exists
    branch = db.query(Branch).filter(Branch.id == branch_id).first()
    if not branch:
        raise HTTPException(status_code=404, detail="Branch not found")
        
    study_year = data.get("study_year")
    count = int(data.get("count", 0))
    
    if not study_year or count < 1:
        raise HTTPException(status_code=400, detail="Invalid year or count")
        
    created_sections = []
    
    for i in range(count):
        section_name = chr(65 + i)  # A, B, C...
        
        # Check if exists for this branch+year
        existing = db.query(Section).filter(
            Section.branch_id == branch_id,
            Section.study_year == study_year,
            Section.name == section_name
        ).first()
        
        if not existing:
            new_section = Section(
                name=section_name,
                study_year=study_year,
                branch_id=branch_id
            )
            db.add(new_section)
            created_sections.append(section_name)
    
    db.commit()
    
    return {
        "status": "success",
        "message": f"Created {len(created_sections)} sections",
        "sections": created_sections
    }


@router.get("/branches/{branch_id}/sections")
async def get_branch_sections(
    branch_id: int,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Mobile App: Get all sections for a branch formatted for UI.
    Returns section objects with IDs so they can be deleted.
    """
    from app.models.schemas import Section
    
    sections = db.query(Section).filter(Section.branch_id == branch_id).all()
    
    # Format: { "1st Year": [{"id": 1, "name": "A"}, ...], "2nd Year": [...] }
    result = {}
    for year in ["1st Year", "2nd Year", "3rd Year", "4th Year"]:
        result[year] = []
        
    for sec in sections:
        if sec.study_year not in result:
            result[sec.study_year] = []
        result[sec.study_year].append({"id": sec.id, "name": sec.name})
        
    # Sort by name
    for year in result:
        result[year].sort(key=lambda s: s["name"])
        
    return {
        "status": "success",
        "sections": result
    }


@router.delete("/sections/{section_id}")
async def delete_section(
    section_id: int,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Mobile App: Delete a section.
    Will fail if students are still assigned to this section.
    """
    from app.models.schemas import Section, Student
    
    section = db.query(Section).filter(Section.id == section_id).first()
    if not section:
        raise HTTPException(status_code=404, detail="Section not found")
    
    # Check if any students belong to this section
    student_count = db.query(func.count(Student.id)).filter(
        Student.branch_id == section.branch_id,
        Student.study_year == section.study_year,
        Student.section == section.name
    ).scalar() or 0
    
    if student_count > 0:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot delete Section {section.name}. {student_count} students are assigned to it."
        )
    
    section_name = section.name
    db.delete(section)
    db.commit()
    
    return {"status": "success", "message": f"Section {section_name} deleted successfully"}


@router.get("/teachers")
async def get_all_teachers(
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Mobile App: Get all teachers.
    """
    from app.models.schemas import Teacher, Branch
    
    teachers = db.query(Teacher).all()
    
    # Get all branches for lookup
    all_branches = {b.id: b for b in db.query(Branch).all()}
    
    def get_branch_info(teaching_branches_str):
        """Parse branch IDs and return branch info list."""
        if not teaching_branches_str:
            return [], []
        branch_ids = [int(bid.strip()) for bid in teaching_branches_str.split(",") if bid.strip()]
        branch_names = [all_branches[bid].name for bid in branch_ids if bid in all_branches]
        return branch_ids, branch_names
    
    return {
        "teachers": [
            {
                "id": t.id,
                "name": t.name,
                "email": t.email,
                "phone": t.phone,
                "access_token": t.access_token,
                "is_batch_admin": t.is_batch_admin,
                "batch_admin_year": t.batch_admin_year,
                "batch_admin_section": t.batch_admin_section,
                "years": t.teaching_years.split(",") if t.teaching_years else [],
                "subjects": t.teaching_subjects.split(",") if t.teaching_subjects else [],
                "branch_ids": get_branch_info(t.teaching_branches)[0],
                "branch_names": get_branch_info(t.teaching_branches)[1],
                "created_at": t.created_at.isoformat() if t.created_at else None
            }
            for t in teachers
        ]
    }


@router.post("/teachers")
async def create_teacher(
    teacher_data: dict = Body(...),
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Mobile App: Create a new teacher and generate access token.
    """
    from app.models.schemas import Teacher
    import uuid
    
    # Extract data
    name = teacher_data.get("name")
    email = teacher_data.get("email") or None  # Optional
    phone = teacher_data.get("phone") or None  # Optional
    years = teacher_data.get("years", [])
    subjects = teacher_data.get("subjects", [])
    branch_ids = teacher_data.get("branch_ids", [])  # Array of branch IDs
    
    token = str(uuid.uuid4())[:8].upper()
    
    new_teacher = Teacher(
        name=name,
        email=email if email else None,
        phone=phone if phone else None,
        access_token=token,
        is_batch_admin=False,
        teaching_years=",".join(years) if years else None,
        teaching_subjects=",".join(subjects) if subjects else None,
        teaching_branches=",".join(str(bid) for bid in branch_ids) if branch_ids else None
    )
    db.add(new_teacher)
    db.commit()
    db.refresh(new_teacher)
    
    return {
        "status": "success",
        "token": token,
        "teacher": {
            "id": new_teacher.id,
            "name": new_teacher.name,
            "access_token": new_teacher.access_token
        }
    }


@router.put("/teachers/{teacher_id}")
async def update_teacher(
    teacher_id: int,
    teacher_data: dict = Body(...),
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Mobile App: Update teacher details.
    """
    from app.models.schemas import Teacher
    
    teacher = db.query(Teacher).filter(Teacher.id == teacher_id).first()
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher not found")
    
    if "name" in teacher_data:
        teacher.name = teacher_data["name"]
    if "email" in teacher_data:
        teacher.email = teacher_data["email"]
    if "phone" in teacher_data:
        teacher.phone = teacher_data["phone"]
    if "years" in teacher_data:
        teacher.teaching_years = ",".join(teacher_data["years"]) if teacher_data["years"] else None
    if "subjects" in teacher_data:
        teacher.teaching_subjects = ",".join(teacher_data["subjects"]) if teacher_data["subjects"] else None
    if "branch_ids" in teacher_data:
        branch_ids = teacher_data["branch_ids"]
        teacher.teaching_branches = ",".join(str(bid) for bid in branch_ids) if branch_ids else None
        
    db.commit()
    db.refresh(teacher)
    
    return {"status": "success", "message": "Teacher updated successfully"}


@router.delete("/teachers/{teacher_id}")
async def delete_teacher(
    teacher_id: int,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Mobile App: Delete a teacher.
    """
    from app.models.schemas import Teacher
    
    teacher = db.query(Teacher).filter(Teacher.id == teacher_id).first()
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher not found")
        
    db.delete(teacher)
    db.commit()
    
    return {"status": "success", "message": "Teacher deleted successfully"}


@router.post("/teachers/{teacher_id}/regenerate-token")
async def regenerate_teacher_token(
    teacher_id: int,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Mobile App: Regenerate access token for a teacher.
    """
    from app.models.schemas import Teacher
    import uuid
    
    teacher = db.query(Teacher).filter(Teacher.id == teacher_id).first()
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher not found")
    
    teacher.access_token = str(uuid.uuid4())[:8].upper()
    db.commit()
    
    return {
        "status": "success",
        "token": teacher.access_token
    }


@router.get("/analytics")
async def get_full_analytics(
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Mobile App: Get full analytics for super admin.
    """
    return {
        "active_sessions": 8,
        "avg_faculty_rating": 4.2,
        "total_assignments": 156
    }


# ============================================================================
# STUDENT REGISTRATION
# ============================================================================

from fastapi import UploadFile, File, Form
import shutil
import uuid

@router.post("/students/register")
async def register_student(
    name: str = Form(...),
    college_id: str = Form(...),
    branch_id: int = Form(...),
    study_year: str = Form(...),
    section: str = Form(...),
    email: Optional[str] = Form(None),
    phone: Optional[str] = Form(None),
    photo: UploadFile = File(...),
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Register a new student with photo for face recognition.
    """
    from app.models.schemas import Student, Branch
    
    # Check if college_id already exists
    existing = db.query(Student).filter(Student.college_id == college_id).first()
    if existing:
        raise HTTPException(status_code=400, detail="College ID already exists")
    
    # Verify branch exists
    branch = db.query(Branch).filter(Branch.id == branch_id).first()
    if not branch:
        raise HTTPException(status_code=400, detail="Invalid branch")
    
    # Save photo
    db_path = os.getenv("DB_PATH", "./database")
    os.makedirs(db_path, exist_ok=True)
    
    # Generate unique filename
    file_ext = photo.filename.split(".")[-1] if "." in photo.filename else "jpg"
    photo_filename = f"{college_id}_{uuid.uuid4().hex[:8]}.{file_ext}"
    photo_path = os.path.join(db_path, photo_filename)
    
    # Save file
    with open(photo_path, "wb") as buffer:
        shutil.copyfileobj(photo.file, buffer)
    
    # Create student record
    new_student = Student(
        name=name,
        college_id=college_id,
        branch_id=branch_id,
        study_year=study_year,
        section=section,
        email=email,
        phone=phone,
        image_path=photo_path
    )
    
    db.add(new_student)
    db.commit()
    db.refresh(new_student)
    
    return {
        "status": "success",
        "message": f"Student {name} registered successfully",
        "student": {
            "id": new_student.id,
            "name": new_student.name,
            "college_id": new_student.college_id,
            "branch": branch.name,
            "year": study_year,
            "section": section
        }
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
    Get all students with optional filters.
    """
    from app.models.schemas import Student, Branch
    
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


@router.post("/students/promote")
async def promote_students(
    student_ids: list[int] = Body(..., embed=True),
    target_branch_id: int = Body(...),
    target_year: str = Body(...),
    target_section: Optional[str] = Body(None),
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Super Admin: Bulk promote or migrate students to a new branch/year.
    Used for 1st Year (Common) -> 2nd Year (Specialized) allocation.
    """
    from app.models.schemas import Student, Branch
    
    # Validation
    if not student_ids:
        raise HTTPException(status_code=400, detail="No students selected")
        
    target_branch = db.query(Branch).filter(Branch.id == target_branch_id).first()
    if not target_branch:
        raise HTTPException(status_code=404, detail="Target branch not found")
        
    # Bulk update
    updated_count = db.query(Student).filter(
        Student.id.in_(student_ids)
    ).update({
        Student.branch_id: target_branch_id,
        Student.study_year: target_year,
        Student.section: target_section if target_section else Student.section
    }, synchronize_session=False)
    
    db.commit()
    
    return {
        "status": "success",
        "message": f"Successfully moved {updated_count} students to {target_branch.code} - {target_year}",
        "updated_count": updated_count
    }


@router.get("/branches/{branch_id}/subjects")
async def get_branch_subjects(
    branch_id: int,
    year: Optional[str] = None,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Get subjects for a specific branch (and optional year).
    """
    from app.models.schemas import Subject
    
    query = db.query(Subject).filter(Subject.branch_id == branch_id)
    if year:
        query = query.filter(Subject.study_year == year)
        
    subjects = query.all()
    
    return {
        "status": "success",
        "subjects": [
            {
                "id": s.id,
                "name": s.name,
                "code": s.code,
                "year": s.study_year,
                "section": s.section
            }
            for s in subjects
        ]
    }


@router.post("/subjects")
async def create_subject(
    branch_id: int = Body(...),
    name: str = Body(...),
    code: str = Body(...),
    study_year: str = Body(...),
    section: Optional[str] = Body(None),
    teacher_id: Optional[int] = Body(None),
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Create a new subject for a branch.
    Optionally assign a teacher.
    """
    from app.models.schemas import Subject, Branch, SubjectTeacher, Teacher
    
    # Verify branch
    branch = db.query(Branch).filter(Branch.id == branch_id).first()
    if not branch:
        raise HTTPException(status_code=404, detail="Branch not found")
        
    new_subject = Subject(
        name=name,
        code=code,
        study_year=study_year,
        section=section,  # Can be NULL
        branch_id=branch_id
    )
    
    db.add(new_subject)
    db.commit()
    db.refresh(new_subject)
    
    # Assign teacher if provided
    if teacher_id:
        # Verify teacher exists
        teacher = db.query(Teacher).filter(Teacher.id == teacher_id).first()
        if teacher:
            assignment = SubjectTeacher(
                subject_id=new_subject.id,
                teacher_id=teacher_id
            )
            db.add(assignment)
            db.commit()
    
    return {
        "status": "success",
        "message": f"Subject {name} created successfully",
        "subject": {
            "id": new_subject.id,
            "name": new_subject.name,
            "code": new_subject.code
        }
    }


@router.post("/subjects/copy")
async def copy_branch_subjects(
    source_branch_id: int = Body(...),
    target_branch_id: int = Body(...),
    source_year: str = Body(...),
    target_year: str = Body(...),
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Copy all subjects from one branch/year to another.
    Useful for copying Common 1st Year subjects to another branch, or copying curriculum.
    """
    from app.models.schemas import Subject, Branch
    
    # Validation
    source_subjects = db.query(Subject).filter(
        Subject.branch_id == source_branch_id, 
        Subject.study_year == source_year
    ).all()
    
    if not source_subjects:
        raise HTTPException(status_code=404, detail="No subjects found in source branch")
        
    copied_count = 0
    for sub in source_subjects:
        # Check duplicate
        existing = db.query(Subject).filter(
            Subject.branch_id == target_branch_id,
            Subject.code == sub.code,
            Subject.study_year == target_year
        ).first()
        
        if not existing:
            new_sub = Subject(
                name=sub.name,
                code=sub.code,
                study_year=target_year, # Assign to target year
                section=sub.section,    # Copy section logic if exists
                branch_id=target_branch_id
            )
            db.add(new_sub)
            copied_count += 1
            
    db.commit()
    
    return {
        "status": "success",
        "message": f"Copied {copied_count} subjects successfully",
        "count": copied_count
    }


@router.delete("/subjects/{subject_id}")
async def delete_subject(
    subject_id: int,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Delete a subject."""
    from app.models.schemas import Subject
    
    subject = db.query(Subject).filter(Subject.id == subject_id).first()
    if not subject:
        raise HTTPException(status_code=404, detail="Subject not found")
        
    db.delete(subject)
    db.commit()
    
    return {"status": "success", "message": "Subject deleted successfully"}


@router.get("/subjects/all")
async def get_all_subjects(
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Get all subjects across all branches."""
    from app.models.schemas import Subject, Branch
    
    subjects = db.query(Subject).join(Branch, Subject.branch_id == Branch.id).all()
    
    return {
        "status": "success",
        "subjects": [
            {
                "id": s.id,
                "name": s.name,
                "code": s.code,
                "branch_name": s.branch.name,
                "branch_code": s.branch.code,
                "year": s.study_year
            }
            for s in subjects
        ]
    }


@router.get("/sections/batch-admin")
async def get_section_batch_admins(
    branch_id: int,
    study_year: str,
    section: str,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Get ALL batch admins for a specific section (supports multiple admins)."""
    from app.models.schemas import Teacher, BatchAdminAssignment
    
    assignments = db.query(BatchAdminAssignment).filter(
        BatchAdminAssignment.branch_id == branch_id,
        BatchAdminAssignment.study_year == study_year,
        BatchAdminAssignment.section == section
    ).all()
    
    admins = []
    for a in assignments:
        t = a.teacher
        admins.append({
            "id": t.id,
            "name": t.name,
            "email": t.email,
            "phone": t.phone,
            "assigned_at": a.assigned_at.isoformat() if a.assigned_at else None
        })
    
    # Backward compat: also expose first admin as "admin" (may be None)
    return {
        "status": "success",
        "admins": admins,
        "admin": admins[0] if admins else None
    }


@router.post("/sections/assign-batch-admin")
async def assign_batch_admin_to_section(
    branch_id: int = Body(...),
    study_year: str = Body(...),
    section: str = Body(...),
    teacher_id: int = Body(...),
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Assign a teacher as Batch Admin for a section. Supports multiple admins per section."""
    from app.models.schemas import Teacher, BatchAdminAssignment
    
    # 1. Verify Teacher
    teacher = db.query(Teacher).filter(Teacher.id == teacher_id).first()
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher not found")

    # 2. Upsert into BatchAdminAssignment join table (no eviction of existing admins)
    existing_assignment = db.query(BatchAdminAssignment).filter(
        BatchAdminAssignment.teacher_id == teacher_id,
        BatchAdminAssignment.branch_id == branch_id,
        BatchAdminAssignment.study_year == study_year,
        BatchAdminAssignment.section == section
    ).first()

    if not existing_assignment:
        new_assignment = BatchAdminAssignment(
            teacher_id=teacher_id,
            branch_id=branch_id,
            study_year=study_year,
            section=section
        )
        db.add(new_assignment)

    # 3. Update teacher's inline fields for backward compat (reflects this assignment)
    teacher.is_batch_admin = True
    teacher.batch_admin_branch_id = branch_id
    teacher.batch_admin_year = study_year
    teacher.batch_admin_section = section
    
    db.commit()
    
    return {
        "status": "success",
        "message": f"Assigned {teacher.name} as Batch Admin for {study_year} Section {section}"
    }


@router.delete("/sections/remove-batch-admin")
async def remove_batch_admin_from_section(
    branch_id: int,
    study_year: str,
    section: str,
    teacher_id: int,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Remove a specific batch admin from a section. Other admins in the section are unaffected."""
    from app.models.schemas import Teacher, BatchAdminAssignment

    assignment = db.query(BatchAdminAssignment).filter(
        BatchAdminAssignment.teacher_id == teacher_id,
        BatchAdminAssignment.branch_id == branch_id,
        BatchAdminAssignment.study_year == study_year,
        BatchAdminAssignment.section == section
    ).first()

    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment not found")

    db.delete(assignment)

    # Clear teacher's inline fields only if they have no remaining assignments
    teacher = db.query(Teacher).filter(Teacher.id == teacher_id).first()
    if teacher:
        remaining = db.query(BatchAdminAssignment).filter(
            BatchAdminAssignment.teacher_id == teacher_id
        ).count()
        # count is still 1 in this session until flush; check after delete
        db.flush()
        remaining_after = db.query(BatchAdminAssignment).filter(
            BatchAdminAssignment.teacher_id == teacher_id
        ).count()
        if remaining_after == 0:
            teacher.is_batch_admin = False
            teacher.batch_admin_branch_id = None
            teacher.batch_admin_year = None
            teacher.batch_admin_section = None
        else:
            # Update inline fields to reflect their first remaining assignment
            first = db.query(BatchAdminAssignment).filter(
                BatchAdminAssignment.teacher_id == teacher_id
            ).first()
            if first:
                teacher.batch_admin_branch_id = first.branch_id
                teacher.batch_admin_year = first.study_year
                teacher.batch_admin_section = first.section

    db.commit()

    return {
        "status": "success",
        "message": f"Removed batch admin assignment for teacher {teacher_id} from {study_year} Section {section}"
    }


@router.get("/sections/students-count")
async def get_section_student_counts(
    branch_id: int,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Get student counts per year/section for a branch.
    """
    from app.models.schemas import Student
    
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
@router.get("/sections")
async def get_sections(
    branch_id: int,
    study_year: str,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Get all created sections for a specific branch and year."""
    from app.models.schemas import Section
    
    sections = db.query(Section).filter(
        Section.branch_id == branch_id,
        Section.study_year == study_year
    ).order_by(Section.name).all()
    
    return {
        "status": "success",
        "sections": [s.name for s in sections]
    }


# --- TIMETABLE MANAGEMENT ---

@router.post("/timetable/initialize")
async def initialize_timetable(
    branch_id: int = Body(...),
    study_year: str = Body(...),
    section: str = Body(...),
    start_time: str = Body(..., regex=r"^\d{2}:\d{2}$"), # HH:MM
    period_duration: int = Body(...), # in minutes
    break_duration: int = Body(15), # in minutes
    lunch_duration: int = Body(45), # in minutes
    periods_before_break: int = Body(3),
    periods_before_lunch: int = Body(3), # After break, how many periods before lunch
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Initialize/Reset timetable slots for a specific section.
    Deletes existing slots and entries!
    """
    from app.models.schemas import PeriodSlot, TimetableEntry, CollegeSettings
    from datetime import datetime, timedelta
    
    # Check for existing logic (Clear old data)
    # Delete entries first due to FK
    db.query(TimetableEntry).filter(
        TimetableEntry.study_year == study_year,
        TimetableEntry.section == section
    ).delete()
    
    db.query(PeriodSlot).filter(
        PeriodSlot.study_year == study_year,
        PeriodSlot.section == section
    ).delete()
    
    # Logic to generate slots
    current_time = datetime.strptime(start_time, "%H:%M")
    
    slots = []
    slot_num = 1
    period_num = 1  # Track actual period number (excluding lunch)
    
    # 1. Periods BEFORE Lunch (use periods_before_lunch directly)
    for _ in range(periods_before_lunch):
        end_time = current_time + timedelta(minutes=period_duration)
        slots.append({
            "type": "period",
            "name": f"Period {period_num}",
            "start": current_time.strftime("%H:%M"),
            "end": end_time.strftime("%H:%M"),
            "duration": period_duration,
            "number": slot_num
        })
        current_time = end_time
        slot_num += 1
        period_num += 1

    # 2. Lunch (gets a proper slot number in sequence)
    if lunch_duration > 0:
        end_time = current_time + timedelta(minutes=lunch_duration)
        slots.append({
            "type": "lunch",
            "name": "Lunch",
            "start": current_time.strftime("%H:%M"),
            "end": end_time.strftime("%H:%M"),
            "duration": lunch_duration,
            "number": slot_num
        })
        current_time = end_time
        slot_num += 1
        
    # 3. Periods AFTER Lunch (same count as before for balanced day)
    for _ in range(periods_before_lunch): 
        end_time = current_time + timedelta(minutes=period_duration)
        slots.append({
            "type": "period",
            "name": f"Period {period_num}",
            "start": current_time.strftime("%H:%M"),
            "end": end_time.strftime("%H:%M"),
            "duration": period_duration,
            "number": slot_num
        })
        current_time = end_time
        slot_num += 1
        period_num += 1
        
    # Save to DB (Create copies for Days 0-6: Mon-Sun)
    for day in range(7):
        for s in slots:
            new_slot = PeriodSlot(
                study_year=study_year,
                section=section,
                day_of_week=day, # Explicit Day!
                slot_number=s['number'],
                slot_type=s['type'],
                slot_name=s['name'],
                start_time=s['start'],
                end_time=s['end'],
                duration_mins=s['duration']
            )
            db.add(new_slot)
        
    # Bump timetable version for auto-refresh
    settings = db.query(CollegeSettings).filter(
        CollegeSettings.study_year == study_year,
        CollegeSettings.section == section
    ).first()
    if settings:
        settings.timetable_version = (settings.timetable_version or 0) + 1
    db.commit()
    return {"status": "success", "message": f"Generated {len(slots)} slots"}


@router.post("/timetable/publish")
async def publish_timetable(
    study_year: str = Body(...),
    section: str = Body(...),
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Publish timetable for a section - makes it visible to students/teachers."""
    from app.models.schemas import CollegeSettings
    
    settings = db.query(CollegeSettings).filter(
        CollegeSettings.study_year == study_year,
        CollegeSettings.section == section
    ).first()
    
    if not settings:
        # Create settings record if doesn't exist
        settings = CollegeSettings(
            study_year=study_year,
            section=section,
            college_start_time="09:00",
            college_end_time="17:00",
            timetable_published=True
        )
        db.add(settings)
    else:
        settings.timetable_published = True
    settings.timetable_version = (settings.timetable_version or 0) + 1
    db.commit()
    
    # Create notification for students
    from app.models.schemas import Notification
    notification = Notification(
        title="Timetable Published",
        message=f"The timetable for {study_year} - Section {section} has been published. Check your schedule!",
        sender_type="admin",
        target_type="section",
        target_year=study_year,
        target_section=section
    )
    db.add(notification)
    db.commit()
    
    return {"status": "success", "message": "Timetable published"}


@router.post("/timetable/unpublish")
async def unpublish_timetable(
    study_year: str = Body(...),
    section: str = Body(...),
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Unpublish timetable - hides it from students/teachers for editing."""
    from app.models.schemas import CollegeSettings
    
    settings = db.query(CollegeSettings).filter(
        CollegeSettings.study_year == study_year,
        CollegeSettings.section == section
    ).first()
    
    if settings:
        settings.timetable_published = False
        settings.timetable_version = (settings.timetable_version or 0) + 1
        db.commit()
    
    return {"status": "success", "message": "Timetable unpublished"}


@router.get("/timetable/publish-status")
async def get_timetable_publish_status(
    study_year: str,
    section: str,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Check if a section's timetable is published."""
    from app.models.schemas import CollegeSettings
    
    settings = db.query(CollegeSettings).filter(
        CollegeSettings.study_year == study_year,
        CollegeSettings.section == section
    ).first()
    
    is_published = settings.timetable_published if settings else False
    
    import json
    batches = ["A1", "A2", "B1", "B2"] # Default fallback
    if settings and settings.batches:
        try:
            batches = json.loads(settings.batches)
        except:
            pass

    return {"status": "success", "is_published": is_published, "batches": batches}


@router.post("/timetable/batches")
async def update_section_batches(
    study_year: str = Body(...),
    section: str = Body(...),
    batches: list[str] = Body(...),
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Update valid batches for a section."""
    from app.models.schemas import CollegeSettings
    import json
    
    settings = db.query(CollegeSettings).filter(
        CollegeSettings.study_year == study_year,
        CollegeSettings.section == section
    ).first()
    
    if not settings:
        settings = CollegeSettings(
            study_year=study_year,
            section=section,
            college_start_time="09:00",
            college_end_time="17:00",
            timetable_published=False
        )
        db.add(settings)
    
    settings.batches = json.dumps(batches)
    db.commit()
    
    return {"status": "success", "message": "Batches updated", "batches": batches}


@router.get("/timetable/slots")
async def get_timetable_slots(
    branch_id: int,
    study_year: str,
    section: str,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    from app.models.schemas import PeriodSlot
    
    slots = db.query(PeriodSlot).filter(
        PeriodSlot.study_year == study_year,
        PeriodSlot.section == section
    ).order_by(PeriodSlot.slot_number).all()
    
    return {
        "status": "success", 
        "slots": [
            {
                "id": s.id,
                "name": s.slot_name,
                "type": s.slot_type,
                "start": s.start_time,
                "end": s.end_time,
                "day": s.day_of_week
            }
            for s in slots
        ]
    }

@router.post("/timetable/entry")
async def save_timetable_entry(
    branch_id: int = Body(...),
    study_year: str = Body(...),
    section: str = Body(...),
    day_of_week: int = Body(...), # 0-6
    slot_id: int = Body(...),
    subject_id: Optional[int] = Body(None),
    teacher_id: Optional[int] = Body(None),
    room: Optional[str] = Body(None),
    batch: Optional[str] = Body(None),  # Sub-group: None=all students, "A1", "A2", etc.
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    from app.models.schemas import TimetableEntry
    
    # Check existing (now includes batch in the query)
    entry = db.query(TimetableEntry).filter(
        TimetableEntry.study_year == study_year,
        TimetableEntry.section == section,
        TimetableEntry.day_of_week == day_of_week,
        TimetableEntry.period_slot_id == slot_id,
        TimetableEntry.batch == batch  # Filter by batch too
    ).first()
    
    if entry:
        entry.subject_id = subject_id
        entry.teacher_id = teacher_id
        entry.room = room
    else:
        new_entry = TimetableEntry(
            study_year=study_year,
            section=section,
            day_of_week=day_of_week,
            period_slot_id=slot_id,
            subject_id=subject_id,
            teacher_id=teacher_id,
            room=room,
            batch=batch
        )
        db.add(new_entry)
        
    # Bump timetable version for auto-refresh
    from app.models.schemas import CollegeSettings
    tt_settings = db.query(CollegeSettings).filter(
        CollegeSettings.study_year == study_year,
        CollegeSettings.section == section
    ).first()
    if tt_settings:
        tt_settings.timetable_version = (tt_settings.timetable_version or 0) + 1
    db.commit()
    
    # Create notification for timetable entry change
    from app.models.schemas import Notification
    notification = Notification(
        title="Class Schedule Updated",
        message=f"A class has been assigned/updated for {study_year} - Section {section}. Please check your timetable.",
        sender_type="admin",
        target_type="section",
        target_year=study_year,
        target_section=section
    )
    db.add(notification)
    db.commit()
    
    return {"status": "success", "message": "Entry saved"}

@router.get("/timetable/entries")
async def get_timetable_entries(
    branch_id: int,
    study_year: str,
    section: str,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    from app.models.schemas import TimetableEntry
    
    entries = db.query(TimetableEntry).filter(
        TimetableEntry.study_year == study_year,
        TimetableEntry.section == section
    ).all()
    
    result = []
    for e in entries:
        result.append({
            "day": e.day_of_week,
            "slot_id": e.period_slot_id,
            "subject_id": e.subject_id,
            "subject_name": e.subject.name if e.subject else None,
            "teacher_id": e.teacher_id,
            "teacher_name": e.teacher.name if e.teacher else None,
            "room": e.room,
            "batch": e.batch
        })
    
    return {"status": "success", "entries": result}
        
@router.post("/timetable/slot/insert")
async def insert_timetable_slot(
    prev_slot_id: int = Body(...),
    name: str = Body(...),
    duration: int = Body(...),
    type: str = Body(...), # period, break, lunch
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Insert a new slot AFTER the given slot ID, shifting subsequent slots."""
    from app.models.schemas import PeriodSlot
    
    # 1. Get previous slot to establish context (Year, Section, Day, Number)
    prev_slot = db.query(PeriodSlot).filter(PeriodSlot.id == prev_slot_id).first()
    if not prev_slot:
        raise HTTPException(status_code=404, detail="Previous slot not found")
    
    # 2. Shift all subsequent slots on the SAME DAY down by 1
    # Note: If day_of_week is None (legacy), it affects all days. Since we migrated, it should be specific day.
    # But just in case, we filter by whatever day the prev_slot has.
    
    subsequent_slots = db.query(PeriodSlot).filter(
        PeriodSlot.study_year == prev_slot.study_year,
        PeriodSlot.section == prev_slot.section,
        PeriodSlot.day_of_week == prev_slot.day_of_week,
        PeriodSlot.slot_number > prev_slot.slot_number
    ).order_by(PeriodSlot.slot_number.desc()).all()
    
    for slot in subsequent_slots:
        slot.slot_number += 1
        
    # 3. Create New Slot
    new_slot_num = prev_slot.slot_number + 1
    
    # Calculate initial start time (will be refined by recalculate)
    # Just take prev end time
    new_start = prev_slot.end_time
    
    # Calculate rough end time
    from datetime import datetime, timedelta
    try:
        s_dt = datetime.strptime(new_start, "%H:%M")
        e_dt = s_dt + timedelta(minutes=duration)
        new_end = e_dt.strftime("%H:%M")
    except:
        new_end = new_start # Fallback
        
    new_slot = PeriodSlot(
        study_year=prev_slot.study_year,
        section=prev_slot.section,
        day_of_week=prev_slot.day_of_week,
        slot_number=new_slot_num,
        slot_type=type,
        slot_name=name,
        start_time=new_start,
        end_time=new_end,
        duration_mins=duration
    )
    db.add(new_slot)
    db.commit() # Commit to get ID and Save Shift
    
    # 4. Recalculate Timings for the whole day to ensure chain is valid
    # Re-fetch all slots for this day sorted
    day_slots = db.query(PeriodSlot).filter(
        PeriodSlot.study_year == prev_slot.study_year,
        PeriodSlot.section == prev_slot.section,
        PeriodSlot.day_of_week == prev_slot.day_of_week
    ).order_by(PeriodSlot.slot_number).all()
    
    # Assume Start Time of Slot 1 is fixed (College Start Time ideally, but we can chain from Slot 1 start)
    if day_slots:
        current_time_str = day_slots[0].start_time # Keep first slot anchor
        current_dt = datetime.strptime(current_time_str, "%H:%M")
        
        for i, s in enumerate(day_slots):
            if i == 0:
                # First slot, just update end time based on duration
                e_dt = current_dt + timedelta(minutes=s.duration_mins)
                s.end_time = e_dt.strftime("%H:%M")
                current_dt = e_dt
            else:
                # Subsequent slots start where previous ended
                s.start_time = current_dt.strftime("%H:%M")
                e_dt = current_dt + timedelta(minutes=s.duration_mins)
                s.end_time = e_dt.strftime("%H:%M")
                current_dt = e_dt
                
                
        # Bump timetable version for auto-refresh
        from app.models.schemas import CollegeSettings
        tt_settings = db.query(CollegeSettings).filter(
            CollegeSettings.study_year == prev_slot.study_year,
            CollegeSettings.section == prev_slot.section
        ).first()
        if tt_settings:
            tt_settings.timetable_version = (tt_settings.timetable_version or 0) + 1
        db.commit()

    # Recalculate timings for this day
    await recalculate_timings(prev_slot.study_year, prev_slot.section, db, anchor_slot_id=new_slot.id, day=prev_slot.day_of_week)

    return {"status": "success", "message": "Slot inserted and timings adjusted"}

@router.put("/timetable/slot/{slot_id}")
async def update_timetable_slot(
    slot_id: int,
    name: Optional[str] = Body(None),
    type: Optional[str] = Body(None),
    duration: Optional[int] = Body(None),
    start_time: Optional[str] = Body(None),
    end_time: Optional[str] = Body(None),
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Update a slot's properties and recalculate subsequent timings."""
    from app.models.schemas import PeriodSlot
    from datetime import datetime, timedelta
    
    slot = db.query(PeriodSlot).filter(PeriodSlot.id == slot_id).first()
    if not slot:
        raise HTTPException(status_code=404, detail="Slot not found")
        
    if name:
        slot.slot_name = name
    if type:
        slot.slot_type = type
        
    # If start/end times provided, calculate duration and update
    if start_time and end_time:
        slot.start_time = start_time
        slot.end_time = end_time
        
        # Calculate duration
        try:
            st = datetime.strptime(start_time, "%H:%M")
            et = datetime.strptime(end_time, "%H:%M")
            diff = (et - st).total_seconds() / 60
            slot.duration_mins = int(diff)
        except:
            pass # Keep existing duration if error
            
    elif duration:
        slot.duration_mins = duration
        
    # Bump timetable version for auto-refresh
    from app.models.schemas import CollegeSettings
    tt_settings = db.query(CollegeSettings).filter(
        CollegeSettings.study_year == slot.study_year,
        CollegeSettings.section == slot.section
    ).first()
    if tt_settings:
        tt_settings.timetable_version = (tt_settings.timetable_version or 0) + 1
    db.commit()
    

    # Recalculate timings for the whole section (specific day)
    await recalculate_timings(slot.study_year, slot.section, db, anchor_slot_id=slot.id, day=slot.day_of_week)
    
    # Create notification for affected students/teachers
    from app.models.schemas import Notification
    notification = Notification(
        title="Timetable Updated",
        message=f"The timetable for {slot.study_year} - Section {slot.section} has been modified. Please check your schedule.",
        sender_type="admin",
        target_type="section",
        target_year=slot.study_year,
        target_section=slot.section
    )
    db.add(notification)
    db.commit()
    
    return {"status": "success", "message": "Slot updated"}


@router.delete("/timetable/slot/{slot_id}")
async def delete_timetable_slot(
    slot_id: int,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Delete a timetable slot and re-index remaining slots."""
    from app.models.schemas import PeriodSlot, TimetableEntry
    
    slot = db.query(PeriodSlot).filter(PeriodSlot.id == slot_id).first()
    if not slot:
        raise HTTPException(status_code=404, detail="Slot not found")
    
    # Store info before delete
    study_year = slot.study_year
    section = slot.section
    day = slot.day_of_week
    
    # Delete any timetable entries referencing this slot
    db.query(TimetableEntry).filter(TimetableEntry.period_slot_id == slot_id).delete()
    
    # Delete the slot
    db.delete(slot)
    # Bump timetable version for auto-refresh
    from app.models.schemas import CollegeSettings
    tt_settings = db.query(CollegeSettings).filter(
        CollegeSettings.study_year == study_year,
        CollegeSettings.section == section
    ).first()
    if tt_settings:
        tt_settings.timetable_version = (tt_settings.timetable_version or 0) + 1
    db.commit()
    
    # Recalculate timings for remaining slots
    await recalculate_timings(study_year, section, db, day=day)
    
    return {"status": "success", "message": "Slot deleted"}


@router.post("/timetable/slot/merge")
async def merge_timetable_slots(
    slot_id_1: int = Body(..., description="First slot to merge"),
    slot_id_2: int = Body(..., description="Second slot to merge (will be deleted)"),
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Merge two adjacent slots into one. The second slot is deleted."""
    from app.models.schemas import PeriodSlot, TimetableEntry
    
    slot1 = db.query(PeriodSlot).filter(PeriodSlot.id == slot_id_1).first()
    slot2 = db.query(PeriodSlot).filter(PeriodSlot.id == slot_id_2).first()
    
    if not slot1 or not slot2:
        raise HTTPException(status_code=404, detail="One or both slots not found")
    
    # Verify they're in the same section
    if slot1.study_year != slot2.study_year or slot1.section != slot2.section:
        raise HTTPException(status_code=400, detail="Slots must be in the same section")
    
    # Verify they're adjacent
    if abs(slot1.slot_number - slot2.slot_number) != 1:
        raise HTTPException(status_code=400, detail="Slots must be adjacent")
    
    # Determine which is first
    if slot1.slot_number > slot2.slot_number:
        slot1, slot2 = slot2, slot1  # Swap so slot1 is first
    
    # Merge: extend slot1's duration and end time
    slot1.duration_mins = slot1.duration_mins + slot2.duration_mins
    slot1.end_time = slot2.end_time
    slot1.slot_name = f"Period {slot1.slot_number}"  # Reset name
    
    # Move any entries from slot2 to slot1 (or delete them)
    db.query(TimetableEntry).filter(TimetableEntry.period_slot_id == slot2.id).update(
        {TimetableEntry.period_slot_id: slot1.id}
    )
    
    # Delete slot2
    db.delete(slot2)
    # Bump timetable version for auto-refresh
    from app.models.schemas import CollegeSettings
    tt_settings = db.query(CollegeSettings).filter(
        CollegeSettings.study_year == slot1.study_year,
        CollegeSettings.section == slot1.section
    ).first()
    if tt_settings:
        tt_settings.timetable_version = (tt_settings.timetable_version or 0) + 1
    db.commit()
    
    # Recalculate
    await recalculate_timings(slot1.study_year, slot1.section, db, anchor_slot_id=slot1.id, day=slot1.day_of_week)
    
    return {"status": "success", "message": "Slots merged"}


@router.post("/timetable/slot/split")
async def split_timetable_slot(
    slot_id: int = Body(...),
    split_duration: int = Body(..., embed=True), # Duration of the first part
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Split a slot into two. First part has `split_duration`."""
    from app.models.schemas import PeriodSlot
    
    slot = db.query(PeriodSlot).filter(PeriodSlot.id == slot_id).first()
    if not slot:
        raise HTTPException(status_code=404, detail="Slot not found")
        
    if split_duration >= slot.duration_mins:
        raise HTTPException(status_code=400, detail="Split duration must be less than total duration")
        
    remaining_duration = slot.duration_mins - split_duration
    
    # Update current slot (Part 1)
    original_duration = slot.duration_mins
    slot.duration_mins = split_duration
    slot.slot_name = f"{slot.slot_name} (A)"
    
    # Create new slot (Part 2)
    # We need to insert it. For now, we'll just add it with a higher slot_number temporarily
    # Recalculate function will fix the order? 
    # Actually, recalculate relies on slot_number order? 
    # If we split standard logic: Slot N becomes N and N+1. All M > N become M+1.
    
    # Shift subsequent slots
    subsequent_slots = db.query(PeriodSlot).filter(
        PeriodSlot.study_year == slot.study_year,
        PeriodSlot.section == slot.section,
        PeriodSlot.slot_number > slot.slot_number
    ).all()
    
    for s in subsequent_slots:
        s.slot_number += 1
        
    new_slot = PeriodSlot(
        study_year=slot.study_year,
        section=slot.section,
        slot_number=slot.slot_number + 1,
        slot_type=slot.slot_type,
        slot_name=f"{slot.slot_name.replace(' (A)', '')} (B)",
        start_time="00:00", # Will be fixed by recalculate
        end_time="00:00",
        duration_mins=remaining_duration
    )
    db.add(new_slot)
    # Bump timetable version for auto-refresh
    from app.models.schemas import CollegeSettings
    tt_settings = db.query(CollegeSettings).filter(
        CollegeSettings.study_year == slot.study_year,
        CollegeSettings.section == slot.section
    ).first()
    if tt_settings:
        tt_settings.timetable_version = (tt_settings.timetable_version or 0) + 1
    db.commit()
    
    await recalculate_timings(slot.study_year, slot.section, db, day=slot.day_of_week)
    
    return {"status": "success", "message": "Slot split successfully"}

@router.post("/timetable/slot/add")
async def add_timetable_slot(
    branch_id: int = Body(...),
    study_year: str = Body(...),
    section: str = Body(...),
    duration: int = Body(60),
    type: str = Body("period"),
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Append a new slot to the end of the current timetable."""
    from app.models.schemas import PeriodSlot
    
    # Get the last slot to determine start time and number
    last_slot = db.query(PeriodSlot).filter(
        PeriodSlot.study_year == study_year,
        PeriodSlot.section == section
    ).order_by(PeriodSlot.slot_number.desc()).first()
    
    new_number = 1
    start_time = "09:00" # Default if empty
    
    if last_slot:
        new_number = last_slot.slot_number + 1
        start_time = last_slot.end_time
        
    # Calculate end time
    from datetime import datetime, timedelta
    st_dt = datetime.strptime(start_time, "%H:%M")
    et_dt = st_dt + timedelta(minutes=duration)
    end_time = et_dt.strftime("%H:%M")
    
    new_slot = PeriodSlot(
        study_year=study_year,
        section=section,
        slot_number=new_number,
        slot_type=type,
        slot_name=f"Period {new_number}" if type == "period" else type.capitalize(),
        start_time=start_time,
        end_time=end_time,
        duration_mins=duration
    )
    db.add(new_slot)
    # Bump timetable version for auto-refresh
    from app.models.schemas import CollegeSettings
    tt_settings = db.query(CollegeSettings).filter(
        CollegeSettings.study_year == study_year,
        CollegeSettings.section == section
    ).first()
    if tt_settings:
        tt_settings.timetable_version = (tt_settings.timetable_version or 0) + 1
    db.commit()
    
    return {"status": "success", "message": "Slot added"}
    
@router.delete("/timetable/slot/{slot_id}")
async def delete_timetable_slot(
    slot_id: int,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Delete a timetable slot and its entries."""
    from app.models.schemas import PeriodSlot, TimetableEntry
    
    slot = db.query(PeriodSlot).filter(PeriodSlot.id == slot_id).first()
    if not slot:
        raise HTTPException(status_code=404, detail="Slot not found")
        
    year = slot.study_year
    section = slot.section
    day = slot.day_of_week
    
    # Delete entries linked to this slot
    db.query(TimetableEntry).filter(TimetableEntry.period_slot_id == slot_id).delete()
    
    # Delete the slot
    db.delete(slot)
    # Bump timetable version for auto-refresh
    from app.models.schemas import CollegeSettings
    tt_settings = db.query(CollegeSettings).filter(
        CollegeSettings.study_year == year,
        CollegeSettings.section == section
    ).first()
    if tt_settings:
        tt_settings.timetable_version = (tt_settings.timetable_version or 0) + 1
    db.commit()
    
    # Recalculate timings for remaining slots in this sequence
    await recalculate_timings(year, section, db, day=day)
    
    return {"status": "success", "message": "Slot deleted"}


@router.get("/timetable/status")
async def get_timetable_status(
    branch_id: int,
    study_year: str,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Get status of timetable implementation for all sections in a branch/year.
    Returns: List of sections with slot counts and assigned entry counts.
    """
    from app.models.schemas import Section, PeriodSlot, TimetableEntry
    from sqlalchemy import func
    
    # multi-level query: Get all sections for this branch/year
    sections = db.query(Section).filter(
        Section.branch_id == branch_id,
        Section.study_year == study_year
    ).all()
    
    status_list = []
    
    for sec in sections:
        # Count slots
        slots_count = db.query(func.count(PeriodSlot.id)).filter(
            PeriodSlot.study_year == study_year,
            PeriodSlot.section == sec.name
        ).scalar() or 0
        
        # Count entries (assigned classes)
        entries_count = db.query(func.count(TimetableEntry.id)).filter(
            TimetableEntry.study_year == study_year,
            TimetableEntry.section == sec.name
        ).scalar() or 0
        
        status_list.append({
            "section": sec.name,
            "slots_count": slots_count,
            "entries_count": entries_count,
            "is_implemented": slots_count > 0,
            "is_fully_configured": entries_count > 0 # Heuristic
        })
        
    return {
        "status": "success",
        "data": status_list
    }

    db.commit()


async def recalculate_timings(year: str, section: str, db: Session, anchor_slot_id: int = None, day: int = None):
    """
    Internal helper to fix start/end times based on duration sequence.
    Handles per-day isolation to prevent cross-day corruption.
    
    Partial Ripple Logic:
    - If anchor_slot_id is provided, slots BEFORE the anchor are LEFT UNTOUCHED.
    - The anchor slot uses its current start_time (user-set).
    - Slots AFTER the anchor chain from the anchor's end_time.
    """
    from app.models.schemas import PeriodSlot
    from datetime import datetime, timedelta
    
    # Identify days to process
    days_to_process = []
    if day is not None:
        days_to_process = [day]
    else:
        # Get all distinct days present for this section
        distinct_days = db.query(PeriodSlot.day_of_week).filter(
            PeriodSlot.study_year == year,
            PeriodSlot.section == section
        ).distinct().all()
        days_to_process = [d[0] for d in distinct_days if d[0] is not None]

    for current_day in days_to_process:
        slots = db.query(PeriodSlot).filter(
            PeriodSlot.study_year == year,
            PeriodSlot.section == section,
            PeriodSlot.day_of_week == current_day
        ).order_by(PeriodSlot.slot_number).all()
        
        if not slots:
            continue
        
        # Find the anchor index if provided
        anchor_index = None
        if anchor_slot_id is not None:
            for i, slot in enumerate(slots):
                if slot.id == anchor_slot_id:
                    anchor_index = i
                    break
        
        # Re-index slot numbers explicitly (just in case gaps exist)
        for i, slot in enumerate(slots):
            slot.slot_number = i + 1
        
        # If no anchor (or anchor not in this day's list), do full ripple from slot 0
        if anchor_index is None:
            anchor_index = 0
        
        # Determine start time for ripple
        try:
            current_time = datetime.strptime(slots[anchor_index].start_time, "%H:%M")
        except:
            current_time = datetime.strptime("09:00", "%H:%M") # Fallback
            
        # If anchor is index 0 and it has no start time set, default to 09:00
        # If we are rippling from a later slot, current_time is that slot's start time (set by user or existing)
        
        # Only update slots from anchor_index onwards
        for i in range(anchor_index, len(slots)):
            slot = slots[i]
            
            # For the anchor slot itself, we respect its start_time (already in current_time)
            # But we must update its end_time based on duration
            
            start_str = current_time.strftime("%H:%M")
            end_time_dt = current_time + timedelta(minutes=slot.duration_mins)
            end_str = end_time_dt.strftime("%H:%M")
            
            slot.start_time = start_str
            slot.end_time = end_str
            
            # Setup for next slot
            current_time = end_time_dt
            
        db.commit()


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
    """
    from app.models.schemas import Student, Attendance, Class, Subject
    from collections import defaultdict
    
    try:
        # Build base query for students
        students_query = db.query(Student)
        
        if branch_id:
            students_query = students_query.filter(Student.branch_id == branch_id)
        if study_year:
            students_query = students_query.filter(Student.study_year == study_year)
        if section:
            students_query = students_query.filter(Student.section == section)
        
        students = students_query.all()
        
        debarred_list = []
        
        for student in students:
            # Count total classes in date range for THIS student's section/year
            total_classes = db.query(func.count(Class.id)).filter(
                Class.date >= start_date,
                Class.date <= end_date,
                Class.study_year == student.study_year,
                Class.section == student.section
            ).scalar() or 0
            
            if total_classes == 0:
                continue
            
            # Count student's attended classes
            attended_classes = db.query(func.count(Attendance.id)).join(
                Class, Attendance.class_id == Class.id
            ).filter(
                Attendance.student_id == student.id,
                Class.date >= start_date,
                Class.date <= end_date
            ).scalar() or 0
            
            # Calculate overall attendance
            overall_attendance = (attended_classes / total_classes * 100) if total_classes > 0 else 0
            
            # Only include if below threshold
            if overall_attendance < threshold:
                # Get subject-wise breakdown
                subject_wise = []
                
                # Get all subjects for this student's branch and year
                subjects = db.query(Subject).filter(
                    Subject.branch_id == student.branch_id,
                    Subject.study_year == student.study_year
                ).all()
                
                for subject in subjects:
                    # Count classes for this subject
                    subject_classes = db.query(func.count(Class.id)).filter(
                        Class.subject_id == subject.id,
                        Class.date >= start_date,
                        Class.date <= end_date
                    ).scalar() or 0
                    
                    if subject_classes > 0:
                        # Count attended classes for this subject
                        subject_attended = db.query(func.count(Attendance.id)).join(
                            Class, Attendance.class_id == Class.id
                        ).filter(
                            Attendance.student_id == student.id,
                            Class.subject_id == subject.id,
                            Class.date >= start_date,
                            Class.date <= end_date
                        ).scalar() or 0
                        
                        subject_attendance = (subject_attended / subject_classes * 100) if subject_classes > 0 else 0
                        
                        subject_wise.append({
                            "subject": subject.name,
                            "subject_code": subject.code,
                            "attendance": round(subject_attendance, 2),
                            "attended": subject_attended,
                            "total": subject_classes
                        })
                
                debarred_list.append({
                    "id": student.id,
                    "name": student.name,
                    "college_id": student.college_id,
                    "branch": student.branch.name if student.branch else "N/A",
                    "branch_code": student.branch.code if student.branch else "N/A",
                    "study_year": student.study_year,
                    "section": student.section,
                    "overall_attendance": round(overall_attendance, 2),
                    "attended_classes": attended_classes,
                    "total_classes": total_classes,
                    "subject_wise": subject_wise
                })
        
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
    """Export debarred students report as Excel file."""
    from fastapi.responses import FileResponse
    from openpyxl import Workbook
    from openpyxl.styles import Font, Alignment, PatternFill
    from pathlib import Path
    
    # Get report data
    report_response = await get_debarred_report(
        start_date, end_date, branch_id, study_year, section, threshold, db
    )
    
    students = report_response["students"]
    
    if not students:
        raise HTTPException(status_code=404, detail="No debarred students found")
    
    wb = Workbook()
    
    # Sheet 1: Student Summary
    ws1 = wb.active
    ws1.title = "Student Summary"
    
    headers = ["College ID", "Name", "Branch", "Year", "Section", "Overall %", "Attended", "Total Classes"]
    ws1.append(headers)
   
    for cell in ws1[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill(start_color="FF0000", end_color="FF0000", fill_type="solid")
        cell.alignment = Alignment(horizontal="center")
    
    for student in students:
        ws1.append([
            student["college_id"],
            student["name"],
            student["branch_code"],
            student["study_year"],
            student["section"],
            student["overall_attendance"],
            student["attended_classes"],
            student["total_classes"]
        ])
    
    # Sheet 2: Subject-wise
    ws2 = wb.create_sheet("Subject-wise Details")
    headers2 = ["College ID", "Name", "Subject", "Subject Code", "Attendance %", "Attended", "Total"]
    ws2.append(headers2)
    
    for cell in ws2[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill(start_color="0066CC", end_color="0066CC", fill_type="solid")
        cell.alignment = Alignment(horizontal="center")
    
    for student in students:
        for subject in student["subject_wise"]:
            ws2.append([
                student["college_id"],
                student["name"],
                subject["subject"],
                subject["subject_code"],
                subject["attendance"],
                subject["attended"],
                subject["total"]
            ])
    
    # Auto-adjust columns
    for ws in [ws1, ws2]:
        for column in ws.columns:
            max_length = 0
            column_letter = column[0].column_letter
            for cell in column:
                try:
                    if len(str(cell.value)) > max_length:
                        max_length = len(cell.value)
                except:
                    pass
            adjusted_width = min(max_length + 2, 50)
            ws.column_dimensions[column_letter].width = adjusted_width
    
    filename = f"debarred_report_{start_date}_to_{end_date}.xlsx"
    filepath = Path("uploads") / "reports" / filename
    filepath.parent.mkdir(parents=True, exist_ok=True)
    
    wb.save(filepath)
    
    return FileResponse(
        path=str(filepath),
        filename=filename,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )


# ============================================================================
# FACULTY RATINGS ANALYTICS
# ============================================================================

@router.get("/faculty-ratings")
async def get_faculty_ratings(
    teacher_id: Optional[int] = None,
    subject_id: Optional[int] = None,
    branch_id: Optional[int] = None,
    study_year: Optional[str] = None,
    section: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Get faculty ratings with optional filters."""
    from app.models.schemas import FacultyRating, Teacher, Subject, Class

    # Auto-cleanup: remove ratings older than 4 months
    cutoff = datetime.utcnow() - timedelta(days=120)
    purged = db.query(FacultyRating).filter(FacultyRating.created_at < cutoff).delete(synchronize_session=False)
    if purged:
        db.commit()
    
    query = db.query(FacultyRating).join(Class, FacultyRating.class_id == Class.id)
    
    if teacher_id:
        query = query.filter(FacultyRating.teacher_id == teacher_id)
    if subject_id:
        query = query.filter(Class.subject_id == subject_id)
    if branch_id:
        query = query.filter(Class.branch_id == branch_id)
    if study_year:
        query = query.filter(Class.study_year == study_year)
    if section:
        query = query.filter(Class.section == section)
    if start_date:
        query = query.filter(Class.date >= start_date)
    if end_date:
        query = query.filter(Class.date <= end_date)
    
    ratings = query.all()
    
    result = []
    for rating in ratings:
        teacher = db.query(Teacher).filter(Teacher.id == rating.teacher_id).first()
        cls = db.query(Class).filter(Class.id == rating.class_id).first()
        subject = db.query(Subject).filter(Subject.id == cls.subject_id).first() if cls else None
        
        result.append({
            "id": rating.id,
            "teacher_id": rating.teacher_id,
            "teacher_name": teacher.name if teacher else "Unknown",
            "subject_name": subject.name if subject else "Unknown",
            "subject_code": subject.code if subject else "N/A",
            "rating": rating.rating,
            "comment": rating.comment,
            "date": cls.date.isoformat() if cls and hasattr(cls.date, 'isoformat') else "",
            "period": cls.period if cls else 0,
            "section": cls.section if cls else "",
            "study_year": cls.study_year if cls else "",
            "created_at": rating.created_at.isoformat() if hasattr(rating.created_at, 'isoformat') else ""
        })
    
    return {"status": "success", "ratings": result, "count": len(result)}


@router.get("/faculty-ratings/stats")
async def get_faculty_ratings_stats(
    teacher_id: Optional[int] = None,
    subject_id: Optional[int] = None,
    branch_id: Optional[int] = None,
    study_year: Optional[str] = None,
    section: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Get aggregate statistics for faculty ratings."""
    from app.models.schemas import FacultyRating, Teacher, Subject, Class
    from collections import defaultdict

    # Auto-cleanup: remove ratings older than 4 months
    cutoff = datetime.utcnow() - timedelta(days=120)
    purged = db.query(FacultyRating).filter(FacultyRating.created_at < cutoff).delete(synchronize_session=False)
    if purged:
        db.commit()
    
    query = db.query(FacultyRating).join(Class, FacultyRating.class_id == Class.id)
    
    if teacher_id:
        query = query.filter(FacultyRating.teacher_id == teacher_id)
    if subject_id:
        query = query.filter(Class.subject_id == subject_id)
    if branch_id:
        query = query.filter(Class.branch_id == branch_id)
    if study_year:
        query = query.filter(Class.study_year == study_year)
    if section:
        query = query.filter(Class.section == section)
    if start_date:
        query = query.filter(Class.date >= start_date)
    if end_date:
        query = query.filter(Class.date <= end_date)
    
    ratings = query.all()
    
    if not ratings:
        return {
            "status": "success",
            "total_ratings": 0,
            "average_rating": 0,
            "rating_distribution": {},
            "teacher_stats": []
        }
    
    # Overall stats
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
    for teacher_id, rating_list in teacher_ratings.items():
        teacher = db.query(Teacher).filter(Teacher.id == teacher_id).first()
        avg = round(sum(rating_list) / len(rating_list), 2)
        
        teacher_stats.append({
            "teacher_id": teacher_id,
            "teacher_name": teacher.name if teacher else "Unknown",
            "total_ratings": len(rating_list),
            "average_rating": avg,
            "min_rating": min(rating_list),
            "max_rating": max(rating_list)
        })
    
    # Sort by average rating descending
    teacher_stats.sort(key=lambda x: x["average_rating"], reverse=True)
    
    return {
        "status": "success",
        "total_ratings": total_ratings,
        "average_rating": average_rating,
        "rating_distribution": dict(distribution),
        "teacher_stats": teacher_stats
    }


# ============================================================================
# SECTION ANALYTICS
# ============================================================================

@router.get("/section-analytics")
async def get_section_analytics(
    branch_id: int,
    study_year: str,
    section: str,
    period: str = "all",  # "daily", "weekly", "monthly", "all"
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Get average marks (mid1/mid2 per subject) and attendance for a section.
    Period filter applies to attendance only (marks are exam-based)."""
    from app.models.schemas import Student, Marks, Attendance, Subject, Class
    from sqlalchemy import func
    from datetime import timedelta

    # Calculate date range for attendance filter
    now = datetime.utcnow()
    date_filter = None
    period_label = "All Time"
    if period == "daily":
        date_filter = now.date()
        period_label = "Today"
    elif period == "weekly":
        date_filter = (now - timedelta(days=7)).date()
        period_label = "Last 7 Days"
    elif period == "monthly":
        date_filter = (now - timedelta(days=30)).date()
        period_label = "Last 30 Days"

    # Get students in this section
    student_ids = [s.id for s in db.query(Student.id).filter(
        Student.branch_id == branch_id,
        Student.study_year == study_year,
        Student.section == section
    ).all()]

    if not student_ids:
        return {"status": "success", "analytics": {
            "student_count": 0,
            "avg_attendance": 0,
            "subjects": [],
            "period": period,
            "period_label": period_label
        }}

    # Subject-wise marks for mid1 and mid2 (not filtered by period — marks are exam-based)
    marks_data = db.query(
        Subject.id,
        Subject.name,
        Subject.code,
        Marks.exam_type,
        func.avg(Marks.marks).label("avg_marks"),
        func.avg(Marks.max_marks).label("avg_max_marks"),
    ).join(Marks, Marks.subject_id == Subject.id)\
     .filter(Marks.student_id.in_(student_ids))\
     .group_by(Subject.id, Subject.name, Subject.code, Marks.exam_type)\
     .all()

    # Build subject map from marks
    subjects_map = {}
    for row in marks_data:
        sid = row[0]
        if sid not in subjects_map:
            subjects_map[sid] = {
                "subject_id": sid,
                "subject_name": row[1],
                "subject_code": row[2],
                "mid1_avg": 0, "mid1_max": 30,
                "mid2_avg": 0, "mid2_max": 30,
                "total_classes": 0, "avg_attended": 0, "attendance_pct": 0,
            }
        if row[3] == "mid1":
            subjects_map[sid]["mid1_avg"] = round(float(row[4] or 0), 1)
            subjects_map[sid]["mid1_max"] = round(float(row[5] or 30), 1)
        elif row[3] == "mid2":
            subjects_map[sid]["mid2_avg"] = round(float(row[4] or 0), 1)
            subjects_map[sid]["mid2_max"] = round(float(row[5] or 30), 1)

    # Per-subject class counts (filtered by period)
    class_query = db.query(
        Class.subject_id,
        func.count(Class.id).label("total"),
    ).filter(
        Class.study_year == study_year,
        Class.section == section,
        Class.subject_id.isnot(None)
    )
    if date_filter:
        if period == "daily":
            class_query = class_query.filter(func.date(Class.date) == date_filter)
        else:
            class_query = class_query.filter(func.date(Class.date) >= date_filter)
    subject_class_counts = class_query.group_by(Class.subject_id).all()

    # Per-subject attendance (filtered by period)
    att_query = db.query(
        Class.subject_id,
        func.count(Attendance.id).label("attended"),
    ).join(Attendance, Attendance.class_id == Class.id)\
     .filter(
        Attendance.student_id.in_(student_ids),
        Class.study_year == study_year,
        Class.section == section,
        Class.subject_id.isnot(None)
    )
    if date_filter:
        if period == "daily":
            att_query = att_query.filter(func.date(Class.date) == date_filter)
        else:
            att_query = att_query.filter(func.date(Class.date) >= date_filter)
    subject_attendance = att_query.group_by(Class.subject_id).all()

    total_class_map = {row[0]: row[1] for row in subject_class_counts}
    attended_map = {row[0]: row[1] for row in subject_attendance}
    num_students = len(student_ids)

    # Merge subjects from classes into subjects_map
    for sid in total_class_map:
        if sid not in subjects_map:
            subj = db.query(Subject).filter(Subject.id == sid).first()
            if subj:
                subjects_map[sid] = {
                    "subject_id": sid,
                    "subject_name": subj.name,
                    "subject_code": subj.code,
                    "mid1_avg": 0, "mid1_max": 30,
                    "mid2_avg": 0, "mid2_max": 30,
                    "total_classes": 0, "avg_attended": 0, "attendance_pct": 0,
                }

    # Also discover subjects from timetable (covers subjects with no marks/classes yet)
    timetable_subjects = db.query(
        TimetableEntry.subject_id
    ).filter(
        TimetableEntry.study_year == study_year,
        TimetableEntry.section == section,
        TimetableEntry.subject_id.isnot(None)
    ).distinct().all()

    for row in timetable_subjects:
        sid = row[0]
        if sid not in subjects_map:
            subj = db.query(Subject).filter(Subject.id == sid).first()
            if subj:
                subjects_map[sid] = {
                    "subject_id": sid,
                    "subject_name": subj.name,
                    "subject_code": subj.code,
                    "mid1_avg": 0, "mid1_max": 30,
                    "mid2_avg": 0, "mid2_max": 30,
                    "total_classes": 0, "avg_attended": 0, "attendance_pct": 0,
                }

    # Calculate per-subject attendance percentage
    for sid in subjects_map:
        total_cls = total_class_map.get(sid, 0)
        total_att = attended_map.get(sid, 0)
        subjects_map[sid]["total_classes"] = total_cls
        if total_cls > 0 and num_students > 0:
            possible = total_cls * num_students
            pct = round((total_att / possible) * 100, 1) if possible > 0 else 0
            subjects_map[sid]["avg_attended"] = round(total_att / num_students, 1)
            subjects_map[sid]["attendance_pct"] = pct

    # Overall attendance
    overall_total_classes = sum(total_class_map.values())
    overall_total_att = sum(attended_map.values())
    avg_attendance = 0
    if overall_total_classes > 0 and num_students > 0:
        possible = overall_total_classes * num_students
        avg_attendance = round((overall_total_att / possible) * 100, 1) if possible > 0 else 0

    return {
        "status": "success",
        "analytics": {
            "student_count": num_students,
            "avg_attendance": avg_attendance,
            "total_classes": overall_total_classes,
            "subjects": list(subjects_map.values()),
            "period": period,
            "period_label": period_label
        }
    }


@router.get("/student-analytics/{student_id}")
async def get_student_analytics(
    student_id: int,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Get individual student subject-wise marks and attendance."""
    from app.models.schemas import Student, Marks, Attendance, Subject, Class
    from sqlalchemy import func
    from fastapi import HTTPException

    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    # Subject-wise marks
    marks_rows = db.query(
        Subject.id,
        Subject.name,
        Subject.code,
        Marks.exam_type,
        Marks.marks,
        Marks.max_marks,
    ).join(Marks, Marks.subject_id == Subject.id)\
     .filter(Marks.student_id == student_id)\
     .all()

    subjects_map = {}
    for row in marks_rows:
        sid = row[0]
        if sid not in subjects_map:
            subjects_map[sid] = {
                "subject_id": sid,
                "subject_name": row[1],
                "subject_code": row[2],
                "mid1_marks": None,
                "mid1_max": 30,
                "mid2_marks": None,
                "mid2_max": 30,
                "attended": 0,
                "total_classes": 0,
                "attendance_pct": 0,
            }
        if row[3] == "mid1":
            subjects_map[sid]["mid1_marks"] = float(row[4]) if row[4] is not None else None
            subjects_map[sid]["mid1_max"] = float(row[5] or 30)
        elif row[3] == "mid2":
            subjects_map[sid]["mid2_marks"] = float(row[4]) if row[4] is not None else None
            subjects_map[sid]["mid2_max"] = float(row[5] or 30)

    # Subject-wise attendance
    attendance_data = db.query(
        Class.subject_id,
        func.count(Attendance.id).label("attended"),
    ).join(Attendance, Attendance.class_id == Class.id)\
     .filter(
        Attendance.student_id == student_id,
        Class.study_year == student.study_year,
        Class.section == student.section
    ).group_by(Class.subject_id).all()

    total_classes_per_subject = db.query(
        Class.subject_id,
        func.count(Class.id).label("total"),
    ).filter(
        Class.study_year == student.study_year,
        Class.section == student.section,
        Class.subject_id.isnot(None)
    ).group_by(Class.subject_id).all()

    total_map = {row[0]: row[1] for row in total_classes_per_subject}
    attended_map = {row[0]: row[1] for row in attendance_data}

    # Merge attendance into subjects_map; also add subjects from attendance even if no marks
    all_subject_ids = set(list(subjects_map.keys()) + list(total_map.keys()))
    for sid in all_subject_ids:
        if sid not in subjects_map:
            # Subject with attendance but no marks — fetch name
            subj = db.query(Subject).filter(Subject.id == sid).first()
            if subj:
                subjects_map[sid] = {
                    "subject_id": sid,
                    "subject_name": subj.name,
                    "subject_code": subj.code,
                    "mid1_marks": None,
                    "mid1_max": 30,
                    "mid2_marks": None,
                    "mid2_max": 30,
                    "attended": 0,
                    "total_classes": 0,
                    "attendance_pct": 0,
                }
        if sid in subjects_map:
            total = total_map.get(sid, 0)
            attended = attended_map.get(sid, 0)
            subjects_map[sid]["total_classes"] = total
            subjects_map[sid]["attended"] = attended
            subjects_map[sid]["attendance_pct"] = round((attended / total) * 100, 1) if total > 0 else 0

    # Also discover subjects from timetable
    timetable_subjects = db.query(
        TimetableEntry.subject_id
    ).filter(
        TimetableEntry.study_year == student.study_year,
        TimetableEntry.section == student.section,
        TimetableEntry.subject_id.isnot(None)
    ).distinct().all()

    for row in timetable_subjects:
        sid = row[0]
        if sid not in subjects_map:
            subj = db.query(Subject).filter(Subject.id == sid).first()
            if subj:
                subjects_map[sid] = {
                    "subject_id": sid,
                    "subject_name": subj.name,
                    "subject_code": subj.code,
                    "mid1_marks": None, "mid1_max": 30,
                    "mid2_marks": None, "mid2_max": 30,
                    "attended": 0, "total_classes": 0, "attendance_pct": 0,
                }

    # Overall attendance
    overall_total = sum(total_map.values())
    overall_attended = sum(attended_map.values())
    overall_pct = round((overall_attended / overall_total) * 100, 1) if overall_total > 0 else 0

    return {
        "status": "success",
        "student": {
            "id": student.id,
            "name": student.name,
            "college_id": student.college_id,
            "section": student.section,
            "study_year": student.study_year,
        },
        "overall_attendance": overall_pct,
        "subjects": list(subjects_map.values()),
    }


# ============================================================================
# CHART-READY ANALYTICS ENDPOINTS (Phase 1)
# ============================================================================

@router.get("/analytics/dashboard")
async def get_master_dashboard(
    branch_id: Optional[int] = None,
    study_year: Optional[str] = None,
    section: Optional[str] = None,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Master dashboard with all KPIs and chart-ready data.
    Filterable by branch_id, study_year, section.
    """
    from app.models.schemas import (
        Teacher, Branch, Section as SectionModel,
        LeaveApplication, Notification, FacultyRating
    )

    now = datetime.now()
    today = now.strftime('%Y-%m-%d')

    # --- Build filtered student query ---
    student_q = db.query(Student)
    if branch_id:
        student_q = student_q.filter(Student.branch_id == branch_id)
    if study_year:
        student_q = student_q.filter(Student.study_year == study_year)
    if section:
        student_q = student_q.filter(Student.section == section)
    student_ids = [s.id for s in student_q.all()]

    total_students = len(student_ids)
    total_teachers = db.query(func.count(Teacher.id)).scalar() or 0
    total_branches = db.query(func.count(Branch.id)).scalar() or 0
    total_sections = db.query(func.count(SectionModel.id)).scalar() or 0

    # --- Filtered classes ---
    class_q = db.query(Class)
    if study_year:
        class_q = class_q.filter(Class.study_year == study_year)
    if section:
        class_q = class_q.filter(Class.section == section)
    class_ids = [c.id for c in class_q.all()]
    total_classes = len(class_ids)

    today_classes = db.query(func.count(Class.id)).filter(Class.date == today)
    if study_year:
        today_classes = today_classes.filter(Class.study_year == study_year)
    if section:
        today_classes = today_classes.filter(Class.section == section)
    today_classes = today_classes.scalar() or 0

    # --- Attendance rate ---
    att_count = 0
    if student_ids and class_ids:
        att_count = db.query(func.count(Attendance.id)).filter(
            Attendance.student_id.in_(student_ids),
            Attendance.class_id.in_(class_ids)
        ).scalar() or 0

    attendance_rate = 0.0
    if total_students > 0 and total_classes > 0:
        attendance_rate = round((att_count / (total_students * total_classes)) * 100, 1)

    # --- Pending leaves ---
    leave_q = db.query(func.count(LeaveApplication.id)).filter(
        LeaveApplication.status == "pending"
    )
    if student_ids:
        leave_q = leave_q.filter(LeaveApplication.student_id.in_(student_ids))
    pending_leaves = leave_q.scalar() or 0

    # --- Debarred students ---
    debarred_count = 0
    if total_classes > 0 and student_ids:
        threshold_count = total_classes * 0.75
        student_att = db.query(
            Attendance.student_id,
            func.count(Attendance.id).label('cnt')
        ).filter(
            Attendance.student_id.in_(student_ids),
            Attendance.class_id.in_(class_ids)
        ).group_by(Attendance.student_id).all()
        att_map = {s[0]: s[1] for s in student_att}
        for sid in student_ids:
            if att_map.get(sid, 0) < threshold_count:
                debarred_count += 1

    # --- Chart: Branch-wise student distribution ---
    branches = db.query(Branch).order_by(Branch.name).all()
    branch_labels = []
    branch_counts = []
    for b in branches:
        bq = db.query(func.count(Student.id)).filter(Student.branch_id == b.id)
        if study_year:
            bq = bq.filter(Student.study_year == study_year)
        if section:
            bq = bq.filter(Student.section == section)
        cnt = bq.scalar() or 0
        branch_labels.append(b.name)
        branch_counts.append(cnt)

    # --- Chart: Year-wise student distribution ---
    year_rows = db.query(
        Student.study_year, func.count(Student.id)
    )
    if branch_id:
        year_rows = year_rows.filter(Student.branch_id == branch_id)
    if section:
        year_rows = year_rows.filter(Student.section == section)
    year_rows = year_rows.group_by(Student.study_year).order_by(Student.study_year).all()
    year_labels = [r[0] for r in year_rows]
    year_counts = [r[1] for r in year_rows]

    # --- Chart: Attendance trend last 7 days ---
    week_ago = (now - timedelta(days=6)).strftime('%Y-%m-%d')
    trend_q = db.query(
        Class.date,
        func.count(func.distinct(Attendance.id)).label('att'),
        func.count(func.distinct(Class.id)).label('cls')
    ).outerjoin(Attendance, Class.id == Attendance.class_id).filter(
        Class.date >= week_ago
    )
    if study_year:
        trend_q = trend_q.filter(Class.study_year == study_year)
    if section:
        trend_q = trend_q.filter(Class.section == section)
    trend_rows = trend_q.group_by(Class.date).order_by(Class.date).all()
    trend_labels = [r[0] for r in trend_rows]
    trend_attendance = [r[1] for r in trend_rows]
    trend_classes = [r[2] for r in trend_rows]

    return {
        "status": "success",
        "kpis": {
            "total_students": total_students,
            "total_teachers": total_teachers,
            "total_branches": total_branches,
            "total_sections": total_sections,
            "total_classes": total_classes,
            "today_classes": today_classes,
            "attendance_rate": attendance_rate,
            "pending_leaves": pending_leaves,
            "debarred_students": debarred_count,
        },
        "charts": {
            "branch_distribution": {
                "labels": branch_labels,
                "datasets": [{"label": "Students", "data": branch_counts}]
            },
            "year_distribution": {
                "labels": year_labels,
                "datasets": [{"label": "Students", "data": year_counts}]
            },
            "attendance_trend_7d": {
                "labels": trend_labels,
                "datasets": [
                    {"label": "Attendance", "data": trend_attendance},
                    {"label": "Classes", "data": trend_classes},
                ]
            },
        },
        "filters_applied": {
            "branch_id": branch_id,
            "study_year": study_year,
            "section": section,
        },
        "generated_at": now.isoformat()
    }

@router.get("/analytics/dashboard")
async def get_analytics_dashboard(
    branch_id: Optional[int] = None,
    study_year: Optional[str] = None,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Super Admin Dashboard: KPIs + summary charts.
    Returns student counts, attendance rate, leave stats, debarred count, and distribution charts.
    """
    from app.models.schemas import LeaveApplication, Teacher, Section

    now = datetime.now()
    today = now.strftime('%Y-%m-%d')

    # --- KPI: Total students ---
    student_q = db.query(func.count(Student.id))
    if branch_id:
        student_q = student_q.filter(Student.branch_id == branch_id)
    if study_year:
        student_q = student_q.filter(Student.study_year == study_year)
    total_students = student_q.scalar() or 0

    # --- KPI: Today's classes ---
    class_q = db.query(func.count(Class.id)).filter(Class.date == today)
    if study_year:
        class_q = class_q.filter(Class.study_year == study_year)
    today_classes = class_q.scalar() or 0

    # --- KPI: Leave stats ---
    leave_base = db.query(func.count(LeaveApplication.id))
    if branch_id or study_year:
        leave_base = leave_base.join(Student, LeaveApplication.student_id == Student.id)
        if branch_id:
            leave_base = leave_base.filter(Student.branch_id == branch_id)
        if study_year:
            leave_base = leave_base.filter(Student.study_year == study_year)

    pending_leaves = leave_base.filter(LeaveApplication.status == "pending").scalar() or 0
    approved_leaves = db.query(func.count(LeaveApplication.id)).filter(LeaveApplication.status == "approved").scalar() or 0
    rejected_leaves = db.query(func.count(LeaveApplication.id)).filter(LeaveApplication.status == "rejected").scalar() or 0

    # --- KPI: Attendance rate (last 30 days) ---
    start_30 = (now - timedelta(days=30)).strftime('%Y-%m-%d')
    total_att_records = db.query(func.count(Attendance.id)).join(
        Class, Attendance.class_id == Class.id
    ).filter(Class.date >= start_30, Class.date <= today).scalar() or 0

    total_class_slots = db.query(func.count(Class.id)).filter(
        Class.date >= start_30, Class.date <= today
    ).scalar() or 0

    attendance_rate = 0.0
    if total_students > 0 and total_class_slots > 0:
        attendance_rate = round((total_att_records / (total_students * total_class_slots)) * 100, 1)
        attendance_rate = min(attendance_rate, 100.0)

    # --- KPI: Debarred count ---
    debarred_students = 0
    try:
        students_list = db.query(Student)
        if branch_id:
            students_list = students_list.filter(Student.branch_id == branch_id)
        if study_year:
            students_list = students_list.filter(Student.study_year == study_year)
        for s in students_list.all():
            s_total = db.query(func.count(Class.id)).filter(
                Class.study_year == s.study_year, Class.section == s.section
            ).scalar() or 0
            if s_total == 0:
                continue
            s_attended = db.query(func.count(Attendance.id)).filter(
                Attendance.student_id == s.id
            ).scalar() or 0
            if (s_attended / s_total * 100) < 75:
                debarred_students += 1
    except Exception:
        pass

    # --- Chart: Branch distribution ---
    branches = db.query(Branch).order_by(Branch.name).all()
    branch_labels = []
    branch_counts = []
    for b in branches:
        bcount = db.query(func.count(Student.id)).filter(Student.branch_id == b.id)
        if study_year:
            bcount = bcount.filter(Student.study_year == study_year)
        branch_labels.append(b.code or b.name)
        branch_counts.append(bcount.scalar() or 0)

    # --- Chart: Year distribution ---
    year_labels = ["1st Year", "2nd Year", "3rd Year", "4th Year"]
    year_counts = []
    for yr in year_labels:
        ycount = db.query(func.count(Student.id)).filter(Student.study_year == yr)
        if branch_id:
            ycount = ycount.filter(Student.branch_id == branch_id)
        year_counts.append(ycount.scalar() or 0)

    return {
        "kpis": {
            "total_students": total_students,
            "today_classes": today_classes,
            "pending_leaves": pending_leaves,
            "approved_leaves": approved_leaves,
            "rejected_leaves": rejected_leaves,
            "attendance_rate": attendance_rate,
            "debarred_students": debarred_students,
        },
        "charts": {
            "branch_distribution": {
                "labels": branch_labels,
                "datasets": [{"label": "Students", "data": branch_counts}],
            },
            "year_distribution": {
                "labels": year_labels,
                "datasets": [{"label": "Students", "data": year_counts}],
            },
        }
    }


@router.get("/analytics/attendance-charts")
async def get_attendance_charts(
    branch_id: Optional[int] = None,
    study_year: Optional[str] = None,
    section: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    days: int = 30,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Attendance chart data: daily trend, branch comparison, section heatmap, day-of-week.
    """
    from app.models.schemas import Teacher, Branch

    now = datetime.now()
    if not end_date:
        end_date = now.strftime('%Y-%m-%d')
    if not start_date:
        start_date = (now - timedelta(days=days)).strftime('%Y-%m-%d')

    # --- Helper: build class filter ---
    def class_filter(q):
        q = q.filter(Class.date >= start_date, Class.date <= end_date)
        if study_year:
            q = q.filter(Class.study_year == study_year)
        if section:
            q = q.filter(Class.section == section)
        return q

    # --- Daily attendance trend (line chart) ---
    daily_q = db.query(
        Class.date,
        func.count(Attendance.id).label('att_count'),
        func.count(func.distinct(Class.id)).label('class_count')
    ).outerjoin(Attendance, Class.id == Attendance.class_id)
    daily_q = class_filter(daily_q)
    if branch_id:
        daily_q = daily_q.join(Student, Attendance.student_id == Student.id).filter(
            Student.branch_id == branch_id
        )
    daily_rows = daily_q.group_by(Class.date).order_by(Class.date).all()

    daily_chart = {
        "labels": [r[0] for r in daily_rows],
        "datasets": [
            {"label": "Attendance", "data": [r[1] for r in daily_rows]},
            {"label": "Classes Held", "data": [r[2] for r in daily_rows]},
        ]
    }

    # --- Branch-wise comparison (bar chart) ---
    branches = db.query(Branch).order_by(Branch.name).all()
    branch_labels = []
    branch_rates = []
    for b in branches:
        b_students = db.query(func.count(Student.id)).filter(
            Student.branch_id == b.id
        )
        if study_year:
            b_students = b_students.filter(Student.study_year == study_year)
        if section:
            b_students = b_students.filter(Student.section == section)
        b_student_count = b_students.scalar() or 0

        # Classes for these students
        cq = db.query(func.count(Class.id)).filter(
            Class.date >= start_date, Class.date <= end_date
        )
        if study_year:
            cq = cq.filter(Class.study_year == study_year)
        if section:
            cq = cq.filter(Class.section == section)
        b_class_count = cq.scalar() or 0

        # Attendance for branch students
        b_att = 0
        if b_student_count > 0 and b_class_count > 0:
            b_student_ids = [s.id for s in db.query(Student.id).filter(
                Student.branch_id == b.id
            )]
            b_att = db.query(func.count(Attendance.id)).filter(
                Attendance.student_id.in_(b_student_ids)
            ).join(Class).filter(
                Class.date >= start_date, Class.date <= end_date
            ).scalar() or 0

        rate = 0.0
        if b_student_count > 0 and b_class_count > 0:
            rate = round((b_att / (b_student_count * b_class_count)) * 100, 1)

        branch_labels.append(b.code or b.name)
        branch_rates.append(rate)

    branch_chart = {
        "labels": branch_labels,
        "datasets": [{"label": "Attendance %", "data": branch_rates}]
    }

    # --- Section-wise heatmap data ---
    section_rows = db.query(
        Student.study_year,
        Student.section,
        func.count(func.distinct(Attendance.id)).label('att_count'),
    ).outerjoin(Attendance, Student.id == Attendance.student_id).join(
        Class, Attendance.class_id == Class.id
    ).filter(
        Class.date >= start_date, Class.date <= end_date
    )
    if branch_id:
        section_rows = section_rows.filter(Student.branch_id == branch_id)
    section_rows = section_rows.group_by(
        Student.study_year, Student.section
    ).all()

    section_heatmap = [
        {"year": r[0], "section": r[1], "attendance": r[2]}
        for r in section_rows
    ]

    # --- Day-of-week distribution (bar chart) ---
    # Class.date is stored as VARCHAR, so cast to DATE before extracting DOW
    date_as_date = func.cast(Class.date, sqlalchemy.Date)
    dow_label = func.cast(func.extract('dow', date_as_date), sqlalchemy.Integer).label('dow')
    dow_rows = db.query(
        dow_label,
        func.count(Attendance.id).label('att_count')
    ).outerjoin(Attendance, Class.id == Attendance.class_id)
    dow_rows = class_filter(dow_rows)
    dow_rows = dow_rows.group_by(dow_label).order_by(dow_label).all()

    day_names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    dow_map = {i: 0 for i in range(7)}
    for r in dow_rows:
        dow_map[r[0]] = r[1]

    dow_chart = {
        "labels": day_names,
        "datasets": [{"label": "Total Attendance", "data": [dow_map[i] for i in range(7)]}]
    }

    return {
        "status": "success",
        "charts": {
            "daily_trend": daily_chart,
            "branch_comparison": branch_chart,
            "section_heatmap": section_heatmap,
            "day_of_week": dow_chart,
        },
        "period": {"start": start_date, "end": end_date},
        "filters_applied": {
            "branch_id": branch_id, "study_year": study_year,
            "section": section, "start_date": start_date, "end_date": end_date
        }
    }


@router.get("/analytics/marks-charts")
async def get_marks_charts(
    branch_id: Optional[int] = None,
    study_year: Optional[str] = None,
    section: Optional[str] = None,
    exam_type: Optional[str] = None,
    subject_id: Optional[int] = None,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Marks/exam analytics: subject averages, grade distribution, mid1-vs-mid2, top/bottom performers.
    """
    # --- Build marks query ---
    marks_q = db.query(Marks)
    if study_year:
        marks_q = marks_q.filter(Marks.study_year == study_year)
    if section:
        marks_q = marks_q.filter(Marks.section == section)
    if exam_type:
        marks_q = marks_q.filter(Marks.exam_type == exam_type)
    if subject_id:
        marks_q = marks_q.filter(Marks.subject_id == subject_id)
    if branch_id:
        marks_q = marks_q.join(Student, Marks.student_id == Student.id).filter(
            Student.branch_id == branch_id
        )

    all_marks = marks_q.all()

    if not all_marks:
        return {
            "status": "success",
            "charts": {},
            "message": "No marks data found for the given filters"
        }

    # --- Subject-wise average marks (bar chart) ---
    subj_map = {}  # subject_id -> {name, total, count, max_marks}
    for m in all_marks:
        sid = m.subject_id
        if sid not in subj_map:
            subj_name = db.query(Subject.name).filter(Subject.id == sid).scalar() or f"Subj {sid}"
            subj_map[sid] = {"name": subj_name, "total": 0, "count": 0, "max": m.max_marks or 100}
        subj_map[sid]["total"] += m.marks
        subj_map[sid]["count"] += 1

    subj_labels = []
    subj_avgs = []
    subj_max = []
    for sid, data in subj_map.items():
        subj_labels.append(data["name"])
        subj_avgs.append(round(data["total"] / data["count"], 1) if data["count"] > 0 else 0)
        subj_max.append(data["max"])

    subject_avg_chart = {
        "labels": subj_labels,
        "datasets": [
            {"label": "Average Marks", "data": subj_avgs},
            {"label": "Max Marks", "data": subj_max},
        ]
    }

    # --- Grade distribution (pie chart) ---
    grade_counts = {"A+ (>=90%)": 0, "A (80-89%)": 0, "B (70-79%)": 0,
                    "C (60-69%)": 0, "D (50-59%)": 0, "F (<50%)": 0}
    for m in all_marks:
        max_m = m.max_marks or 100
        pct = (m.marks / max_m) * 100 if max_m > 0 else 0
        if pct >= 90:
            grade_counts["A+ (>=90%)"] += 1
        elif pct >= 80:
            grade_counts["A (80-89%)"] += 1
        elif pct >= 70:
            grade_counts["B (70-79%)"] += 1
        elif pct >= 60:
            grade_counts["C (60-69%)"] += 1
        elif pct >= 50:
            grade_counts["D (50-59%)"] += 1
        else:
            grade_counts["F (<50%)"] += 1

    grade_chart = {
        "labels": list(grade_counts.keys()),
        "datasets": [{"label": "Students", "data": list(grade_counts.values())}]
    }

    # --- Mid1 vs Mid2 comparison (grouped bar) ---
    mid1_q = db.query(Marks).filter(Marks.exam_type == "mid1")
    mid2_q = db.query(Marks).filter(Marks.exam_type == "mid2")
    if study_year:
        mid1_q = mid1_q.filter(Marks.study_year == study_year)
        mid2_q = mid2_q.filter(Marks.study_year == study_year)
    if section:
        mid1_q = mid1_q.filter(Marks.section == section)
        mid2_q = mid2_q.filter(Marks.section == section)

    # Subject-wise mid1/mid2 averages
    mid1_subj = {}
    for m in mid1_q.all():
        sid = m.subject_id
        if sid not in mid1_subj:
            name = db.query(Subject.name).filter(Subject.id == sid).scalar() or str(sid)
            mid1_subj[sid] = {"name": name, "total": 0, "count": 0}
        mid1_subj[sid]["total"] += m.marks
        mid1_subj[sid]["count"] += 1

    mid2_subj = {}
    for m in mid2_q.all():
        sid = m.subject_id
        if sid not in mid2_subj:
            name = db.query(Subject.name).filter(Subject.id == sid).scalar() or str(sid)
            mid2_subj[sid] = {"name": name, "total": 0, "count": 0}
        mid2_subj[sid]["total"] += m.marks
        mid2_subj[sid]["count"] += 1

    all_subj_ids = set(mid1_subj.keys()) | set(mid2_subj.keys())
    comparison_labels = []
    mid1_data = []
    mid2_data = []
    for sid in sorted(all_subj_ids):
        name = mid1_subj.get(sid, mid2_subj.get(sid, {})).get("name", str(sid))
        comparison_labels.append(name)
        m1 = mid1_subj.get(sid)
        m2 = mid2_subj.get(sid)
        mid1_data.append(round(m1["total"] / m1["count"], 1) if m1 and m1["count"] > 0 else 0)
        mid2_data.append(round(m2["total"] / m2["count"], 1) if m2 and m2["count"] > 0 else 0)

    mid_comparison_chart = {
        "labels": comparison_labels,
        "datasets": [
            {"label": "Mid 1 Avg", "data": mid1_data},
            {"label": "Mid 2 Avg", "data": mid2_data},
        ]
    }

    # --- Top & Bottom performers ---
    student_marks = {}  # student_id -> {name, total, count}
    for m in all_marks:
        sid = m.student_id
        if sid not in student_marks:
            sname = db.query(Student.name).filter(Student.id == sid).scalar() or str(sid)
            student_marks[sid] = {"name": sname, "total": 0, "count": 0}
        student_marks[sid]["total"] += m.marks
        student_marks[sid]["count"] += 1

    performers = []
    for sid, data in student_marks.items():
        avg = round(data["total"] / data["count"], 1) if data["count"] > 0 else 0
        performers.append({"student_id": sid, "name": data["name"], "avg_marks": avg})
    performers.sort(key=lambda x: x["avg_marks"], reverse=True)

    return {
        "status": "success",
        "charts": {
            "subject_averages": subject_avg_chart,
            "grade_distribution": grade_chart,
            "mid1_vs_mid2": mid_comparison_chart,
        },
        "top_performers": performers[:10],
        "bottom_performers": performers[-10:] if len(performers) > 10 else [],
        "total_records": len(all_marks),
        "filters_applied": {
            "branch_id": branch_id, "study_year": study_year,
            "section": section, "exam_type": exam_type, "subject_id": subject_id
        }
    }


@router.get("/analytics/leaves-overview")
async def get_leaves_overview(
    branch_id: Optional[int] = None,
    study_year: Optional[str] = None,
    section: Optional[str] = None,
    status: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Leave analytics: status breakdown, monthly trend, branch distribution, batch admin stats.
    """
    from app.models.schemas import LeaveApplication, Teacher

    # --- Build leave query ---
    leave_q = db.query(LeaveApplication)
    if status:
        leave_q = leave_q.filter(LeaveApplication.status == status)
    if start_date:
        leave_q = leave_q.filter(LeaveApplication.created_at >= start_date)
    if end_date:
        leave_q = leave_q.filter(LeaveApplication.created_at <= end_date + " 23:59:59")

    # Filter by student's branch/year/section
    if branch_id or study_year or section:
        leave_q = leave_q.join(Student, LeaveApplication.student_id == Student.id)
        if branch_id:
            leave_q = leave_q.filter(Student.branch_id == branch_id)
        if study_year:
            leave_q = leave_q.filter(Student.study_year == study_year)
        if section:
            leave_q = leave_q.filter(Student.section == section)

    all_leaves = leave_q.all()

    # --- Status breakdown (pie chart) ---
    status_counts = {"pending": 0, "approved": 0, "rejected": 0}
    for lv in all_leaves:
        if lv.status in status_counts:
            status_counts[lv.status] += 1

    status_chart = {
        "labels": list(status_counts.keys()),
        "datasets": [{"label": "Leaves", "data": list(status_counts.values())}]
    }

    # --- Monthly leave trend (line chart) ---
    monthly_map = {}
    for lv in all_leaves:
        if lv.created_at:
            month_key = lv.created_at.strftime('%Y-%m')
            monthly_map[month_key] = monthly_map.get(month_key, 0) + 1
    sorted_months = sorted(monthly_map.keys())
    monthly_chart = {
        "labels": sorted_months,
        "datasets": [{"label": "Leave Applications", "data": [monthly_map[m] for m in sorted_months]}]
    }

    # --- Branch-wise distribution (bar chart) ---
    branch_leave_map = {}
    for lv in all_leaves:
        student = db.query(Student).filter(Student.id == lv.student_id).first()
        if student and student.branch:
            bname = student.branch.name
            branch_leave_map[bname] = branch_leave_map.get(bname, 0) + 1
    sorted_branches = sorted(branch_leave_map.keys())
    branch_leave_chart = {
        "labels": sorted_branches,
        "datasets": [{"label": "Leave Count", "data": [branch_leave_map[b] for b in sorted_branches]}]
    }

    # --- Batch admin processing stats ---
    admin_stats = {}
    for lv in all_leaves:
        if lv.batch_admin_id and lv.status in ("approved", "rejected"):
            teacher = db.query(Teacher.name).filter(Teacher.id == lv.batch_admin_id).scalar()
            tname = teacher or f"Teacher {lv.batch_admin_id}"
            if tname not in admin_stats:
                admin_stats[tname] = {"approved": 0, "rejected": 0, "total": 0}
            admin_stats[tname][lv.status] += 1
            admin_stats[tname]["total"] += 1

    admin_processing = [
        {"admin": name, **stats}
        for name, stats in sorted(admin_stats.items(), key=lambda x: x[1]["total"], reverse=True)
    ]

    return {
        "status": "success",
        "summary": {
            "total": len(all_leaves),
            "pending": status_counts["pending"],
            "approved": status_counts["approved"],
            "rejected": status_counts["rejected"],
        },
        "charts": {
            "status_breakdown": status_chart,
            "monthly_trend": monthly_chart,
            "branch_distribution": branch_leave_chart,
        },
        "batch_admin_stats": admin_processing,
        "filters_applied": {
            "branch_id": branch_id, "study_year": study_year,
            "section": section, "status": status,
            "start_date": start_date, "end_date": end_date
        }
    }


# ============================================================================
# FILTERED DATA ACCESS ENDPOINTS
# ============================================================================

@router.get("/data/attendance-log")
async def get_attendance_log(
    branch_id: Optional[int] = None,
    study_year: Optional[str] = None,
    section: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    teacher_id: Optional[int] = None,
    subject_id: Optional[int] = None,
    page: int = 1,
    per_page: int = 50,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Detailed attendance records with full filters and pagination.
    """
    from app.models.schemas import Teacher

    q = db.query(Attendance).join(Class, Attendance.class_id == Class.id).join(
        Student, Attendance.student_id == Student.id
    )
    if branch_id:
        q = q.filter(Student.branch_id == branch_id)
    if study_year:
        q = q.filter(Class.study_year == study_year)
    if section:
        q = q.filter(Class.section == section)
    if start_date:
        q = q.filter(Class.date >= start_date)
    if end_date:
        q = q.filter(Class.date <= end_date)
    if teacher_id:
        q = q.filter(Class.teacher_id == teacher_id)
    if subject_id:
        q = q.filter(Class.subject_id == subject_id)

    total = q.count()
    offset = (page - 1) * per_page
    records = q.order_by(desc(Class.date), desc(Attendance.id)).offset(offset).limit(per_page).all()

    data = []
    for att in records:
        cls = att.class_session
        stu = att.student
        teacher_name = ""
        if cls and cls.teacher_id:
            t = db.query(Teacher.name).filter(Teacher.id == cls.teacher_id).scalar()
            teacher_name = t or ""
        subject_name = ""
        if cls and cls.subject_id:
            sn = db.query(Subject.name).filter(Subject.id == cls.subject_id).scalar()
            subject_name = sn or cls.period or ""
        else:
            subject_name = cls.period if cls else ""

        data.append({
            "id": att.id,
            "student_name": stu.name if stu else "",
            "college_id": stu.college_id if stu else "",
            "section": stu.section if stu else "",
            "study_year": stu.study_year if stu else "",
            "branch": stu.branch.name if stu and stu.branch else "",
            "date": cls.date if cls else "",
            "period": subject_name,
            "teacher": teacher_name,
            "time": att.time or "",
            "marked_at": att.marked_at.isoformat() if att.marked_at else "",
        })

    return {
        "status": "success",
        "records": data,
        "pagination": {
            "page": page, "per_page": per_page,
            "total": total,
            "total_pages": (total + per_page - 1) // per_page
        },
        "filters_applied": {
            "branch_id": branch_id, "study_year": study_year, "section": section,
            "start_date": start_date, "end_date": end_date,
            "teacher_id": teacher_id, "subject_id": subject_id
        }
    }


@router.get("/data/leave-log")
async def get_leave_log(
    branch_id: Optional[int] = None,
    study_year: Optional[str] = None,
    section: Optional[str] = None,
    status: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    page: int = 1,
    per_page: int = 50,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Leave application log with full filters.
    """
    from app.models.schemas import LeaveApplication, Teacher

    q = db.query(LeaveApplication).join(
        Student, LeaveApplication.student_id == Student.id
    )
    if branch_id:
        q = q.filter(Student.branch_id == branch_id)
    if study_year:
        q = q.filter(Student.study_year == study_year)
    if section:
        q = q.filter(Student.section == section)
    if status:
        q = q.filter(LeaveApplication.status == status)
    if start_date:
        q = q.filter(LeaveApplication.created_at >= start_date)
    if end_date:
        q = q.filter(LeaveApplication.created_at <= end_date + " 23:59:59")

    total = q.count()
    offset = (page - 1) * per_page
    leaves = q.order_by(desc(LeaveApplication.created_at)).offset(offset).limit(per_page).all()

    data = []
    for lv in leaves:
        student = db.query(Student).filter(Student.id == lv.student_id).first()
        admin_name = ""
        if lv.batch_admin_id:
            admin_name = db.query(Teacher.name).filter(Teacher.id == lv.batch_admin_id).scalar() or ""
        approved_dates_list = lv.approved_dates.split(",") if lv.approved_dates else []

        data.append({
            "id": lv.id,
            "student_name": student.name if student else "",
            "college_id": student.college_id if student else "",
            "branch": student.branch.name if student and student.branch else "",
            "study_year": student.study_year if student else "",
            "section": student.section if student else "",
            "reason": lv.reason,
            "start_date": lv.start_date,
            "end_date": lv.end_date,
            "status": lv.status,
            "batch_admin_name": admin_name,
            "admin_remarks": lv.admin_remarks,
            "attendance_days": len(approved_dates_list),
            "approved_dates": approved_dates_list,
            "certificate_url": f"/storage/leaves/{os.path.basename(lv.certificate_path)}" if lv.certificate_path else None,
            "created_at": lv.created_at.isoformat() if lv.created_at else None,
            "processed_at": lv.processed_at.isoformat() if lv.processed_at else None,
        })

    return {
        "status": "success",
        "leaves": data,
        "pagination": {
            "page": page, "per_page": per_page,
            "total": total,
            "total_pages": (total + per_page - 1) // per_page
        },
        "filters_applied": {
            "branch_id": branch_id, "study_year": study_year, "section": section,
            "status": status, "start_date": start_date, "end_date": end_date
        }
    }


@router.get("/data/notifications-log")
async def get_notifications_log(
    target_type: Optional[str] = None,
    branch_id: Optional[int] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    page: int = 1,
    per_page: int = 50,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Notification history with filters.
    """
    from app.models.schemas import Notification

    q = db.query(Notification)
    if target_type:
        q = q.filter(Notification.target_type == target_type)
    if branch_id:
        q = q.filter(Notification.target_branch_id == branch_id)
    if start_date:
        q = q.filter(Notification.created_at >= start_date)
    if end_date:
        q = q.filter(Notification.created_at <= end_date + " 23:59:59")

    total = q.count()
    offset = (page - 1) * per_page
    notifications = q.order_by(desc(Notification.created_at)).offset(offset).limit(per_page).all()

    data = []
    for n in notifications:
        data.append({
            "id": n.id,
            "title": n.title,
            "message": n.message,
            "target_type": n.target_type,
            "sender_type": n.sender_type,
            "target_year": n.target_year,
            "target_section": n.target_section,
            "is_read": n.is_read,
            "created_at": n.created_at.isoformat() if n.created_at else None,
        })

    return {
        "status": "success",
        "notifications": data,
        "pagination": {
            "page": page, "per_page": per_page,
            "total": total,
            "total_pages": (total + per_page - 1) // per_page
        },
        "filters_applied": {
            "target_type": target_type, "branch_id": branch_id,
            "start_date": start_date, "end_date": end_date
        }
    }


# ============================================================================
# ACTIVITY / ACTION LOG
# ============================================================================

@router.get("/activity/recent")
async def get_recent_activity_enhanced(
    branch_id: Optional[int] = None,
    study_year: Optional[str] = None,
    section: Optional[str] = None,
    hours: int = 48,
    limit: int = 100,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Recent system activity feed — attendance, leaves, tokens, notifications.
    Filterable by branch, year, section.
    """
    from app.models.schemas import LeaveApplication, Teacher, Notification

    cutoff = datetime.utcnow() - timedelta(hours=hours)
    activities = []

    # --- Recent attendance classes ---
    class_q = db.query(Class).filter(Class.date >= cutoff.strftime('%Y-%m-%d'))
    if study_year:
        class_q = class_q.filter(Class.study_year == study_year)
    if section:
        class_q = class_q.filter(Class.section == section)
    recent_classes = class_q.order_by(desc(Class.date)).limit(50).all()

    for cls in recent_classes:
        att_count = db.query(func.count(Attendance.id)).filter(
            Attendance.class_id == cls.id
        ).scalar() or 0
        teacher_name = ""
        if cls.teacher_id:
            teacher_name = db.query(Teacher.name).filter(Teacher.id == cls.teacher_id).scalar() or ""
        subject_name = ""
        if cls.subject_id:
            subject_name = db.query(Subject.name).filter(Subject.id == cls.subject_id).scalar() or cls.period or ""
        else:
            subject_name = cls.period or ""

        activities.append({
            "type": "attendance",
            "icon": "📋",
            "title": f"Attendance marked: {subject_name}",
            "description": f"{att_count} students • {cls.study_year} Sec {cls.section}",
            "actor": teacher_name,
            "timestamp": cls.date,
            "details": {
                "class_id": cls.id, "students_marked": att_count,
                "study_year": cls.study_year, "section": cls.section,
            }
        })

    # --- Recent leave actions ---
    leave_q = db.query(LeaveApplication).filter(
        LeaveApplication.processed_at >= cutoff
    )
    if branch_id or study_year or section:
        leave_q = leave_q.join(Student, LeaveApplication.student_id == Student.id)
        if branch_id:
            leave_q = leave_q.filter(Student.branch_id == branch_id)
        if study_year:
            leave_q = leave_q.filter(Student.study_year == study_year)
        if section:
            leave_q = leave_q.filter(Student.section == section)
    recent_leaves = leave_q.order_by(desc(LeaveApplication.processed_at)).limit(30).all()

    for lv in recent_leaves:
        student = db.query(Student).filter(Student.id == lv.student_id).first()
        admin_name = ""
        if lv.batch_admin_id:
            admin_name = db.query(Teacher.name).filter(Teacher.id == lv.batch_admin_id).scalar() or ""
        icon = "✅" if lv.status == "approved" else "❌"
        activities.append({
            "type": "leave_action",
            "icon": icon,
            "title": f"Leave {lv.status}: {student.name if student else 'Unknown'}",
            "description": f"{lv.start_date} to {lv.end_date} • {lv.reason[:50]}",
            "actor": admin_name,
            "timestamp": lv.processed_at.isoformat() if lv.processed_at else "",
            "details": {
                "leave_id": lv.id, "student_name": student.name if student else "",
                "status": lv.status,
            }
        })

    # --- Recent notifications ---
    notif_q = db.query(Notification).filter(Notification.created_at >= cutoff)
    recent_notifs = notif_q.order_by(desc(Notification.created_at)).limit(20).all()

    for n in recent_notifs:
        activities.append({
            "type": "notification",
            "icon": "🔔",
            "title": n.title,
            "description": n.message[:80] if n.message else "",
            "actor": n.sender_type or "admin",
            "timestamp": n.created_at.isoformat() if n.created_at else "",
            "details": {
                "notification_id": n.id,
                "target_type": n.target_type,
            }
        })

    # --- Recent token generation ---
    recent_tokens = db.query(AuthToken).filter(
        AuthToken.created_at >= cutoff
    ).order_by(desc(AuthToken.created_at)).limit(10).all()

    for tok in recent_tokens:
        activities.append({
            "type": "token_generated",
            "icon": "🔑",
            "title": f"Token generated for {tok.professor_name}",
            "description": f"Token: {tok.token[:8]}...",
            "actor": "admin",
            "timestamp": tok.created_at.isoformat() if tok.created_at else "",
            "details": {"token_id": tok.id}
        })

    # Sort all activities by timestamp descending
    activities.sort(key=lambda x: x.get("timestamp", ""), reverse=True)

    return {
        "status": "success",
        "activities": activities[:limit],
        "total": len(activities),
        "period_hours": hours,
        "filters_applied": {
            "branch_id": branch_id, "study_year": study_year, "section": section
        }
    }


@router.get("/activity/leave-actions")
async def get_leave_action_log(
    branch_id: Optional[int] = None,
    study_year: Optional[str] = None,
    section: Optional[str] = None,
    action: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    page: int = 1,
    per_page: int = 50,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Detailed leave action log — all approve/reject actions by batch admins.
    """
    from app.models.schemas import LeaveApplication, Teacher

    q = db.query(LeaveApplication).join(
        Student, LeaveApplication.student_id == Student.id
    ).filter(LeaveApplication.status.in_(["approved", "rejected"]))

    if action:
        q = q.filter(LeaveApplication.status == action)
    if branch_id:
        q = q.filter(Student.branch_id == branch_id)
    if study_year:
        q = q.filter(Student.study_year == study_year)
    if section:
        q = q.filter(Student.section == section)
    if start_date:
        q = q.filter(LeaveApplication.processed_at >= start_date)
    if end_date:
        q = q.filter(LeaveApplication.processed_at <= end_date + " 23:59:59")

    total = q.count()
    offset = (page - 1) * per_page
    leaves = q.order_by(desc(LeaveApplication.processed_at)).offset(offset).limit(per_page).all()

    data = []
    for lv in leaves:
        student = db.query(Student).filter(Student.id == lv.student_id).first()
        admin_name = ""
        if lv.batch_admin_id:
            admin_name = db.query(Teacher.name).filter(Teacher.id == lv.batch_admin_id).scalar() or ""

        data.append({
            "leave_id": lv.id,
            "action": lv.status,
            "student_name": student.name if student else "",
            "college_id": student.college_id if student else "",
            "branch": student.branch.name if student and student.branch else "",
            "study_year": student.study_year if student else "",
            "section": student.section if student else "",
            "reason": lv.reason,
            "start_date": lv.start_date,
            "end_date": lv.end_date,
            "batch_admin": admin_name,
            "admin_remarks": lv.admin_remarks,
            "processed_at": lv.processed_at.isoformat() if lv.processed_at else None,
            "created_at": lv.created_at.isoformat() if lv.created_at else None,
        })

    return {
        "status": "success",
        "actions": data,
        "pagination": {
            "page": page, "per_page": per_page,
            "total": total,
            "total_pages": (total + per_page - 1) // per_page
        },
        "filters_applied": {
            "branch_id": branch_id, "study_year": study_year, "section": section,
            "action": action, "start_date": start_date, "end_date": end_date
        }
    }
