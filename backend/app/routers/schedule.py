"""Admin schedule and analytics routes - Timetable, sections, subjects, graphs."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import func, and_
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime, timedelta

from app.database import get_db
from app.routers.admin import verify_admin_session
from app.models.schemas import (
    Section, Subject, Schedule, SubjectTeacher, Teacher, 
    AuthToken, Class, Attendance, Student, Assignment, StudyMaterial,
    CollegeSettings, PeriodSlot, TimetableEntry, Marks
)

router = APIRouter()


# ============================================================================
# REQUEST MODELS
# ============================================================================

class SectionCreate(BaseModel):
    name: str  # e.g., "A", "B", "CS-1"
    study_year: str  # e.g., "1st Year", "2nd Year"


class SubjectCreate(BaseModel):
    name: str
    code: str
    study_year: str
    section: str
    branch_id: int
    teacher_id: Optional[int] = None


class CopySubjectsRequest(BaseModel):
    source_branch_id: int
    target_branch_id: int
    source_year: str
    target_year: str


class ScheduleCreate(BaseModel):
    subject_id: int
    day_of_week: int  # 0=Monday, 6=Sunday
    start_time: str  # "09:00"
    end_time: str  # "10:00"
    room: Optional[str] = None
    study_year: str
    section: str


class TeacherSubjectAssign(BaseModel):
    teacher_id: int
    subject_id: int


# Dynamic Timetable Request Models
class CollegeSettingsCreate(BaseModel):
    study_year: str
    section: str
    college_start_time: str  # "08:30"
    college_end_time: str    # "16:30"
    total_periods: int = 8
    period_duration_mins: int = 45


class PeriodSlotCreate(BaseModel):
    study_year: str
    section: str
    day_of_week: Optional[int] = None  # 0=Monday, 5=Saturday. None = applies to all days
    slot_number: int         # 1, 2, 3... order within the day
    slot_type: str           # "period" or "break" or "lunch"
    slot_name: str           # "Period 1", "Short Break", "Lunch"
    start_time: str          # "08:30"
    end_time: str            # "09:15"
    duration_mins: int


class TimetableEntryCreate(BaseModel):
    study_year: str
    section: str
    day_of_week: int         # 0=Monday, 6=Sunday
    period_slot_id: int
    subject_id: Optional[int] = None
    teacher_id: Optional[int] = None
    room: Optional[str] = None
    notes: Optional[str] = None


class BulkPeriodSlots(BaseModel):
    """Create multiple period slots at once."""
    study_year: str
    section: str
    slots: List[dict]  # Each dict has slot_number, slot_type, slot_name, start_time, end_time, duration_mins


class SplitPeriodRequest(BaseModel):
    """Request to split a period into two sub-periods."""
    duration_part1_mins: int  # Duration of first part
    duration_part2_mins: int  # Duration of second part


class UpdatePeriodDurationRequest(BaseModel):
    """Update default period duration for a college setting."""
    period_duration_mins: int
# ============================================================================
# SECTION MANAGEMENT
# ============================================================================

@router.post("/section")
async def create_section(
    request: SectionCreate,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Create a new section."""
    # Check if exists
    existing = db.query(Section).filter(
        Section.name == request.name,
        Section.study_year == request.study_year
    ).first()
    
    if existing:
        raise HTTPException(status_code=400, detail="Section already exists")
    
    section = Section(name=request.name, study_year=request.study_year)
    db.add(section)
    db.commit()
    db.refresh(section)
    
    return {"status": "success", "section_id": section.id, "message": f"Section {request.name} for {request.study_year} created"}


@router.get("/sections")
async def get_sections(
    study_year: Optional[str] = None,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Get all sections, optionally filtered by year."""
    query = db.query(Section)
    if study_year:
        query = query.filter(Section.study_year == study_year)
    
    sections = query.order_by(Section.study_year, Section.name).all()
    
    # Group by year
    by_study_year = {}
    for s in sections:
        if s.study_year not in by_study_year:
            by_study_year[s.study_year] = []
        by_study_year[s.study_year].append({"id": s.id, "name": s.name})
    
    return {"status": "success", "sections_by_study_year": by_study_year, "total": len(sections)}


@router.get("/students")
async def get_all_students(
    study_year: Optional[str] = None,
    section: Optional[str] = None,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Get all students grouped by year and section for analytics."""
    query = db.query(Student)
    
    if study_year:
        query = query.filter(Student.study_year == study_year)
    if section:
        query = query.filter(Student.section == section)
    
    students = query.order_by(Student.study_year, Student.section, Student.name).all()
    
    # Group by year -> section
    by_study_year = {}
    all_students = []
    
    for s in students:
        yr = s.study_year or "Unknown Year"
        sec = s.section or "Unknown"
        
        if yr not in by_study_year:
            by_study_year[yr] = {"count": 0, "sections": {}}
        
        if sec not in by_study_year[yr]["sections"]:
            by_study_year[yr]["sections"][sec] = []
        
        student_data = {
            "id": s.id,
            "name": s.name,
            "roll_number": s.roll_number,
            "college_id": s.college_id,
            "study_year": yr,
            "section": sec,
            "batch": s.batch
        }
        
        by_study_year[yr]["sections"][sec].append(student_data)
        by_study_year[yr]["count"] += 1
        all_students.append(student_data)
    
    return {
        "status": "success",
        "students": all_students,
        "by_study_year": by_study_year,
        "total": len(students)
    }


@router.delete("/section/{section_id}")
async def delete_section(
    section_id: int,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Delete a section."""
    section = db.query(Section).filter(Section.id == section_id).first()
    if not section:
        raise HTTPException(status_code=404, detail="Section not found")
    
    db.delete(section)
    db.commit()
    
    return {"status": "success", "message": "Section deleted"}


@router.get("/student/{student_id}/performance")
async def get_student_performance(
    student_id: int,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Get individual student performance - attendance and marks."""
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    
    # Get attendance records
    attendance_records = db.query(Attendance, Class).join(
        Class, Attendance.class_id == Class.id
    ).filter(Attendance.student_id == student_id).order_by(Class.date.desc()).limit(20).all()
    
    total_classes = db.query(func.count(Class.id)).filter(
        Class.study_year == student.study_year,
        Class.section == student.section
    ).scalar() or 0
    
    attended_classes = db.query(func.count(Attendance.id)).filter(
        Attendance.student_id == student_id
    ).scalar() or 0
    
    attendance_percentage = round((attended_classes / total_classes * 100), 1) if total_classes > 0 else 0
    
    # Get marks
    marks = db.query(Marks, Subject).join(
        Subject, Marks.subject_id == Subject.id
    ).filter(Marks.student_id == student_id).all()
    
    marks_list = []
    for m, s in marks:
        marks_list.append({
            "subject": s.name,
            "subject_code": s.code,
            "mid1": m.mid1_marks,
            "mid2": m.mid2_marks
        })
    
    # Format attendance records
    att_records = []
    for att, cls in attendance_records:
        att_records.append({
            "date": cls.date.isoformat() if cls.date else None,
            "subject": cls.subject or "Class",
            "period": cls.period
        })
    
    return {
        "status": "success",
        "student": {
            "id": student.id,
            "name": student.name,
            "roll_number": student.roll_number,
            "study_year": student.study_year,
            "section": student.section
        },
        "attendance": {
            "attended": attended_classes,
            "total": total_classes,
            "percentage": attendance_percentage,
            "records": att_records
        },
        "marks": marks_list
    }


@router.delete("/student/{student_id}")
async def delete_student(
    student_id: int,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Delete a student and their related records."""
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    
    # Delete related attendance records
    db.query(Attendance).filter(Attendance.student_id == student_id).delete()
    
    # Delete related marks
    db.query(Marks).filter(Marks.student_id == student_id).delete()
    
    # Delete student
    db.delete(student)
    db.commit()
    
    return {"status": "success", "message": f"Student {student.name} deleted"}


# ============================================================================
# SUBJECT MANAGEMENT
# ============================================================================

@router.post("/subjects")
async def create_subject(
    request: SubjectCreate,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Create a new subject."""
    # Check duplicate
    existing = db.query(Subject).filter(
        Subject.code == request.code,
        Subject.study_year == request.study_year,
        Subject.section == request.section,
        Subject.branch_id == request.branch_id
    ).first()
    
    if existing:
        # If exists, maybe just update or return existing?
        # For now, return error to avoid confusion
        raise HTTPException(status_code=400, detail="Subject with this code already exists in this section")

    subject = Subject(
        name=request.name,
        code=request.code,
        study_year=request.study_year,
        section=request.section,
        branch_id=request.branch_id
    )
    db.add(subject)
    db.commit()
    db.refresh(subject)
    
    # Assign teacher if provided
    if request.teacher_id:
        existing_assign = db.query(SubjectTeacher).filter(
            SubjectTeacher.subject_id == subject.id,
            SubjectTeacher.teacher_id == request.teacher_id
        ).first()
        if not existing_assign:
            assignment = SubjectTeacher(
                subject_id=subject.id,
                teacher_id=request.teacher_id
            )
            db.add(assignment)
            db.commit()
    
    return {"status": "success", "subject_id": subject.id, "message": "Subject created successfully"}


@router.get("/subjects")
async def get_subjects(
    study_year: Optional[str] = None,
    section: Optional[str] = None,
    branch_id: Optional[int] = None,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Get all subjects with filters."""
    query = db.query(Subject)
    if branch_id:
        query = query.filter(Subject.branch_id == branch_id)
    if study_year:
        query = query.filter(Subject.study_year == study_year)
    if section:
        query = query.filter(Subject.section == section)
    
    subjects = query.all()
    
    # Build response with teacher assignments
    subjects_list = []
    for s in subjects:
        # Get assigned teachers for this subject
        assigned_teachers = db.query(Teacher).join(
            SubjectTeacher, Teacher.id == SubjectTeacher.teacher_id
        ).filter(SubjectTeacher.subject_id == s.id).all()
        
        subjects_list.append({
            "id": s.id,
            "name": s.name,
            "code": s.code,
            "study_year": s.study_year,
            "section": s.section,
            "branch_id": s.branch_id,
            "teachers": [{"id": t.id, "name": t.name} for t in assigned_teachers]
        })
    
    return {
        "status": "success",
        "subjects": subjects_list
    }


@router.post("/subjects/copy")
async def copy_subjects(
    request: CopySubjectsRequest,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Copy subjects from one branch/year to another."""
    # Get source subjects
    source_subjects = db.query(Subject).filter(
        Subject.branch_id == request.source_branch_id,
        Subject.study_year == request.source_year
    ).all()
    
    if not source_subjects:
        return {"status": "error", "message": "No subjects found in source branch/year"}
    
    count = 0
    for src_sub in source_subjects:
        # Check duplicate in target
        existing = db.query(Subject).filter(
            Subject.code == src_sub.code,
            Subject.study_year == request.target_year,
            Subject.branch_id == request.target_branch_id
        ).first()
        
        if not existing:
            new_sub = Subject(
                name=src_sub.name,
                code=src_sub.code,
                study_year=request.target_year,
                section=src_sub.section, # Copy section? Maybe set to null if intended for whole batch? Keeping for now.
                branch_id=request.target_branch_id
            )
            db.add(new_sub)
            count += 1
    
    db.commit()
    return {"status": "success", "message": f"Copied {count} subjects successfully"}


@router.put("/subject/{subject_id}")
async def update_subject(
    subject_id: int,
    request: SubjectCreate,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Update a subject."""
    subject = db.query(Subject).filter(Subject.id == subject_id).first()
    if not subject:
        raise HTTPException(status_code=404, detail="Subject not found")
    
    subject.name = request.name
    subject.code = request.code
    subject.study_year = request.study_year
    subject.section = request.section
    db.commit()
    
    return {"status": "success", "message": "Subject updated"}


@router.delete("/subject/{subject_id}")
async def delete_subject(
    subject_id: int,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Delete a subject and all related data."""
    subject = db.query(Subject).filter(Subject.id == subject_id).first()
    if not subject:
        raise HTTPException(status_code=404, detail="Subject not found")
    
    db.delete(subject)
    db.commit()
    
    return {"status": "success", "message": "Subject deleted"}


# ============================================================================
# TIMETABLE / SCHEDULE MANAGEMENT
# ============================================================================

@router.post("/schedule")
async def add_schedule_entry(
    request: ScheduleCreate,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Add a schedule entry to timetable."""
    schedule = Schedule(
        subject_id=request.subject_id,
        day_of_week=request.day_of_week,
        start_time=request.start_time,
        end_time=request.end_time,
        room=request.room,
        study_year=request.study_year,
        section=request.section
    )
    db.add(schedule)
    db.commit()
    db.refresh(schedule)
    
    return {"status": "success", "schedule_id": schedule.id}


@router.get("/schedule")
async def get_schedule(
    study_year: Optional[str] = None,
    section: Optional[str] = None,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Get full timetable, optionally filtered."""
    query = db.query(Schedule, Subject).join(Subject, Schedule.subject_id == Subject.id)
    
    if study_year:
        query = query.filter(Schedule.study_year == study_year)
    if section:
        query = query.filter(Schedule.section == section)
    
    entries = query.order_by(Schedule.day_of_week, Schedule.start_time).all()
    
    # Group by day
    days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
    timetable = {day: [] for day in days}
    
    for sch, subj in entries:
        day_name = days[sch.day_of_week] if 0 <= sch.day_of_week <= 6 else "Unknown"
        timetable[day_name].append({
            "id": sch.id,
            "subject_name": subj.name,
            "subject_code": subj.code,
            "start_time": sch.start_time,
            "end_time": sch.end_time,
            "room": sch.room,
            "study_year": sch.study_year,
            "section": sch.section
        })
    
    return {"status": "success", "timetable": timetable}


@router.put("/schedule/{schedule_id}")
async def update_schedule_entry(
    schedule_id: int,
    request: ScheduleCreate,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Update a schedule entry."""
    schedule = db.query(Schedule).filter(Schedule.id == schedule_id).first()
    if not schedule:
        raise HTTPException(status_code=404, detail="Schedule entry not found")
    
    schedule.subject_id = request.subject_id
    schedule.day_of_week = request.day_of_week
    schedule.start_time = request.start_time
    schedule.end_time = request.end_time
    schedule.room = request.room
    schedule.study_year = request.study_year
    schedule.section = request.section
    db.commit()
    
    return {"status": "success", "message": "Schedule updated"}


@router.delete("/schedule/{schedule_id}")
async def delete_schedule_entry(
    schedule_id: int,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Delete a schedule entry."""
    schedule = db.query(Schedule).filter(Schedule.id == schedule_id).first()
    if not schedule:
        raise HTTPException(status_code=404, detail="Schedule entry not found")
    
    db.delete(schedule)
    db.commit()
    
    return {"status": "success", "message": "Schedule entry deleted"}


@router.get("/current-period")
async def get_current_period(
    study_year: str,
    section: str,
    db: Session = Depends(get_db)
):
    """
    Get the current period/subject based on day and time.
    Used for auto-selecting subject during attendance.
    """
    now = datetime.now()
    current_day = now.weekday()  # 0=Monday, 6=Sunday
    current_time = now.strftime("%H:%M")
    
    # Query Schedule for matching entry
    schedules = db.query(Schedule, Subject).join(
        Subject, Schedule.subject_id == Subject.id
    ).filter(
        Schedule.study_year == study_year,
        Schedule.section == section,
        Schedule.day_of_week == current_day
    ).all()
    
    # Find matching time slot
    for sch, subj in schedules:
        if sch.start_time <= current_time <= sch.end_time:
            return {
                "status": "success",
                "found": True,
                "subject": {
                    "id": subj.id,
                    "name": subj.name,
                    "code": subj.code,
                    "period": f"{sch.start_time} - {sch.end_time}",
                    "room": sch.room
                }
            }
    
    # No matching period found
    return {
        "status": "success",
        "found": False,
        "message": "No scheduled class at this time"
    }


# ============================================================================
# TEACHER-SUBJECT ASSIGNMENT
# ============================================================================

@router.post("/assign-teacher")
async def assign_teacher_to_subject(
    request: TeacherSubjectAssign,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Assign a teacher to a subject."""
    # Check if already assigned
    existing = db.query(SubjectTeacher).filter(
        SubjectTeacher.teacher_id == request.teacher_id,
        SubjectTeacher.subject_id == request.subject_id
    ).first()
    
    if existing:
        raise HTTPException(status_code=400, detail="Teacher already assigned to this subject")
    
    assignment = SubjectTeacher(
        teacher_id=request.teacher_id,
        subject_id=request.subject_id
    )
    db.add(assignment)
    db.commit()
    
    return {"status": "success", "message": "Teacher assigned to subject"}


@router.delete("/unassign-teacher")
async def unassign_teacher_from_subject(
    teacher_id: int,
    subject_id: int,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Remove teacher from a subject."""
    assignment = db.query(SubjectTeacher).filter(
        SubjectTeacher.teacher_id == teacher_id,
        SubjectTeacher.subject_id == subject_id
    ).first()
    
    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment not found")
    
    db.delete(assignment)
    db.commit()
    
    return {"status": "success", "message": "Teacher unassigned"}


@router.get("/teachers")
async def get_all_teachers(
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Get all teachers with their assigned subjects."""
    teachers = db.query(Teacher).all()
    
    result = []
    for t in teachers:
        # Get subjects
        subjects = db.query(Subject).join(
            SubjectTeacher, Subject.id == SubjectTeacher.subject_id
        ).filter(SubjectTeacher.teacher_id == t.id).all()
        
        # Get class count
        class_count = db.query(func.count(Class.id)).filter(
            Class.teacher_id == t.id
        ).scalar() or 0
        
        # Get assignment count
        assignment_count = db.query(func.count(Assignment.id)).filter(
            Assignment.teacher_id == t.id
        ).scalar() or 0
        
        result.append({
            "id": t.id,
            "name": t.name,
            "email": t.email,
            "subjects": [{"id": s.id, "name": s.name, "code": s.code} for s in subjects],
            "classes_taken": class_count,
            "assignments_given": assignment_count
        })
    
    return {"status": "success", "teachers": result}


# ============================================================================
# ANALYTICS - LINE GRAPHS DATA
# ============================================================================

@router.get("/analytics/attendance-trend")
async def get_attendance_trend(
    study_year: Optional[str] = None,
    section: Optional[str] = None,
    days: int = 30,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Get daily attendance trend for line graphs.
    Returns data for the last N days.
    """
    end_date = datetime.now()
    start_date = end_date - timedelta(days=days)
    
    # Build query
    query = db.query(
        Class.date,
        func.count(Attendance.id).label('count')
    ).join(
        Attendance, Class.id == Attendance.class_id
    ).filter(
        Class.date >= start_date.strftime('%Y-%m-%d'),
        Class.date <= end_date.strftime('%Y-%m-%d')
    )
    
    if study_year:
        query = query.filter(Class.study_year == study_year)
    if section:
        query = query.filter(Class.section == section)
    
    results = query.group_by(Class.date).order_by(Class.date).all()
    
    # Format for chart
    labels = [r.date for r in results]
    data = [r.count for r in results]
    
    return {
        "status": "success",
        "chart_data": {
            "labels": labels,
            "datasets": [{
                "label": f"Attendance ({section or 'All'} - {study_year or 'All'})",
                "data": data
            }]
        }
    }


@router.get("/analytics/section-comparison")
async def get_section_comparison(
    study_year: Optional[str] = None,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Compare attendance across sections for bar/line charts.
    """
    query = db.query(
        Class.section,
        func.count(Attendance.id).label('attendance_count')
    ).join(
        Attendance, Class.id == Attendance.class_id
    )
    
    if study_year:
        query = query.filter(Class.study_year == study_year)
    
    results = query.group_by(Class.section).all()
    
    sections = [r.section or "Unknown" for r in results]
    counts = [r.attendance_count for r in results]
    
    return {
        "status": "success",
        "chart_data": {
            "labels": sections,
            "datasets": [{
                "label": "Total Attendance",
                "data": counts
            }]
        }
    }


@router.get("/analytics/year-comparison")
async def get_year_comparison(
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Compare attendance across years.
    """
    results = db.query(
        Class.study_year,
        func.count(Attendance.id).label('attendance_count')
    ).join(
        Attendance, Class.id == Attendance.class_id
    ).group_by(Class.study_year).all()
    
    years = [r.study_year or "Unknown" for r in results]
    counts = [r.attendance_count for r in results]
    
    return {
        "status": "success",
        "chart_data": {
            "labels": years,
            "datasets": [{
                "label": "Total Attendance by Year",
                "data": counts
            }]
        }
    }


@router.get("/analytics/dashboard-summary")
async def get_dashboard_summary(
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Complete dashboard summary for admin.
    """
    # Counts
    total_students = db.query(func.count(Student.id)).scalar() or 0
    total_teachers = db.query(func.count(Teacher.id)).scalar() or 0
    total_subjects = db.query(func.count(Subject.id)).scalar() or 0
    total_classes = db.query(func.count(Class.id)).scalar() or 0
    total_assignments = db.query(func.count(Assignment.id)).scalar() or 0
    total_materials = db.query(func.count(StudyMaterial.id)).scalar() or 0
    
    # Today's attendance
    today = datetime.now().strftime('%Y-%m-%d')
    today_attendance = db.query(func.count(Attendance.id)).join(
        Class, Attendance.class_id == Class.id
    ).filter(Class.date == today).scalar() or 0
    
    # Sections count
    sections = db.query(Section).all()
    sections_by_study_year = {}
    for s in sections:
        if s.study_year not in sections_by_study_year:
            sections_by_study_year[s.study_year] = []
        sections_by_study_year[s.study_year].append(s.name)
    
    return {
        "status": "success",
        "summary": {
            "total_students": total_students,
            "total_teachers": total_teachers,
            "total_subjects": total_subjects,
            "total_classes": total_classes,
            "total_assignments": total_assignments,
            "total_materials": total_materials,
            "today_attendance": today_attendance,
            "sections": sections_by_study_year
        }
    }


# ============================================================================
# DYNAMIC TIMETABLE - COLLEGE SETTINGS
# ============================================================================

@router.post("/college-settings")
async def create_or_update_college_settings(
    request: CollegeSettingsCreate,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Create or update college timing settings for a year/section."""
    existing = db.query(CollegeSettings).filter(
        CollegeSettings.study_year == request.study_year,
        CollegeSettings.section == request.section
    ).first()
    
    if existing:
        # Update
        existing.college_start_time = request.college_start_time
        existing.college_end_time = request.college_end_time
        existing.total_periods = request.total_periods
        existing.period_duration_mins = request.period_duration_mins
        db.commit()
        return {"status": "success", "message": "College settings updated", "id": existing.id}
    else:
        # Create new
        settings = CollegeSettings(
            study_year=request.study_year,
            section=request.section,
            college_start_time=request.college_start_time,
            college_end_time=request.college_end_time,
            total_periods=request.total_periods,
            period_duration_mins=request.period_duration_mins
        )
        db.add(settings)
        db.commit()
        db.refresh(settings)
        return {"status": "success", "message": "College settings created", "id": settings.id}


@router.get("/college-settings")
async def get_college_settings(
    study_year: Optional[str] = None,
    section: Optional[str] = None,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Get college timing settings."""
    query = db.query(CollegeSettings)
    if study_year:
        query = query.filter(CollegeSettings.study_year == study_year)
    if section:
        query = query.filter(CollegeSettings.section == section)
    
    settings = query.all()
    return {
        "status": "success",
        "settings": [
            {
                "id": s.id,
                "study_year": s.study_year,
                "section": s.section,
                "college_start_time": s.college_start_time,
                "college_end_time": s.college_end_time,
                "total_periods": s.total_periods,
                "period_duration_mins": s.period_duration_mins
            }
            for s in settings
        ]
    }


@router.delete("/college-settings/{settings_id}")
async def delete_college_settings(
    settings_id: int,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Delete college settings."""
    settings = db.query(CollegeSettings).filter(CollegeSettings.id == settings_id).first()
    if not settings:
        raise HTTPException(status_code=404, detail="Settings not found")
    
    db.delete(settings)
    db.commit()
    return {"status": "success", "message": "Settings deleted"}


# ============================================================================
# DYNAMIC TIMETABLE - PERIOD SLOTS
# ============================================================================

@router.post("/period-slot")
async def create_period_slot(
    request: PeriodSlotCreate,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Create a single period/break slot."""
    # Check for duplicate (now includes day_of_week)
    existing = db.query(PeriodSlot).filter(
        PeriodSlot.study_year == request.study_year,
        PeriodSlot.section == request.section,
        PeriodSlot.day_of_week == request.day_of_week,
        PeriodSlot.slot_number == request.slot_number
    ).first()
    
    if existing:
        raise HTTPException(status_code=400, detail="Slot number already exists for this year/section/day")
    
    slot = PeriodSlot(
        study_year=request.study_year,
        section=request.section,
        day_of_week=request.day_of_week,
        slot_number=request.slot_number,
        slot_type=request.slot_type,
        slot_name=request.slot_name,
        start_time=request.start_time,
        end_time=request.end_time,
        duration_mins=request.duration_mins
    )
    db.add(slot)
    db.commit()
    db.refresh(slot)
    
    return {"status": "success", "slot_id": slot.id}


@router.post("/period-slots/bulk")
async def create_bulk_period_slots(
    request: BulkPeriodSlots,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Create multiple period slots at once (e.g., full day schedule)."""
    # Delete existing slots for this year/section
    db.query(PeriodSlot).filter(
        PeriodSlot.study_year == request.study_year,
        PeriodSlot.section == request.section
    ).delete()
    
    created = []
    for slot_data in request.slots:
        slot = PeriodSlot(
            study_year=request.study_year,
            section=request.section,
            slot_number=slot_data['slot_number'],
            slot_type=slot_data['slot_type'],
            slot_name=slot_data['slot_name'],
            start_time=slot_data['start_time'],
            end_time=slot_data['end_time'],
            duration_mins=slot_data['duration_mins']
        )
        db.add(slot)
        created.append(slot_data['slot_name'])
    
    db.commit()
    return {"status": "success", "message": f"Created {len(created)} slots", "slots": created}


@router.delete("/period-slots/clear")
async def clear_period_slots(
    study_year: str,
    section: str,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Delete all period slots for a given year/section (used before re-saving)."""
    deleted = db.query(PeriodSlot).filter(
        PeriodSlot.study_year == study_year,
        PeriodSlot.section == section
    ).delete()
    db.commit()
    return {"status": "success", "message": f"Deleted {deleted} period slots"}


@router.get("/period-slots")
async def get_period_slots(
    study_year: str,
    section: str,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Get all period slots for a year/section."""
    slots = db.query(PeriodSlot).filter(
        PeriodSlot.study_year == study_year,
        PeriodSlot.section == section
    ).order_by(PeriodSlot.slot_number).all()
    
    result_slots = []
    for s in slots:
        slot_data = {
            "id": s.id,
            "slot_number": s.slot_number,
            "slot_type": s.slot_type,
            "slot_name": s.slot_name,
            "start_time": s.start_time,
            "end_time": s.end_time,
            "duration_mins": s.duration_mins,
            "is_split": s.is_split,
            "parent_slot_id": s.parent_slot_id,
            "split_index": s.split_index
        }
        
        # If this is a split parent, include sub-periods
        if s.is_split:
            sub_periods = db.query(PeriodSlot).filter(
                PeriodSlot.parent_slot_id == s.id
            ).order_by(PeriodSlot.split_index).all()
            slot_data["sub_periods"] = [
                {
                    "id": sub.id,
                    "slot_name": sub.slot_name,
                    "start_time": sub.start_time,
                    "end_time": sub.end_time,
                    "duration_mins": sub.duration_mins,
                    "split_index": sub.split_index
                }
                for sub in sub_periods
            ]
        
        result_slots.append(slot_data)
    
    return {"status": "success", "slots": result_slots}


@router.put("/period-slot/{slot_id}")
async def update_period_slot(
    slot_id: int,
    request: PeriodSlotCreate,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Update a period slot."""
    slot = db.query(PeriodSlot).filter(PeriodSlot.id == slot_id).first()
    if not slot:
        raise HTTPException(status_code=404, detail="Slot not found")
    
    slot.slot_number = request.slot_number
    slot.slot_type = request.slot_type
    slot.slot_name = request.slot_name
    slot.start_time = request.start_time
    slot.end_time = request.end_time
    slot.duration_mins = request.duration_mins
    db.commit()
    
    return {"status": "success", "message": "Slot updated"}


@router.delete("/period-slot/{slot_id}")
async def delete_period_slot(
    slot_id: int,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Delete a period slot."""
    slot = db.query(PeriodSlot).filter(PeriodSlot.id == slot_id).first()
    if not slot:
        raise HTTPException(status_code=404, detail="Slot not found")
    
    db.delete(slot)
    db.commit()
    return {"status": "success", "message": "Slot deleted"}


@router.post("/period-slot/{slot_id}/split")
async def split_period_slot(
    slot_id: int,
    request: SplitPeriodRequest,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Split a period into two sub-periods."""
    slot = db.query(PeriodSlot).filter(PeriodSlot.id == slot_id).first()
    if not slot:
        raise HTTPException(status_code=404, detail="Slot not found")
    
    if slot.slot_type != "period":
        raise HTTPException(status_code=400, detail="Can only split period slots, not breaks or lunch")
    
    if slot.is_split:
        raise HTTPException(status_code=400, detail="Period is already split")
    
    # Validate durations
    total_duration = request.duration_part1_mins + request.duration_part2_mins
    if total_duration != slot.duration_mins:
        raise HTTPException(
            status_code=400, 
            detail=f"Split durations ({total_duration} mins) must equal original duration ({slot.duration_mins} mins)"
        )
    
    # Calculate times
    start_mins = int(slot.start_time.split(':')[0]) * 60 + int(slot.start_time.split(':')[1])
    mid_mins = start_mins + request.duration_part1_mins
    
    def mins_to_time(m):
        return f"{m // 60:02d}:{m % 60:02d}"
    
    # Mark original slot as split
    slot.is_split = True
    
    # Create first sub-period
    sub1 = PeriodSlot(
        study_year=slot.study_year,
        section=slot.section,
        slot_number=slot.slot_number,
        slot_type="period",
        slot_name=f"{slot.slot_name}a",
        start_time=slot.start_time,
        end_time=mins_to_time(mid_mins),
        duration_mins=request.duration_part1_mins,
        parent_slot_id=slot.id,
        is_split=False,
        split_index=1
    )
    
    # Create second sub-period
    sub2 = PeriodSlot(
        study_year=slot.study_year,
        section=slot.section,
        slot_number=slot.slot_number,
        slot_type="period",
        slot_name=f"{slot.slot_name}b",
        start_time=mins_to_time(mid_mins),
        end_time=slot.end_time,
        duration_mins=request.duration_part2_mins,
        parent_slot_id=slot.id,
        is_split=False,
        split_index=2
    )
    
    db.add(sub1)
    db.add(sub2)
    db.commit()
    db.refresh(sub1)
    db.refresh(sub2)
    
    return {
        "status": "success", 
        "message": "Period split successfully",
        "sub_periods": [
            {"id": sub1.id, "name": sub1.slot_name, "duration": sub1.duration_mins},
            {"id": sub2.id, "name": sub2.slot_name, "duration": sub2.duration_mins}
        ]
    }


@router.delete("/period-slot/{slot_id}/unsplit")
async def unsplit_period_slot(
    slot_id: int,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Merge split periods back into one."""
    slot = db.query(PeriodSlot).filter(PeriodSlot.id == slot_id).first()
    if not slot:
        raise HTTPException(status_code=404, detail="Slot not found")
    
    if not slot.is_split:
        raise HTTPException(status_code=400, detail="Period is not split")
    
    # Get sub-periods before deleting
    sub_period_ids = [s.id for s in db.query(PeriodSlot).filter(PeriodSlot.parent_slot_id == slot_id).all()]
    
    # Delete timetable entries for sub-periods
    if sub_period_ids:
        db.query(TimetableEntry).filter(TimetableEntry.period_slot_id.in_(sub_period_ids)).delete(synchronize_session=False)
    
    # Delete sub-periods
    db.query(PeriodSlot).filter(PeriodSlot.parent_slot_id == slot_id).delete()
    
    # Mark original slot as not split
    slot.is_split = False
    db.commit()
    
    return {"status": "success", "message": "Period merged successfully"}


# ============================================================================
# DYNAMIC TIMETABLE - TIMETABLE ENTRIES
# ============================================================================

@router.post("/timetable-entry")
async def create_timetable_entry(
    request: TimetableEntryCreate,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Add a subject to a period slot for a specific day."""
    existing = db.query(TimetableEntry).filter(
        TimetableEntry.study_year == request.study_year,
        TimetableEntry.section == request.section,
        TimetableEntry.day_of_week == request.day_of_week,
        TimetableEntry.period_slot_id == request.period_slot_id
    ).first()
    
    if existing:
        # Update instead of error
        existing.subject_id = request.subject_id
        existing.teacher_id = request.teacher_id
        existing.room = request.room
        existing.notes = request.notes
        db.commit()
        return {"status": "success", "message": "Timetable entry updated", "id": existing.id}
    
    entry = TimetableEntry(
        study_year=request.study_year,
        section=request.section,
        day_of_week=request.day_of_week,
        period_slot_id=request.period_slot_id,
        subject_id=request.subject_id,
        teacher_id=request.teacher_id,
        room=request.room,
        notes=request.notes
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    
    # Bump timetable version for auto-refresh
    tt_settings = db.query(CollegeSettings).filter(
        CollegeSettings.study_year == request.study_year,
        CollegeSettings.section == request.section
    ).first()
    if tt_settings:
        tt_settings.timetable_version = (tt_settings.timetable_version or 0) + 1
        db.commit()
    
    return {"status": "success", "entry_id": entry.id}


@router.get("/timetable")
async def get_full_timetable(
    study_year: str,
    section: str,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Get the complete timetable with periods, breaks, and subjects."""
    # Get period slots
    slots = db.query(PeriodSlot).filter(
        PeriodSlot.study_year == study_year,
        PeriodSlot.section == section
    ).order_by(PeriodSlot.slot_number).all()
    
    # Get timetable entries with subject and teacher info
    entries = db.query(
        TimetableEntry, Subject, Teacher
    ).outerjoin(
        Subject, TimetableEntry.subject_id == Subject.id
    ).outerjoin(
        Teacher, TimetableEntry.teacher_id == Teacher.id
    ).filter(
        TimetableEntry.study_year == study_year,
        TimetableEntry.section == section
    ).all()
    
    # Build lookup: {day: {slot_id: entry}}
    entry_map = {}
    for entry, subject, teacher in entries:
        if entry.day_of_week not in entry_map:
            entry_map[entry.day_of_week] = {}
        entry_map[entry.day_of_week][entry.period_slot_id] = {
            "id": entry.id,
            "subject": subject.name if subject else None,
            "subject_code": subject.code if subject else None,
            "teacher": teacher.name if teacher else None,
            "room": entry.room,
            "notes": entry.notes
        }
    
    # Build timetable grid
    days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
    timetable = {day: [] for day in days}
    
    for slot in slots:
        slot_info = {
            "slot_id": slot.id,
            "slot_number": slot.slot_number,
            "slot_type": slot.slot_type,
            "slot_name": slot.slot_name,
            "start_time": slot.start_time,
            "end_time": slot.end_time,
            "duration_mins": slot.duration_mins
        }
        
        for day_idx, day_name in enumerate(days):
            day_entry = slot_info.copy()
            if slot.slot_type == "period":
                # Add subject info if exists
                if day_idx in entry_map and slot.id in entry_map[day_idx]:
                    day_entry.update(entry_map[day_idx][slot.id])
            timetable[day_name].append(day_entry)
    
    # Get college settings
    settings = db.query(CollegeSettings).filter(
        CollegeSettings.study_year == study_year,
        CollegeSettings.section == section
    ).first()
    
    return {
        "status": "success",
        "college_settings": {
            "start_time": settings.college_start_time if settings else "08:30",
            "end_time": settings.college_end_time if settings else "16:30",
            "total_periods": settings.total_periods if settings else 8
        } if settings else None,
        "period_slots": [
            {
                "id": s.id,
                "slot_number": s.slot_number,
                "slot_type": s.slot_type,
                "slot_name": s.slot_name,
                "time": f"{s.start_time} - {s.end_time}"
            }
            for s in slots
        ],
        "timetable": timetable
    }


@router.delete("/timetable-entry/{entry_id}")
async def delete_timetable_entry(
    entry_id: int,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Delete a timetable entry."""
    entry = db.query(TimetableEntry).filter(TimetableEntry.id == entry_id).first()
    if not entry:
        raise HTTPException(status_code=404, detail="Entry not found")
    
    # Bump timetable version for auto-refresh
    tt_settings = db.query(CollegeSettings).filter(
        CollegeSettings.study_year == entry.study_year,
        CollegeSettings.section == entry.section
    ).first()
    study_year_val = entry.study_year
    section_val = entry.section
    
    db.delete(entry)
    db.commit()
    
    if tt_settings:
        tt_settings.timetable_version = (tt_settings.timetable_version or 0) + 1
        db.commit()
    return {"status": "success", "message": "Entry deleted"}


@router.delete("/timetable/clear")
async def clear_timetable(
    study_year: str,
    section: str,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Clear all timetable entries for a year/section."""
    deleted = db.query(TimetableEntry).filter(
        TimetableEntry.study_year == study_year,
        TimetableEntry.section == section
    ).delete()
    
    # Bump timetable version for auto-refresh
    tt_settings = db.query(CollegeSettings).filter(
        CollegeSettings.study_year == study_year,
        CollegeSettings.section == section
    ).first()
    if tt_settings:
        tt_settings.timetable_version = (tt_settings.timetable_version or 0) + 1
    db.commit()
    
    return {"status": "success", "message": f"Cleared {deleted} entries"}


# ============================================================================
# ADMIN GODMODE - COMPREHENSIVE STATS & CHARTS
# ============================================================================

@router.get("/analytics/students-by-year")
async def get_students_by_study_year(
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Get student count by year for charts."""
    results = db.query(
        Student.study_year,
        func.count(Student.id).label('count')
    ).group_by(Student.study_year).all()
    
    return {
        "status": "success",
        "chart_data": {
            "labels": [r.study_year or "Unknown" for r in results],
            "data": [r.count for r in results]
        }
    }


@router.get("/analytics/students-by-section")
async def get_students_by_section(
    study_year: Optional[str] = None,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Get student count by section for charts."""
    query = db.query(
        Student.section,
        Student.study_year,
        func.count(Student.id).label('count')
    )
    
    if study_year:
        query = query.filter(Student.study_year == study_year)
    
    results = query.group_by(Student.section, Student.study_year).all()
    
    # Group by year
    by_study_year = {}
    for r in results:
        yr = r.study_year or "Unknown"
        if yr not in by_study_year:
            by_study_year[yr] = {"labels": [], "data": []}
        by_study_year[yr]["labels"].append(r.section or "Unknown")
        by_study_year[yr]["data"].append(r.count)
    
    return {"status": "success", "sections_by_study_year": by_study_year}


@router.get("/analytics/marks-stats")
async def get_marks_statistics_admin(
    study_year: Optional[str] = None,
    section: Optional[str] = None,
    exam_type: Optional[str] = None,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Get comprehensive marks statistics for admin."""
    query = db.query(Marks)
    
    if study_year:
        query = query.filter(Marks.study_year == study_year)
    if section:
        query = query.filter(Marks.section == section)
    if exam_type:
        query = query.filter(Marks.exam_type == exam_type)
    
    all_marks = query.all()
    
    if not all_marks:
        return {"status": "success", "statistics": None, "message": "No marks found"}
    
    marks_values = [m.marks for m in all_marks]
    max_marks = all_marks[0].max_marks if all_marks else 30
    
    # Calculate stats
    avg = sum(marks_values) / len(marks_values)
    highest = max(marks_values)
    lowest = min(marks_values)
    passed = len([m for m in marks_values if m >= (max_marks * 0.4)])
    
    # Grade distribution
    grades = {"A (90+)": 0, "B (75-89)": 0, "C (60-74)": 0, "D (40-59)": 0, "F (<40)": 0}
    for m in marks_values:
        pct = (m / max_marks) * 100
        if pct >= 90: grades["A (90+)"] += 1
        elif pct >= 75: grades["B (75-89)"] += 1
        elif pct >= 60: grades["C (60-74)"] += 1
        elif pct >= 40: grades["D (40-59)"] += 1
        else: grades["F (<40)"] += 1
    
    return {
        "status": "success",
        "statistics": {
            "total_students": len(marks_values),
            "average": round(avg, 2),
            "highest": highest,
            "lowest": lowest,
            "passed": passed,
            "failed": len(marks_values) - passed,
            "pass_percentage": round((passed / len(marks_values)) * 100, 1),
            "max_marks": max_marks
        },
        "grade_distribution": {
            "labels": list(grades.keys()),
            "data": list(grades.values())
        }
    }


@router.get("/analytics/marks-by-section")
async def get_marks_by_section(
    exam_type: str = "mid1",
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Get average marks by section for comparison charts."""
    results = db.query(
        Marks.section,
        Marks.study_year,
        func.avg(Marks.marks).label('avg_marks'),
        func.count(Marks.id).label('count')
    ).filter(
        Marks.exam_type == exam_type
    ).group_by(Marks.section, Marks.study_year).all()
    
    sections = []
    for r in results:
        sections.append({
            "section": r.section,
            "study_year": r.study_year,
            "average": round(r.avg_marks, 2),
            "count": r.count
        })
    
    return {
        "status": "success",
        "exam_type": exam_type,
        "sections": sections,
        "chart_data": {
            "labels": [f"{r.section} ({r.study_year})" for r in results],
            "data": [round(r.avg_marks, 2) for r in results]
        }
    }


@router.get("/analytics/marks-by-subject")
async def get_marks_by_subject(
    study_year: Optional[str] = None,
    section: Optional[str] = None,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Get average marks by subject for comparison."""
    query = db.query(
        Subject.name,
        Marks.exam_type,
        func.avg(Marks.marks).label('avg_marks'),
        func.count(Marks.id).label('count')
    ).join(Subject, Marks.subject_id == Subject.id)
    
    if study_year:
        query = query.filter(Marks.study_year == study_year)
    if section:
        query = query.filter(Marks.section == section)
    
    results = query.group_by(Subject.name, Marks.exam_type).all()
    
    # Organize by subject with mid1/mid2
    by_subject = {}
    for r in results:
        if r.name not in by_subject:
            by_subject[r.name] = {"mid1_avg": None, "mid2_avg": None}
        by_subject[r.name][f"{r.exam_type}_avg"] = round(r.avg_marks, 2)
    
    return {
        "status": "success",
        "subjects": by_subject,
        "chart_data": {
            "labels": list(by_subject.keys()),
            "mid1": [v.get("mid1_avg") or 0 for v in by_subject.values()],
            "mid2": [v.get("mid2_avg") or 0 for v in by_subject.values()]
        }
    }


@router.get("/analytics/godmode-overview")
async def get_godmode_overview(
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """GODMODE: Complete system overview for admin dashboard."""
    # Student counts
    total_students = db.query(func.count(Student.id)).scalar() or 0
    students_by_study_year = db.query(
        Student.study_year, func.count(Student.id)
    ).group_by(Student.study_year).all()
    students_by_section = db.query(
        Student.section, Student.study_year, func.count(Student.id)
    ).group_by(Student.section, Student.study_year).all()
    
    # Teacher counts
    total_teachers = db.query(func.count(Teacher.id)).scalar() or 0
    
    # Subject counts
    total_subjects = db.query(func.count(Subject.id)).scalar() or 0
    
    # Class counts
    total_classes = db.query(func.count(Class.id)).scalar() or 0
    classes_today = db.query(func.count(Class.id)).filter(
        Class.date == datetime.now().strftime('%Y-%m-%d')
    ).scalar() or 0
    
    # Attendance
    total_attendance = db.query(func.count(Attendance.id)).scalar() or 0
    today_attendance = db.query(func.count(Attendance.id)).join(
        Class, Attendance.class_id == Class.id
    ).filter(Class.date == datetime.now().strftime('%Y-%m-%d')).scalar() or 0
    
    # Marks
    total_marks_entries = db.query(func.count(Marks.id)).scalar() or 0
    mid1_entries = db.query(func.count(Marks.id)).filter(Marks.exam_type == "mid1").scalar() or 0
    mid2_entries = db.query(func.count(Marks.id)).filter(Marks.exam_type == "mid2").scalar() or 0
    
    # Assignments and materials
    total_assignments = db.query(func.count(Assignment.id)).scalar() or 0
    total_materials = db.query(func.count(StudyMaterial.id)).scalar() or 0
    
    # Section breakdown
    sections = db.query(Section).all()
    section_breakdown = {}
    for sec in sections:
        key = f"{sec.study_year}"
        if key not in section_breakdown:
            section_breakdown[key] = []
        
        # Count students in this section
        student_count = db.query(func.count(Student.id)).filter(
            Student.study_year == sec.study_year, Student.section == sec.name
        ).scalar() or 0
        
        section_breakdown[key].append({
            "name": sec.name,
            "student_count": student_count
        })
    
    return {
        "status": "success",
        "overview": {
            "students": {
                "total": total_students,
                "by_study_year": {r[0]: r[1] for r in students_by_study_year},
                "by_section": [{"study_year": r[1], "section": r[0], "count": r[2]} for r in students_by_section]
            },
            "teachers": {"total": total_teachers},
            "subjects": {"total": total_subjects},
            "classes": {
                "total": total_classes,
                "today": classes_today
            },
            "attendance": {
                "total": total_attendance,
                "today": today_attendance
            },
            "marks": {
                "total_entries": total_marks_entries,
                "mid1": mid1_entries,
                "mid2": mid2_entries
            },
            "content": {
                "assignments": total_assignments,
                "materials": total_materials
            },
            "sections": section_breakdown
        }
    }


@router.get("/analytics/all-marks")
async def get_all_marks_admin(
    study_year: Optional[str] = None,
    section: Optional[str] = None,
    subject_id: Optional[int] = None,
    exam_type: Optional[str] = None,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """Get all marks with full details for admin view."""
    query = db.query(Marks, Student, Subject, Teacher).join(
        Student, Marks.student_id == Student.id
    ).join(
        Subject, Marks.subject_id == Subject.id
    ).join(
        Teacher, Marks.teacher_id == Teacher.id
    )
    
    if study_year:
        query = query.filter(Marks.study_year == study_year)
    if section:
        query = query.filter(Marks.section == section)
    if subject_id:
        query = query.filter(Marks.subject_id == subject_id)
    if exam_type:
        query = query.filter(Marks.exam_type == exam_type)
    
    results = query.order_by(Student.name).limit(500).all()
    
    return {
        "status": "success",
        "count": len(results),
        "marks": [
            {
                "id": m.id,
                "student_name": s.name,
                "college_id": s.college_id,
                "subject_name": sub.name,
                "subject_code": sub.code,
                "teacher_name": t.name,
                "exam_type": m.exam_type,
                "marks": m.marks,
                "max_marks": m.max_marks,
                "percentage": round((m.marks / m.max_marks) * 100, 1) if m.max_marks else 0,
                "study_year": m.study_year,
                "section": m.section,
                "remarks": m.remarks
            }
            for m, s, sub, t in results
        ]
    }


# ============================================================================
# STUDENT MANAGEMENT (Admin)
# ============================================================================

@router.get("/students")
async def get_all_students_admin(
    study_year: Optional[str] = None,
    section: Optional[str] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    ADMIN: Get all registered students with filtering options.
    Returns students grouped by year and section.
    """
    query = db.query(Student)
    
    if study_year:
        query = query.filter(Student.study_year == study_year)
    if section:
        query = query.filter(Student.section == section)
    if search:
        query = query.filter(
            (Student.name.ilike(f"%{search}%")) |
            (Student.roll_number.ilike(f"%{search}%")) |
            (Student.college_id.ilike(f"%{search}%"))
        )
    
    students = query.order_by(Student.study_year, Student.section, Student.name).all()
    
    # Group by year and section
    by_study_year = {}
    for s in students:
        yr = s.study_year or "Unknown"
        sec = s.section or "Unknown"
        
        if yr not in by_study_year:
            by_study_year[yr] = {"sections": {}, "count": 0}
        if sec not in by_study_year[yr]["sections"]:
            by_study_year[yr]["sections"][sec] = []
        
        by_study_year[yr]["sections"][sec].append({
            "id": s.id,
            "name": s.name,
            "roll_number": s.roll_number,
            "college_id": s.college_id,
            "section": s.section,
            "study_year": s.study_year,
            "registration_date": s.registration_date.strftime("%Y-%m-%d") if s.registration_date else None
        })
        by_study_year[yr]["count"] += 1
    
    # Get available years and sections for filters
    all_years = db.query(Student.study_year).distinct().all()
    available_years = sorted(set(y[0] for y in all_years if y[0]))
    
    all_sections = db.query(Student.section, Student.study_year).distinct().all()
    sections_by_study_year = {}
    for sec, yr in all_sections:
        if yr and sec:
            if yr not in sections_by_study_year:
                sections_by_study_year[yr] = []
            if sec not in sections_by_study_year[yr]:
                sections_by_study_year[yr].append(sec)
    
    return {
        "status": "success",
        "total": len(students),
        "students": [
            {
                "id": s.id,
                "name": s.name,
                "roll_number": s.roll_number,
                "college_id": s.college_id,
                "section": s.section,
                "study_year": s.study_year,
                "registration_date": s.registration_date.strftime("%Y-%m-%d") if s.registration_date else None
            }
            for s in students
        ],
        "by_study_year": by_study_year,
        "available_years": available_years,
        "sections_by_study_year": sections_by_study_year
    }


@router.delete("/student/{student_id}")
async def delete_student_admin(
    student_id: int,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    ADMIN: Delete a student record and their associated image.
    """
    import os
    
    student = db.query(Student).filter(Student.id == student_id).first()
    
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    
    student_name = student.name
    
    # Delete image file if exists
    if student.image_path and os.path.exists(student.image_path):
        try:
            os.remove(student.image_path)
        except Exception as e:
            print(f"Error deleting student image: {e}")
    
    # Delete related attendance records
    db.query(Attendance).filter(Attendance.student_id == student_id).delete()
    
    # Delete related marks
    db.query(Marks).filter(Marks.student_id == student_id).delete()
    
    # Delete student
    db.delete(student)
    db.commit()
    
    return {
        "status": "success",
        "message": f"Student '{student_name}' deleted successfully"
    }


# ============================================================================
# COMPREHENSIVE ANALYTICS (Admin with Year/Section Filters)
# ============================================================================

@router.get("/analytics/comprehensive")
async def get_comprehensive_analytics(
    study_year: Optional[str] = None,
    section: Optional[str] = None,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    ADMIN: Get comprehensive analytics filtered by year and section.
    Returns: student stats, attendance stats, marks stats (Mid 1 & Mid 2).
    """
    # Build base filters
    student_filter = []
    if study_year:
        student_filter.append(Student.study_year == study_year)
    if section:
        student_filter.append(Student.section == section)
    
    # === STUDENT STATS ===
    student_query = db.query(Student)
    if student_filter:
        student_query = student_query.filter(and_(*student_filter))
    
    total_students = student_query.count()
    
    # Students by section
    students_by_section = db.query(
        Student.section, Student.study_year, func.count(Student.id)
    ).filter(and_(*student_filter) if student_filter else True
    ).group_by(Student.section, Student.study_year).all()
    
    # === ATTENDANCE STATS ===
    # Get classes for this year/section
    class_filter = []
    if study_year:
        class_filter.append(Class.study_year == study_year)
    if section:
        class_filter.append(Class.section == section)
    
    class_query = db.query(Class)
    if class_filter:
        class_query = class_query.filter(and_(*class_filter))
    
    total_classes = class_query.count()
    
    # Get attendance for students in this filter
    student_ids = [s.id for s in student_query.all()]
    
    total_attendance_records = 0
    avg_attendance_pct = 0
    attendance_by_subject = []
    
    if student_ids and total_classes > 0:
        total_attendance_records = db.query(func.count(Attendance.id)).filter(
            Attendance.student_id.in_(student_ids)
        ).scalar() or 0
        
        # Calculate average attendance percentage
        possible_attendance = total_students * total_classes
        if possible_attendance > 0:
            avg_attendance_pct = round((total_attendance_records / possible_attendance) * 100, 1)
        
        # Attendance by subject
        subject_att = db.query(
            Subject.name,
            Subject.code,
            func.count(Attendance.id).label('attended'),
            func.count(Class.id.distinct()).label('total_classes')
        ).join(Class, Class.subject_id == Subject.id
        ).outerjoin(Attendance, and_(Attendance.class_id == Class.id, Attendance.student_id.in_(student_ids))
        ).filter(and_(*class_filter) if class_filter else True
        ).group_by(Subject.id).all()
        
        for subj in subject_att:
            pct = round((subj.attended / (subj.total_classes * total_students)) * 100, 1) if subj.total_classes and total_students else 0
            attendance_by_subject.append({
                "subject": subj.name,
                "code": subj.code,
                "total_classes": subj.total_classes,
                "avg_attendance_pct": min(pct, 100)  # Cap at 100%
            })
    
    # === MARKS STATS ===
    marks_filter = []
    if study_year:
        marks_filter.append(Marks.study_year == study_year)
    if section:
        marks_filter.append(Marks.section == section)
    
    # Mid 1 Stats
    mid1_query = db.query(Marks).filter(Marks.exam_type == "mid1")
    if marks_filter:
        mid1_query = mid1_query.filter(and_(*marks_filter))
    
    mid1_marks = [m.marks for m in mid1_query.all()]
    mid1_stats = calculate_marks_stats(mid1_marks)
    
    # Mid 2 Stats
    mid2_query = db.query(Marks).filter(Marks.exam_type == "mid2")
    if marks_filter:
        mid2_query = mid2_query.filter(and_(*marks_filter))
    
    mid2_marks = [m.marks for m in mid2_query.all()]
    mid2_stats = calculate_marks_stats(mid2_marks)
    
    # Marks by subject
    marks_by_subject = []
    subjects = db.query(Subject)
    if study_year:
        subjects = subjects.filter(Subject.study_year == study_year)
    if section:
        subjects = subjects.filter(Subject.section == section)
    
    for subj in subjects.all():
        subj_marks_filter = [Marks.subject_id == subj.id] + marks_filter
        
        mid1_subj = db.query(Marks).filter(and_(*subj_marks_filter), Marks.exam_type == "mid1").all()
        mid2_subj = db.query(Marks).filter(and_(*subj_marks_filter), Marks.exam_type == "mid2").all()
        
        marks_by_subject.append({
            "subject": subj.name,
            "code": subj.code,
            "mid1": calculate_marks_stats([m.marks for m in mid1_subj]),
            "mid2": calculate_marks_stats([m.marks for m in mid2_subj])
        })
    
    # Get available years and sections for filters
    all_years = db.query(Student.study_year).distinct().all()
    available_years = sorted(set(y[0] for y in all_years if y[0]))
    
    all_sections = db.query(Student.section, Student.study_year).distinct().all()
    sections_by_study_year = {}
    for sec, yr in all_sections:
        if yr and sec:
            if yr not in sections_by_study_year:
                sections_by_study_year[yr] = []
            if sec not in sections_by_study_year[yr]:
                sections_by_study_year[yr].append(sec)
    
    return {
        "status": "success",
        "filters": {
            "study_year": study_year,
            "section": section,
            "available_years": available_years,
            "sections_by_study_year": sections_by_study_year
        },
        "students": {
            "total": total_students,
            "by_section": [
                {"study_year": r[1], "section": r[0], "count": r[2]} 
                for r in students_by_section
            ]
        },
        "attendance": {
            "total_classes": total_classes,
            "total_records": total_attendance_records,
            "avg_percentage": avg_attendance_pct,
            "by_subject": attendance_by_subject
        },
        "marks": {
            "mid1": mid1_stats,
            "mid2": mid2_stats,
            "by_subject": marks_by_subject
        }
    }


def calculate_marks_stats(marks_list):
    """Helper to calculate marks statistics."""
    if not marks_list:
        return {
            "count": 0,
            "average": 0,
            "highest": 0,
            "lowest": 0,
            "pass_rate": 0
        }
    
    avg = sum(marks_list) / len(marks_list)
    highest = max(marks_list)
    lowest = min(marks_list)
    # Assuming pass mark is 40% of 30 (max marks) = 12
    passed = len([m for m in marks_list if m >= 12])
    pass_rate = round((passed / len(marks_list)) * 100, 1)
    
    return {
        "count": len(marks_list),
        "average": round(avg, 1),
        "highest": highest,
        "lowest": lowest,
        "pass_rate": pass_rate
    }


# ============================================================================
# PUBLIC ATTENDANCE STATISTICS (No Auth Required)
# ============================================================================

@router.get("/public/attendance-stats")
async def get_public_attendance_stats(
    period: str = "daily",  # daily, weekly, monthly, yearly
    study_year: Optional[str] = None,
    section: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """
    Public endpoint for attendance statistics with time period filters.
    No authentication required - viewable by everyone.
    """
    from datetime import datetime, timedelta
    
    today = datetime.now().date()
    
    # Determine date range based on period
    if period == "daily":
        start_date = today
        end_date = today
        date_format = "%Y-%m-%d"
    elif period == "weekly":
        start_date = today - timedelta(days=6)
        end_date = today
        date_format = "%Y-%m-%d"
    elif period == "monthly":
        start_date = today - timedelta(days=29)
        end_date = today
        date_format = "%Y-%m-%d"
    elif period == "yearly":
        start_date = today - timedelta(days=364)
        end_date = today
        date_format = "%Y-%m"
    else:
        start_date = today
        end_date = today
        date_format = "%Y-%m-%d"
    
    # Build base query for classes in date range - filter by year/section too
    class_query = db.query(Class).filter(
        Class.date >= str(start_date),
        Class.date <= str(end_date)
    )
    
    # Filter classes by year and section if provided
    if study_year:
        class_query = class_query.filter(Class.study_year == study_year)
    if section:
        class_query = class_query.filter(Class.section == section)
    
    # Get all classes in range (these are classes where attendance was marked)
    all_classes = class_query.all()
    class_ids = [c.id for c in all_classes]
    
    # Get attendance records for these classes
    attendance_query = db.query(Attendance, Student).join(
        Student, Attendance.student_id == Student.id
    ).filter(Attendance.class_id.in_(class_ids)) if class_ids else None
    
    attendance_records = []
    if attendance_query:
        if study_year:
            attendance_query = attendance_query.filter(Student.study_year == study_year)
        if section:
            attendance_query = attendance_query.filter(Student.section == section)
        attendance_records = attendance_query.all()
    
    # Get total students (filtered by year/section)
    students_query = db.query(Student)
    if study_year:
        students_query = students_query.filter(Student.study_year == study_year)
    if section:
        students_query = students_query.filter(Student.section == section)
    total_students = students_query.count()
    
    # Calculate stats
    total_classes = len(all_classes)
    total_attendance = len(attendance_records)
    unique_students_present = len(set([a.student_id for a, s in attendance_records])) if attendance_records else 0
    
    # Calculate attendance percentage based on actual attendance vs possible
    if total_classes > 0 and total_students > 0:
        max_possible = total_classes * total_students
        attendance_percentage = round((total_attendance / max_possible) * 100, 1)
    else:
        attendance_percentage = 0

    
    # Generate trend data (daily breakdown)
    trend_data = {}
    for att, stu in attendance_records:
        # Get the class date
        class_obj = next((c for c in all_classes if c.id == att.class_id), None)
        if class_obj:
            if period == "yearly":
                date_key = class_obj.date[:7]  # YYYY-MM
            else:
                date_key = class_obj.date
            trend_data[date_key] = trend_data.get(date_key, 0) + 1
    
    # Sort trend data by date
    sorted_dates = sorted(trend_data.keys())
    trend_labels = sorted_dates
    trend_values = [trend_data.get(d, 0) for d in sorted_dates]
    
    # Section-wise breakdown
    section_data = {}
    for att, stu in attendance_records:
        key = f"{stu.study_year} - {stu.section}"
        section_data[key] = section_data.get(key, 0) + 1
    
    section_labels = list(section_data.keys())
    section_values = list(section_data.values())
    
    # Day-wise breakdown (for weekly view)
    day_names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    day_data = {d: 0 for d in day_names}
    for class_obj in all_classes:
        try:
            date_obj = datetime.strptime(class_obj.date, "%Y-%m-%d")
            day_name = day_names[date_obj.weekday()]
            # Count attendance for this class
            class_att = len([a for a, s in attendance_records if a.class_id == class_obj.id])
            day_data[day_name] += class_att
        except:
            pass
    
    return {
        "status": "success",
        "period": period,
        "date_range": {
            "start": str(start_date),
            "end": str(end_date)
        },
        "filters": {
            "study_year": study_year,
            "section": section
        },
        "summary": {
            "total_classes": total_classes,
            "total_students": total_students,
            "total_attendance_records": total_attendance,
            "unique_students_present": unique_students_present,
            "attendance_percentage": attendance_percentage
        },
        "charts": {
            "trend": {
                "labels": trend_labels,
                "data": trend_values,
                "title": f"Attendance Trend ({period.capitalize()})"
            },
            "by_section": {
                "labels": section_labels,
                "data": section_values,
                "title": "Attendance by Section"
            },
            "by_day": {
                "labels": day_names,
                "data": [day_data[d] for d in day_names],
                "title": "Attendance by Day of Week"
            }
        }
    }


@router.get("/public/years-sections")
async def get_public_years_sections(db: Session = Depends(get_db)):
    """Get available years and sections for public filter dropdowns."""
    sections = db.query(Section).all()
    
    years_data = {}
    for sec in sections:
        yr = sec.study_year
        if yr not in years_data:
            years_data[yr] = []
        years_data[yr].append(sec.name)
    
    return {
        "status": "success",
        "years": list(years_data.keys()),
        "sections_by_year": years_data
    }
