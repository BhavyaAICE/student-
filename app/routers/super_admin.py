"""
Super Admin Module - Enhanced Admin Capabilities
Provides powerful admin features while preserving all existing functionality
"""
from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session
from sqlalchemy import func, and_, or_, desc
from app.database import get_db
from app.models.schemas import AuthToken, Student, Attendance, Class
from app.routers.admin import verify_admin_session
from pydantic import BaseModel
from datetime import datetime, timedelta
from typing import List, Optional, Dict, Any
import os
import json

router = APIRouter()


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
    
    # Core metrics
    total_students = db.query(func.count(Student.id)).scalar() or 0
    total_professors = db.query(func.count(AuthToken.id)).filter(AuthToken.is_active == True).scalar() or 0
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
        Student.year,
        func.count(Attendance.id).label('total_attendance')
    ).outerjoin(Attendance, Student.id == Attendance.student_id)\
     .group_by(Student.id, Student.name, Student.roll_number, Student.section, Student.year)\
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
            "year": stat[4],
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


@router.get("/users/students/detailed")
async def get_all_students_detailed(
    page: int = 1,
    per_page: int = 50,
    section: Optional[str] = None,
    year: Optional[str] = None,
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
    if year:
        query = query.filter(Student.year == year)
    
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
            "year": student.year,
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
    year: Optional[str] = None,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    SUPER ADMIN: Export students to JSON format
    """
    query = db.query(Student)
    
    if section:
        query = query.filter(Student.section == section)
    if year:
        query = query.filter(Student.year == year)
    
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
            "year": student.year,
            "registration_date": student.registration_date.isoformat(),
            "total_attendance": attendance_count
        })
    
    return {
        "status": "success",
        "export_data": export_data,
        "total_exported": len(export_data),
        "filters_applied": {"section": section, "year": year}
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
        Student.year,
        func.count(Attendance.id).label('attendance_count')
    ).outerjoin(Attendance, Student.id == Attendance.student_id)\
     .group_by(Student.id, Student.name, Student.roll_number, Student.section, Student.year)\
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
                "year": stat[4],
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
        db.execute("SELECT 1")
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
