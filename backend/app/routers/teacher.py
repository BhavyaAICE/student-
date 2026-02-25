"""Teacher portal routes - Profile, assignments, materials, class stats."""
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, Body
from sqlalchemy.orm import Session
from sqlalchemy import func
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime
import os
import uuid

from app.database import get_db
from app.dependencies import validate_token
from app.models.schemas import (
    Teacher, AuthToken, Subject, SubjectTeacher, Class, 
    Assignment, StudyMaterial, Attendance, Student, Marks, Notification, Branch,
    TimetableEntry, DismissedNotification, AssignmentSubmission
)
from app.config import settings

router = APIRouter()


class AssignmentCreate(BaseModel):
    """Create assignment request."""
    subject_id: int
    title: str
    description: Optional[str] = None
    due_date: Optional[str] = None
    study_year: str
    section: str


class MaterialCreate(BaseModel):
    """Create study material request."""
    subject_id: int
    title: str
    description: Optional[str] = None
    study_year: str
    section: str


def get_teacher_from_token(db: Session, token: str):
    """Resolve teacher from either Mobile Token or Legacy AuthToken."""
    # 1. Mobile Token
    teacher = db.query(Teacher).filter(Teacher.access_token == token).first()
    if teacher:
        return teacher
        
    # 2. Legacy AuthToken
    auth_token = db.query(AuthToken).filter(AuthToken.token == token).first()
    if auth_token:
        return db.query(Teacher).filter(Teacher.token_id == auth_token.id).first()
        
    return None


class TeacherLoginRequest(BaseModel):
    """Teacher login request - token-based auth for mobile."""
    token: str


@router.post("/login")
async def teacher_login(request: TeacherLoginRequest, db: Session = Depends(get_db)):
    """
    Teacher login via access token. Validates token and returns teacher profile.
    Used by mobile app for token-based auth.
    """
    
    # 1. Check Mobile App Token (Teacher.access_token)
    teacher = db.query(Teacher).filter(Teacher.access_token == request.token.strip()).first()
    
    if teacher:
         # Found via mobile token
         pass
    else:
        # 2. Check Legacy AuthToken
        auth_token = db.query(AuthToken).filter(
            AuthToken.token == request.token.strip(),
            AuthToken.is_active == True
        ).first()
        
        if not auth_token:
            raise HTTPException(status_code=404, detail="Token not found")
            
        teacher = db.query(Teacher).filter(Teacher.token_id == auth_token.id).first()
        if not teacher:
            # Create if legacy token exists but teacher profile doesn't (Auto-migration)
            teacher = Teacher(name=auth_token.professor_name, token_id=auth_token.id)
            db.add(teacher)
            db.commit()
            db.refresh(teacher)

    return {
        "status": "success",
        "teacher_id": teacher.id,
        "name": teacher.name,
        "email": teacher.email or "",
        "is_batch_admin": teacher.is_batch_admin or False,
        "batch_admin_section": teacher.batch_admin_section or "",
        "batch_admin_year": teacher.batch_admin_year or "",
        "batch_admin_branch_name": teacher.batch_admin_branch.name if teacher.batch_admin_branch else "",
    }


@router.get("/profile")
async def get_teacher_profile(
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Get teacher profile with assigned subjects and timeslots."""
    # Import TimetableEntry and PeriodSlot
    from app.models.schemas import TimetableEntry, PeriodSlot
    
    # Query for the auth token (already validated by dependency, but we need the record)
    # Try resolving via Mobile Token
    teacher = db.query(Teacher).filter(Teacher.access_token == token).first()
    
    if not teacher:
        # Fallback to Legacy AuthToken
        auth_token = db.query(AuthToken).filter(
            AuthToken.token == token,
            AuthToken.is_active == True
        ).first()
        
        if not auth_token:
            raise HTTPException(status_code=404, detail="Token not found")
        
        teacher = db.query(Teacher).filter(Teacher.token_id == auth_token.id).first()
        
        if not teacher:
            # Create teacher profile if doesn't exist
            teacher = Teacher(
                name=auth_token.professor_name,
                token_id=auth_token.id
            )
            db.add(teacher)
            db.commit()
            db.refresh(teacher)
    
    # Get assigned subjects with timeslots
    subject_assignments = db.query(SubjectTeacher, Subject).join(
        Subject, SubjectTeacher.subject_id == Subject.id
    ).filter(SubjectTeacher.teacher_id == teacher.id).all()
    
    # Day mapping
    day_names = {
        0: "Monday",
        1: "Tuesday",
        2: "Wednesday",
        3: "Thursday",
        4: "Friday",
        5: "Saturday",
        6: "Sunday"
    }
    
    subjects = []
    for st, s in subject_assignments:
        # Get timeslots for this subject
        timetable_entries = db.query(TimetableEntry, PeriodSlot).join(
            PeriodSlot, TimetableEntry.period_slot_id == PeriodSlot.id
        ).filter(
            TimetableEntry.subject_id == s.id,
            TimetableEntry.teacher_id == teacher.id,
            TimetableEntry.study_year == s.study_year,
            TimetableEntry.section == s.section
        ).all()
        
        timeslots = []
        for te, ps in timetable_entries:
            timeslots.append({
                "day": te.day_of_week,
                "day_name": day_names.get(te.day_of_week, "Unknown"),
                "period": ps.slot_name,
                "start_time": ps.start_time,
                "end_time": ps.end_time,
                "room": te.room or "N/A"
            })
        
        subjects.append({
            "id": s.id,
            "name": s.name,
            "code": s.code,
            "study_year": s.study_year,
            "section": s.section,
            "branch_name": s.branch.name if s.branch else "Unknown Branch",
            "timeslots": timeslots
        })
    
    return {
        "status": "success",
        "teacher": {
            "id": teacher.id,
            "name": teacher.name,
            "email": teacher.email,
            "is_batch_admin": teacher.is_batch_admin or False,
            "batch_admin_year": teacher.batch_admin_year,
            "batch_admin_section": teacher.batch_admin_section,
            "batch_admin_branch_name": teacher.batch_admin_branch.name if teacher.batch_admin_branch else "",
            "subjects": subjects
        }
    }


@router.get("/subjects")
async def get_teacher_subjects(
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Get all subjects taught by this teacher."""
    teacher = get_teacher_from_token(db, token)
    
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher profile not found")
    
    subjects = db.query(Subject).join(
        SubjectTeacher, Subject.id == SubjectTeacher.subject_id
    ).filter(SubjectTeacher.teacher_id == teacher.id).all()
    
    return {
        "status": "success",
        "subjects": [
            {
                "id": s.id,
                "name": s.name,
                "code": s.code,
                "study_year": s.study_year,
                "section": s.section
            }
            for s in subjects
        ]
    }


@router.get("/classes-taken")
async def get_classes_taken(
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Get breakdown of classes taken by section and year."""
    teacher = get_teacher_from_token(db, token)
    
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher profile not found")
    
    # Get classes taken by this teacher
    classes = db.query(
        Class.study_year, 
        Class.section, 
        Class.period,
        func.count(Class.id).label('count')
    ).filter(
        Class.teacher_id == teacher.id
    ).group_by(Class.study_year, Class.section, Class.period).all()
    
    # Group by year -> section -> subject
    breakdown = {}
    for cls in classes:
        study_year = cls.study_year or "Unknown"
        section = cls.section or "Unknown"
        subject = cls.period
        
        if study_year not in breakdown:
            breakdown[study_year] = {}
        if section not in breakdown[study_year]:
            breakdown[study_year][section] = {}
        breakdown[study_year][section][subject] = cls.count
    
    # Get total count
    total_classes = db.query(func.count(Class.id)).filter(
        Class.teacher_id == teacher.id
    ).scalar() or 0
    
    return {
        "status": "success",
        "total_classes": total_classes,
        "breakdown": breakdown
    }


# ============================================================================
# ASSIGNMENT MANAGEMENT
# ============================================================================

@router.post("/assignment")
async def create_assignment(
    subject_id: int = Form(...),
    title: str = Form(...),
    description: str = Form(None),
    due_date: str = Form(None),
    study_year: str = Form(...),
    section: str = Form(...),
    image: UploadFile = File(None),
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Upload a new assignment with optional image."""
    teacher = get_teacher_from_token(db, token)
    
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher profile not found")
    
    # Save image if provided
    image_path = None
    if image:
        ext = os.path.splitext(image.filename)[1]
        filename = f"assignment_{uuid.uuid4().hex}{ext}"
        image_path = os.path.join(settings.STATIC_PATH, "assignments", filename)
        os.makedirs(os.path.dirname(image_path), exist_ok=True)
        
        with open(image_path, "wb") as f:
            content = await image.read()
            f.write(content)
    
    # Normalize section: treat "null", "None", "" as empty (column is NOT NULL)
    normalized_section = section
    if section in (None, "", "null", "None", "none"):
        normalized_section = ""
    
    assignment = Assignment(
        subject_id=subject_id,
        teacher_id=teacher.id,
        title=title,
        description=description,
        image_path=image_path,
        due_date=due_date,
        study_year=study_year,
        section=normalized_section
    )
    
    db.add(assignment)
    db.commit()
    db.refresh(assignment)
    
    return {
        "status": "success",
        "message": "Assignment created",
        "assignment_id": assignment.id
    }


@router.get("/assignments")
async def get_teacher_assignments(
    study_year: Optional[str] = None,
    section: Optional[str] = None,
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Get all assignments uploaded by this teacher."""
    teacher = get_teacher_from_token(db, token)
    
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher profile not found")
    
    query = db.query(Assignment).filter(Assignment.teacher_id == teacher.id)
    
    if study_year:
        query = query.filter(Assignment.study_year == study_year)
    if section:
        query = query.filter(Assignment.section == section)
    
    assignments = query.order_by(Assignment.created_at.desc()).all()
    
    return {
        "status": "success",
        "count": len(assignments),
        "assignments": [
            {
                "id": a.id,
                "subject_id": a.subject_id,
                "subject_name": a.subject.name if a.subject else "Unknown",
                "title": a.title,
                "description": a.description,
                "image_path": a.image_path,
                "due_date": a.due_date,
                "study_year": a.study_year,
                "section": a.section,
                "created_at": a.created_at.isoformat() if a.created_at else None
            }
            for a in assignments
        ]
    }


@router.put("/assignment/{assignment_id}")
async def update_assignment(
    assignment_id: int,
    title: str = Form(None),
    description: str = Form(None),
    due_date: str = Form(None),
    image: UploadFile = File(None),
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Update an existing assignment."""
    teacher = get_teacher_from_token(db, token)
    
    assignment = db.query(Assignment).filter(
        Assignment.id == assignment_id,
        Assignment.teacher_id == teacher.id
    ).first()
    
    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment not found or not authorized")
    
    if title:
        assignment.title = title
    if description:
        assignment.description = description
    if due_date:
        assignment.due_date = due_date
    
    if image:
        ext = os.path.splitext(image.filename)[1]
        filename = f"assignment_{uuid.uuid4().hex}{ext}"
        image_path = os.path.join(settings.STATIC_PATH, "assignments", filename)
        os.makedirs(os.path.dirname(image_path), exist_ok=True)
        
        with open(image_path, "wb") as f:
            content = await image.read()
            f.write(content)
        
        # Delete old image if exists
        if assignment.image_path and os.path.exists(assignment.image_path):
            os.remove(assignment.image_path)
        
        assignment.image_path = image_path
    
    db.commit()
    
    return {"status": "success", "message": "Assignment updated"}


@router.delete("/assignment/{assignment_id}")
async def delete_assignment(
    assignment_id: int,
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Delete an assignment."""
    teacher = get_teacher_from_token(db, token)
    
    assignment = db.query(Assignment).filter(
        Assignment.id == assignment_id,
        Assignment.teacher_id == teacher.id
    ).first()
    
    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment not found or not authorized")
    
    # Delete image file
    if assignment.image_path and os.path.exists(assignment.image_path):
        os.remove(assignment.image_path)
    
    db.delete(assignment)
    db.commit()
    
    return {"status": "success", "message": "Assignment deleted"}


# ============================================================================
# STUDY MATERIAL MANAGEMENT
# ============================================================================

@router.post("/material")
async def upload_material(
    subject_id: int = Form(...),
    title: str = Form(...),
    description: str = Form(None),
    study_year: str = Form(...),
    section: str = Form(...),
    file: UploadFile = File(...),
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Upload a new study material."""
    teacher = get_teacher_from_token(db, token)
    
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher profile not found")
    
    # Determine file type
    ext = os.path.splitext(file.filename)[1].lower()
    file_type = "pdf" if ext == ".pdf" else "image" if ext in [".jpg", ".jpeg", ".png"] else "doc"
    
    # Save file
    filename = f"material_{uuid.uuid4().hex}{ext}"
    file_path = os.path.join(settings.STATIC_PATH, "materials", filename)
    os.makedirs(os.path.dirname(file_path), exist_ok=True)
    
    with open(file_path, "wb") as f:
        content = await file.read()
        f.write(content)
    
    # Normalize section: treat "null", "None", "" as empty (column is NOT NULL)
    normalized_section = section
    if section in (None, "", "null", "None", "none"):
        normalized_section = ""
    
    material = StudyMaterial(
        subject_id=subject_id,
        teacher_id=teacher.id,
        title=title,
        description=description,
        file_path=file_path,
        file_type=file_type,
        study_year=study_year,
        section=normalized_section
    )
    
    db.add(material)
    db.commit()
    db.refresh(material)
    
    return {
        "status": "success",
        "message": "Study material uploaded",
        "material_id": material.id
    }


@router.get("/materials")
async def get_teacher_materials(
    study_year: Optional[str] = None,
    section: Optional[str] = None,
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Get all study materials uploaded by this teacher."""
    teacher = get_teacher_from_token(db, token)
    
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher profile not found")
    
    query = db.query(StudyMaterial).filter(StudyMaterial.teacher_id == teacher.id)
    
    if study_year:
        query = query.filter(StudyMaterial.study_year == study_year)
    if section:
        query = query.filter(StudyMaterial.section == section)
    
    materials = query.order_by(StudyMaterial.created_at.desc()).all()
    
    return {
        "status": "success",
        "count": len(materials),
        "materials": [
            {
                "id": m.id,
                "subject_id": m.subject_id,
                "title": m.title,
                "description": m.description,
                "file_path": m.file_path,
                "file_type": m.file_type,
                "study_year": m.study_year,
                "section": m.section,
                "created_at": m.created_at.isoformat() if m.created_at else None
            }
            for m in materials
        ]
    }


@router.put("/material/{material_id}")
async def update_material(
    material_id: int,
    title: str = Form(None),
    description: str = Form(None),
    file: UploadFile = File(None),
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Update an existing study material."""
    teacher = get_teacher_from_token(db, token)
    
    material = db.query(StudyMaterial).filter(
        StudyMaterial.id == material_id,
        StudyMaterial.teacher_id == teacher.id
    ).first()
    
    if not material:
        raise HTTPException(status_code=404, detail="Material not found or not authorized")
    
    if title:
        material.title = title
    if description:
        material.description = description
    
    if file:
        ext = os.path.splitext(file.filename)[1].lower()
        file_type = "pdf" if ext == ".pdf" else "image" if ext in [".jpg", ".jpeg", ".png"] else "doc"
        
        filename = f"material_{uuid.uuid4().hex}{ext}"
        file_path = os.path.join(settings.STATIC_PATH, "materials", filename)
        os.makedirs(os.path.dirname(file_path), exist_ok=True)
        
        with open(file_path, "wb") as f:
            content = await file.read()
            f.write(content)
        
        # Delete old file if exists
        if material.file_path and os.path.exists(material.file_path):
            os.remove(material.file_path)
        
        material.file_path = file_path
        material.file_type = file_type
    
    db.commit()
    
    return {"status": "success", "message": "Material updated"}


@router.delete("/material/{material_id}")
async def delete_material(
    material_id: int,
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Delete a study material."""
    teacher = get_teacher_from_token(db, token)
    
    material = db.query(StudyMaterial).filter(
        StudyMaterial.id == material_id,
        StudyMaterial.teacher_id == teacher.id
    ).first()
    
    if not material:
        raise HTTPException(status_code=404, detail="Material not found or not authorized")
    
    # Delete file
    if material.file_path and os.path.exists(material.file_path):
        os.remove(material.file_path)
    
    db.delete(material)
    db.commit()
    
    return {"status": "success", "message": "Material deleted"}


# ============================================================================
# MARKS MANAGEMENT (MID 1, MID 2)
# ============================================================================

class SingleMarkEntry(BaseModel):
    """Single mark entry."""
    student_id: int
    marks: float
    remarks: Optional[str] = None


class BulkMarksUpload(BaseModel):
    """Bulk marks upload for section."""
    subject_id: int
    exam_type: str  # "mid1" or "mid2"
    study_year: str
    section: str
    max_marks: float = 30.0
    marks_entries: List[SingleMarkEntry]


@router.get("/sections-for-subject")
async def get_sections_for_subject(
    subject_id: int,
    study_year: str,
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Get sections where this teacher teaches this subject, based on admin-set timetable."""
    teacher = get_teacher_from_token(db, token)
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher not found")
    
    # Query distinct sections from timetable where this teacher teaches this subject
    sections_query = db.query(TimetableEntry.section).filter(
        TimetableEntry.teacher_id == teacher.id,
        TimetableEntry.subject_id == subject_id,
        TimetableEntry.section.isnot(None),
        TimetableEntry.section != '',
    ).distinct()
    
    sections = sorted([row[0] for row in sections_query.all() if row[0] and row[0] not in ('None', 'null', 'none')])
    
    return {
        "status": "success",
        "sections": sections
    }


@router.get("/students-for-marks")
async def get_students_for_marks(
    subject_id: int,
    study_year: str,
    section: Optional[str] = None,
    exam_type: Optional[str] = None,
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Get list of students for marks entry, filtered by the teacher's assigned subject."""
    teacher = get_teacher_from_token(db, token)
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher profile not found")
    
    # Verify teacher is assigned to this subject
    assignment = db.query(SubjectTeacher).filter(
        SubjectTeacher.teacher_id == teacher.id,
        SubjectTeacher.subject_id == subject_id
    ).first()
    
    if not assignment:
        raise HTTPException(status_code=403, detail="You are not assigned to this subject")
    
    # Get the subject to know its branch_id and section
    subject = db.query(Subject).filter(Subject.id == subject_id).first()
    if not subject:
        raise HTTPException(status_code=404, detail="Subject not found")
    
    # Build student query: match study_year and branch
    query = db.query(Student).filter(
        Student.study_year == study_year
    )
    
    # Filter by branch if the subject has one
    if subject.branch_id:
        query = query.filter(Student.branch_id == subject.branch_id)
    
    # Filter by section: use the subject's section (from admin assignment)
    subject_section = subject.section
    if subject_section and subject_section not in ("", "null", "None", "none"):
        query = query.filter(Student.section == subject_section)
    elif section and section not in ("", "null", "None", "none"):
        # Fallback: use the section passed from frontend
        query = query.filter(Student.section == section)
    
    students = query.order_by(Student.name).all()
    
    # If exam_type is provided, include existing marks
    existing_marks = {}
    if exam_type:
        marks_records = db.query(Marks).filter(
            Marks.subject_id == subject_id,
            Marks.exam_type == exam_type
        ).all()
        for m in marks_records:
            existing_marks[m.student_id] = m.marks
    
    return {
        "status": "success",
        "subject_section": subject_section,
        "subject_branch_id": subject.branch_id,
        "students": [
            {
                "id": s.id,
                "name": s.name,
                "college_id": s.college_id,
                "roll_number": s.roll_number,
                "marks": existing_marks.get(s.id, None)
            }
            for s in students
        ]
    }


@router.get("/students-for-attendance")
async def get_students_for_attendance(
    study_year: str,
    section: str,
    branch_id: Optional[int] = None,
    batch: Optional[str] = None,
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Get list of students for attendance marking. Does not require subject_id."""
    teacher = get_teacher_from_token(db, token)
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher profile not found")

    query = db.query(Student).filter(
        Student.study_year == study_year
    )

    if section and section not in ("", "null", "None", "none"):
        query = query.filter(Student.section == section)

    if branch_id:
        query = query.filter(Student.branch_id == branch_id)

    if batch and batch not in ("", "all"):
        query = query.filter(Student.batch == batch)

    students = query.order_by(Student.name).all()

    return {
        "status": "success",
        "students": [
            {
                "id": s.id,
                "name": s.name,
                "college_id": s.college_id,
                "roll_number": s.roll_number,
                "batch": s.batch,
            }
            for s in students
        ]
    }


@router.post("/marks")
async def upload_single_mark(
    student_id: int = Form(...),
    subject_id: int = Form(...),
    exam_type: str = Form(...),
    marks: float = Form(...),
    max_marks: float = Form(30.0),
    study_year: str = Form(...),
    section: str = Form(...),
    remarks: str = Form(None),
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Upload marks for a single student."""
    teacher = get_teacher_from_token(db, token)
    
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher profile not found")
    
    # Check for existing entry
    existing = db.query(Marks).filter(
        Marks.student_id == student_id,
        Marks.subject_id == subject_id,
        Marks.exam_type == exam_type
    ).first()
    
    if existing:
        # Update existing
        existing.marks = marks
        existing.max_marks = max_marks
        existing.remarks = remarks
        existing.updated_at = datetime.utcnow()
        db.commit()
        return {"status": "success", "message": "Marks updated", "id": existing.id}
    
    # Create new entry
    mark_entry = Marks(
        student_id=student_id,
        subject_id=subject_id,
        teacher_id=teacher.id,
        exam_type=exam_type,
        marks=marks,
        max_marks=max_marks,
        study_year=study_year,
        section=section,
        remarks=remarks
    )
    db.add(mark_entry)
    db.commit()
    db.refresh(mark_entry)
    
    return {"status": "success", "message": "Marks uploaded", "id": mark_entry.id}


@router.post("/marks/bulk")
async def upload_bulk_marks(
    request: BulkMarksUpload,
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Upload marks for multiple students at once."""
    teacher = get_teacher_from_token(db, token)
    
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher profile not found")
    
    created = 0
    updated = 0
    
    for entry in request.marks_entries:
        existing = db.query(Marks).filter(
            Marks.student_id == entry.student_id,
            Marks.subject_id == request.subject_id,
            Marks.exam_type == request.exam_type
        ).first()
        
        if existing:
            existing.marks = entry.marks
            existing.max_marks = request.max_marks
            existing.remarks = entry.remarks
            existing.updated_at = datetime.utcnow()
            updated += 1
        else:
            mark_entry = Marks(
                student_id=entry.student_id,
                subject_id=request.subject_id,
                teacher_id=teacher.id,
                exam_type=request.exam_type,
                marks=entry.marks,
                max_marks=request.max_marks,
                study_year=request.study_year,
                section=request.section,
                remarks=entry.remarks
            )
            db.add(mark_entry)
            created += 1
    
    db.commit()
    return {
        "status": "success",
        "message": f"Created {created}, Updated {updated} marks entries"
    }


@router.get("/marks")
async def get_teacher_marks(
    subject_id: Optional[int] = None,
    study_year: Optional[str] = None,
    section: Optional[str] = None,
    exam_type: Optional[str] = None,
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Get marks uploaded by this teacher."""
    auth_token = db.query(AuthToken).filter(AuthToken.token == token).first()
    teacher = db.query(Teacher).filter(Teacher.token_id == auth_token.id).first()
    
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher profile not found")
    
    query = db.query(Marks, Student, Subject).join(
        Student, Marks.student_id == Student.id
    ).join(
        Subject, Marks.subject_id == Subject.id
    ).filter(Marks.teacher_id == teacher.id)
    
    if subject_id:
        query = query.filter(Marks.subject_id == subject_id)
    if study_year:
        query = query.filter(Marks.study_year == study_year)
    if section:
        query = query.filter(Marks.section == section)
    if exam_type:
        query = query.filter(Marks.exam_type == exam_type)
    
    results = query.order_by(Student.name).all()
    
    return {
        "status": "success",
        "marks": [
            {
                "id": m.id,
                "student_id": m.student_id,
                "student_name": s.name,
                "college_id": s.college_id,
                "subject_name": sub.name,
                "subject_code": sub.code,
                "exam_type": m.exam_type,
                "marks": m.marks,
                "max_marks": m.max_marks,
                "percentage": round((m.marks / m.max_marks) * 100, 1) if m.max_marks else 0,
                "remarks": m.remarks
            }
            for m, s, sub in results
        ]
    }


@router.get("/marks/statistics")
async def get_marks_statistics(
    subject_id: int,
    exam_type: str,
    study_year: str,
    section: str,
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Get marks statistics for a subject/exam."""
    teacher = get_teacher_from_token(db, token)
    
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher profile not found")
    
    marks_list = db.query(Marks).filter(
        Marks.subject_id == subject_id,
        Marks.exam_type == exam_type,
        Marks.study_year == study_year,
        Marks.section == section
    ).all()
    
    # Calculate stats
    total = len(marks_list)
    if total == 0:
        return {"status": "success", "average": 0, "highest": 0, "lowest": 0, "count": 0}
        
    values = [m.marks for m in marks_list]
    avg = sum(values) / total
    
    return {
        "status": "success",
        "average": round(avg, 1),
        "highest": max(values),
        "lowest": min(values),
        "count": total
    }


# ==================== Timetable Endpoint ====================

@router.get("/today-classes")
async def get_today_classes(
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Get today's scheduled classes for the teacher (mobile-compatible)."""
    from app.models.schemas import TimetableEntry, PeriodSlot, Subject
    today_weekday = datetime.now().weekday()  # 0=Monday, 6=Sunday
    teacher = get_teacher_from_token(db, token)
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher profile not found")
    entries = db.query(TimetableEntry, PeriodSlot, Subject).join(
        PeriodSlot, TimetableEntry.period_slot_id == PeriodSlot.id
    ).join(Subject, TimetableEntry.subject_id == Subject.id).filter(
        TimetableEntry.teacher_id == teacher.id,
        TimetableEntry.day_of_week == today_weekday
    ).order_by(PeriodSlot.start_time).all()
    classes = [
        {
            "id": entry.subject_id, # useful for reference
            "subject": subject.name,
            "section": f"{entry.study_year} - {entry.section}",
            "section_letter": entry.section,
            "slot_name": slot.slot_name,
            "start_time": slot.start_time,
            "end_time": slot.end_time,
            "room": entry.room or "N/A",
            "study_year": entry.study_year,
            "subject_id": subject.id,
            "period": subject.name, # Usually subject name is used as period name
            "branch_id": subject.branch_id,
            "batch": entry.batch  # NULL = all students, "A1"/"A2" = specific sub-batch
        }
        for entry, slot, subject in entries
    ]
    return {"status": "success", "classes": classes}


@router.get("/schedule")
async def get_teacher_schedule(
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """
    Get all timetable entries for the logged-in teacher across all sections.
    """
    teacher = get_teacher_from_token(db, token)
    
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher profile not found")
        
    from app.models.schemas import PeriodSlot, TimetableEntry, Subject
    
    # Get all entries for this teacher
    entries = db.query(TimetableEntry, PeriodSlot, Subject).join(
        PeriodSlot, TimetableEntry.period_slot_id == PeriodSlot.id
    ).join(
        Subject, TimetableEntry.subject_id == Subject.id
    ).filter(
        TimetableEntry.teacher_id == teacher.id
    ).all()
    
    # We need to structure this properly.
    # Since teacher might have different slots in different sections, we can't just return a single set of slots.
    # Instead, we return a list of "Scheduled Classes" which includes time, day, section, subject.
    
    schedule = []
    for entry, slot, subject in entries:
        schedule.append({
            "day": entry.day_of_week,
            "start_time": slot.start_time,
            "end_time": slot.end_time,
            "subject": subject.name,
            "section": f"{entry.study_year} - {entry.section}",
            "room": entry.room,
            "slot_name": slot.slot_name
        })
        
    # Sort by Day then Start Time
    schedule.sort(key=lambda x: (x['day'], x['start_time']))
    
    # Get max timetable version across all settings for auto-refresh
    from app.models.schemas import CollegeSettings
    max_version = db.query(func.max(CollegeSettings.timetable_version)).scalar() or 0
    
    return {
        "status": "success",
        "version": max_version,
        "schedule": schedule
    }


@router.get("/timetable-version")
async def get_teacher_timetable_version(
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Lightweight endpoint to check current timetable version for auto-refresh polling."""
    from app.models.schemas import CollegeSettings
    
    max_version = db.query(func.max(CollegeSettings.timetable_version)).scalar() or 0
    
    return {
        "status": "success",
        "version": max_version
    }



# ==================== Batch Admin Endpoints ====================

@router.get("/batch-admin/students")
async def get_batch_admin_students(
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Get students in batch admin's assigned section (mobile-compatible)."""
    teacher = get_teacher_from_token(db, token)
    if not teacher or not teacher.is_batch_admin:
        return {"status": "success", "students": []}
    students = db.query(Student).filter(
        Student.study_year == teacher.batch_admin_year,
        Student.section == teacher.batch_admin_section
    ).all()
    if teacher.batch_admin_branch_id:
        students = [s for s in students if s.branch_id == teacher.batch_admin_branch_id]
    return {
        "status": "success",
        "students": [
            {
                "id": s.id, "name": s.name, "college_id": s.college_id,
                "section": s.section, "study_year": s.study_year,
                "roll_number": s.roll_number,
                "phone": s.phone,
                "image_url": f"/database/{os.path.basename(s.image_path)}" if s.image_path else None,
                "batch_year": s.batch_year,
                "batch": s.batch,  # Sub-batch assignment (A1, A2, etc.)
            }
            for s in students
        ]
    }


@router.get("/batch-admin/available-batches")
async def get_available_batches(
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Get available sub-batch names from CollegeSettings for the batch admin's section."""
    import json
    from app.models.schemas import CollegeSettings, BatchAdminAssignment
    
    teacher = get_teacher_from_token(db, token)
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher not found")
    
    # Find section via BatchAdminAssignment (multi-admin aware) or fallback to legacy fields
    assignment = db.query(BatchAdminAssignment).filter(
        BatchAdminAssignment.teacher_id == teacher.id
    ).first()
    
    if assignment:
        study_year = assignment.study_year
        section = assignment.section
    elif teacher.is_batch_admin:
        study_year = teacher.batch_admin_year
        section = teacher.batch_admin_section
    else:
        return {"status": "success", "batches": []}
    
    settings = db.query(CollegeSettings).filter(
        CollegeSettings.study_year == study_year,
        CollegeSettings.section == section
    ).first()
    
    batches = []
    if settings and settings.batches:
        try:
            batches = json.loads(settings.batches)
        except (json.JSONDecodeError, TypeError):
            batches = []
    
    return {"status": "success", "batches": batches}


@router.post("/batch-admin/reset-attendance")
async def reset_attendance(
    reset_date: str = Body(None, embed=True),  # Optional YYYY-MM-DD, defaults to today
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """
    Mid-term attendance reset. Sets a cutoff date — all attendance percentage
    calculations will only count classes FROM this date onward.
    Old records are preserved in the DB but excluded from counting.
    """
    from app.models.schemas import CollegeSettings, BatchAdminAssignment
    
    teacher = get_teacher_from_token(db, token)
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher not found")
    
    # Find section via BatchAdminAssignment or legacy fields
    assignment = db.query(BatchAdminAssignment).filter(
        BatchAdminAssignment.teacher_id == teacher.id
    ).first()
    
    if assignment:
        study_year = assignment.study_year
        section = assignment.section
    elif teacher.is_batch_admin:
        study_year = teacher.batch_admin_year
        section = teacher.batch_admin_section
    else:
        raise HTTPException(status_code=403, detail="Only batch admins can reset attendance")
    
    settings = db.query(CollegeSettings).filter(
        CollegeSettings.study_year == study_year,
        CollegeSettings.section == section
    ).first()
    
    if not settings:
        raise HTTPException(status_code=404, detail="College settings not found for your section")
    
    # Use provided date or default to today
    from datetime import datetime as dt
    effective_date = reset_date or dt.now().strftime('%Y-%m-%d')
    
    settings.attendance_reset_date = effective_date
    db.commit()
    
    return {
        "status": "success",
        "message": f"Attendance reset from {effective_date}. All percentages will now count from this date.",
        "reset_date": effective_date,
        "study_year": study_year,
        "section": section
    }


@router.get("/batch-admin/attendance-reset-status")
async def get_attendance_reset_status(
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Check the current attendance reset date for the batch admin's section."""
    from app.models.schemas import CollegeSettings, BatchAdminAssignment
    
    teacher = get_teacher_from_token(db, token)
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher not found")
    
    assignment = db.query(BatchAdminAssignment).filter(
        BatchAdminAssignment.teacher_id == teacher.id
    ).first()
    
    if assignment:
        study_year = assignment.study_year
        section = assignment.section
    elif teacher.is_batch_admin:
        study_year = teacher.batch_admin_year
        section = teacher.batch_admin_section
    else:
        return {"status": "success", "reset_date": None}
    
    settings = db.query(CollegeSettings).filter(
        CollegeSettings.study_year == study_year,
        CollegeSettings.section == section
    ).first()
    
    return {
        "status": "success",
        "reset_date": settings.attendance_reset_date if settings else None,
        "study_year": study_year,
        "section": section
    }


@router.post("/batch-admin/assign-batch")
async def assign_student_batch(
    student_id: int = Body(...),
    batch: str = Body(None),  # NULL to unassign
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Batch admin assigns a student to a sub-batch (e.g. A1, A2)."""
    teacher = get_teacher_from_token(db, token)
    if not teacher or not teacher.is_batch_admin:
        raise HTTPException(status_code=403, detail="Only batch admins can assign batches")
    
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    
    # Verify batch admin has authority over this student's section
    if student.study_year != teacher.batch_admin_year or student.section != teacher.batch_admin_section:
        raise HTTPException(status_code=403, detail="You can only assign batches for your section")
    
    student.batch = batch
    db.commit()
    
    return {
        "status": "success",
        "message": f"Student {student.name} assigned to batch {batch}" if batch else f"Student {student.name} batch cleared"
    }


@router.post("/batch-admin/register-student")
async def batch_admin_register_student(
    token: str = Depends(validate_token),
    name: str = Form(...),
    college_id: str = Form(...),
    study_year: str = Form(...),
    section: str = Form(...),
    roll_number: Optional[str] = Form(None),
    phone: Optional[str] = Form(None),
    father_phone: Optional[str] = Form(None),
    photo: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    """Batch admin registers a student in their assigned batch (mobile-compatible)."""
    from app.models.schemas import Branch
    teacher = get_teacher_from_token(db, token)
    if not teacher or not teacher.is_batch_admin:
        raise HTTPException(status_code=403, detail="Only batch admins can register students")
    if study_year != teacher.batch_admin_year or section != teacher.batch_admin_section:
        raise HTTPException(status_code=403, detail="Can only register students in your assigned batch")
    branch_id = teacher.batch_admin_branch_id or 1
    existing = db.query(Student).filter(Student.college_id == college_id).first()
    if existing:
        raise HTTPException(status_code=400, detail="College ID already exists")
    db_path = os.getenv("DB_PATH", "./database")
    os.makedirs(db_path, exist_ok=True)
    file_ext = photo.filename.split(".")[-1] if "." in (photo.filename or "") else "jpg"
    photo_filename = f"{college_id}_{uuid.uuid4().hex[:8]}.{file_ext}"
    photo_path = os.path.join(db_path, photo_filename)
    import shutil
    with open(photo_path, "wb") as buffer:
        shutil.copyfileobj(photo.file, buffer)
    new_student = Student(
        name=name,
        college_id=college_id,
        roll_number=roll_number,
        branch_id=branch_id,
        study_year=study_year,
        section=section,
        phone=phone,
        father_phone=father_phone,
        image_path=photo_path,
        batch_year=datetime.now().strftime("%Y")
    )
    db.add(new_student)
    db.commit()
    db.refresh(new_student)
    return {
        "status": "success",
        "message": f"Student {name} registered",
        "student": {"id": new_student.id, "name": new_student.name, "college_id": new_student.college_id}
    }


@router.delete("/batch-admin/student/{student_id}")
async def batch_admin_delete_student(
    student_id: int,
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Batch admin deletes a student from their assigned section."""
    teacher = get_teacher_from_token(db, token)
    if not teacher or not teacher.is_batch_admin:
        raise HTTPException(status_code=403, detail="Only batch admins can delete students")

    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    # Verify the student belongs to this batch admin's section
    if student.study_year != teacher.batch_admin_year or student.section != teacher.batch_admin_section:
        raise HTTPException(status_code=403, detail="Can only delete students in your assigned batch")
    if teacher.batch_admin_branch_id and student.branch_id != teacher.batch_admin_branch_id:
        raise HTTPException(status_code=403, detail="Can only delete students in your assigned branch")

    student_name = student.name
    student_college_id = student.college_id

    # Delete related records that reference this student
    db.query(DismissedNotification).filter(DismissedNotification.student_id == student_id).delete()
    db.query(Notification).filter(Notification.target_student_id == student_id).delete()
    db.query(AssignmentSubmission).filter(AssignmentSubmission.student_id == student_id).delete()
    db.query(Attendance).filter(Attendance.student_id == student_id).delete()
    db.query(Marks).filter(Marks.student_id == student_id).delete()

    # Delete student photo from disk
    if student.image_path and os.path.exists(student.image_path):
        try:
            os.remove(student.image_path)
        except OSError:
            pass  # Don't fail if file can't be removed

    # Delete the student record
    db.delete(student)
    db.commit()

    return {
        "status": "success",
        "message": f"Student {student_name} ({student_college_id}) deleted successfully"
    }


# ==================== Leave Management (Batch Admin) ====================

from datetime import timedelta

class LeaveActionRequest(BaseModel):
    """Approve/reject leave request."""
    admin_remarks: Optional[str] = None


@router.post("/leave/{leave_id}/approve")
async def approve_leave(
    leave_id: int,
    request: LeaveActionRequest,
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Batch admin approves a leave application and marks attendance."""
    from app.models.schemas import LeaveApplication, Attendance, Notification
    
    # Get teacher
    teacher = get_teacher_from_token(db, token)
    
    if not teacher:
        raise HTTPException(status_code=404, detail="Token not found")
    
    if not teacher or not teacher.is_batch_admin:
        raise HTTPException(status_code=403, detail="Only batch admins can approve leaves")
    
    # Get leave application
    leave = db.query(LeaveApplication).filter(LeaveApplication.id == leave_id).first()
    
    if not leave:
        raise HTTPException(status_code=404, detail="Leave application not found")
    
    # Get student and verify batch
    student = db.query(Student).filter(Student.id == leave.student_id).first()
    
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    
    # Verify batch admin authority
    if student.study_year != teacher.batch_admin_year or student.section != teacher.batch_admin_section:
        raise HTTPException(
            status_code=403, 
            detail="You can only approve leaves for your assigned batch"
        )
    
    if leave.status != "pending":
        raise HTTPException(status_code=400, detail=f"Leave is already {leave.status}")
    
    # Parse dates and mark attendance
    try:
        start = datetime.strptime(leave.start_date, "%Y-%m-%d")
        end = datetime.strptime(leave.end_date, "%Y-%m-%d")
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format")
    
    # Generate all dates in range
    approved_dates = []
    current_date = start
    while current_date <= end:
        date_str = current_date.strftime("%Y-%m-%d")
        approved_dates.append(date_str)
        
        # Mark attendance for existing classes on this date
        # Find all classes for this section/year on this date
        classes_on_date = db.query(Class).filter(
            Class.study_year == student.study_year,
            Class.section == student.section,
            Class.date == date_str
        ).all()
        
        for cls in classes_on_date:
            # Check if already present
            exists = db.query(Attendance).filter(
                Attendance.student_id == student.id,
                Attendance.class_id == cls.id
            ).first()
            
            if not exists:
                new_attendance = Attendance(
                    student_id=student.id,
                    class_id=cls.id,
                    time=datetime.now().strftime("%I:%M %p"),
                    marked_at=datetime.utcnow()
                )
                db.add(new_attendance)

        current_date += timedelta(days=1)
    
    # Update leave application
    leave.status = "approved"
    leave.batch_admin_id = teacher.id
    leave.admin_remarks = request.admin_remarks
    leave.approved_dates = ",".join(approved_dates)
    leave.processed_at = datetime.utcnow()
    leave.admin_notified = False  # Will notify super admin
    
    # Create notification for super admin with full details
    branch_name = ""
    if student.branch:
        branch_name = student.branch.name
    cert_info = " 📎 Certificate attached." if leave.certificate_path else ""
    admin_notification = Notification(
        title="✅ Leave Approved",
        message=(
            f"Batch Admin {teacher.name} approved leave for {student.name} ({student.college_id.upper()}).\n"
            f"📍 {branch_name} | {student.study_year} | Section {student.section}\n"
            f"📅 {leave.start_date} to {leave.end_date} ({len(approved_dates)} day(s))\n"
            f"📝 Reason: {leave.reason}\n"
            f"✅ Attendance granted for {len(approved_dates)} day(s).{cert_info}"
        ),
        target_type="admin",
        sender_type="batch_admin"
    )
    db.add(admin_notification)

    # Create notification for student
    student_notification = Notification(
        title="Leave Approved",
        message=f"Your leave application from {leave.start_date} to {leave.end_date} has been approved.",
        target_type="students",
        target_student_id=student.id,
        sender_type="batch_admin"
    )
    db.add(student_notification)
    
    db.commit()
    
    return {
        "status": "success",
        "message": f"Leave approved. Marked for {len(approved_dates)} days.",
        "dates_marked": approved_dates
    }


@router.post("/leave/{leave_id}/reject")
async def reject_leave(
    leave_id: int,
    request: LeaveActionRequest,
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Batch admin rejects a leave application."""
    from app.models.schemas import LeaveApplication
    
    # Get teacher
    teacher = get_teacher_from_token(db, token)
    
    if not teacher:
        raise HTTPException(status_code=404, detail="Token not found")
    
    if not teacher or not teacher.is_batch_admin:
        raise HTTPException(status_code=403, detail="Only batch admins can reject leaves")
    
    # Get leave application
    leave = db.query(LeaveApplication).filter(LeaveApplication.id == leave_id).first()
    
    if not leave:
        raise HTTPException(status_code=404, detail="Leave application not found")
    
    # Get student and verify batch
    student = db.query(Student).filter(Student.id == leave.student_id).first()
    
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    
    # Verify batch admin authority
    if student.study_year != teacher.batch_admin_year or student.section != teacher.batch_admin_section:
        raise HTTPException(
            status_code=403, 
            detail="You can only reject leaves for your assigned batch"
        )
    
    if leave.status != "pending":
        raise HTTPException(status_code=400, detail=f"Leave is already {leave.status}")
    
    # Mark leave as rejected (keep in DB for stats tracking)
    leave.status = "rejected"
    leave.batch_admin_id = teacher.id
    leave.admin_remarks = request.admin_remarks or "Rejected by batch admin"
    leave.processed_at = datetime.utcnow()
    
    # Clean up any uploaded certificate file
    if leave.certificate_path:
        import os
        cert_path = leave.certificate_path
        if os.path.exists(cert_path):
            try:
                os.remove(cert_path)
            except Exception:
                pass
    
    db.commit()
    
    return {
        "status": "success",
        "message": f"Leave application from {student.name} rejected"
    }


@router.get("/leave-requests")
async def get_leave_requests(
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Get pending leave requests for batch admin's assigned batch."""
    from app.models.schemas import LeaveApplication
    
    # Get teacher
    teacher = get_teacher_from_token(db, token)
    
    if not teacher:
        raise HTTPException(status_code=404, detail="Token not found")
    
    if not teacher or not teacher.is_batch_admin:
        return {"status": "success", "requests": []}
    
    # Get all pending leaves for this batch
    leaves = db.query(LeaveApplication, Student).join(
        Student, LeaveApplication.student_id == Student.id
    ).filter(
        Student.study_year == teacher.batch_admin_year,
        Student.section == teacher.batch_admin_section,
        LeaveApplication.status == "pending"
    ).order_by(LeaveApplication.created_at.desc()).all()
    
    # Filter by branch if batch admin has a branch assignment
    if teacher.batch_admin_branch_id:
        leaves = [(l, s) for l, s in leaves if s.branch_id == teacher.batch_admin_branch_id]
    
    requests = []
    for leave, student in leaves:
        requests.append({
            "id": leave.id,
            "student_id": student.id,
            "student_name": student.name,
            "student_college_id": student.college_id,
            "reason": leave.reason,
            "start_date": leave.start_date,
            "end_date": leave.end_date,
            "certificate_path": leave.certificate_path,
            "created_at": leave.created_at.isoformat() if leave.created_at else None,
            "status": leave.status
        })
    
    return {
        "status": "success",
        "requests": requests
    }


@router.get("/leave-certificate/{leave_id}")
async def get_leave_certificate(
    leave_id: int,
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Serve the certificate file for a leave application."""
    from app.models.schemas import LeaveApplication
    from fastapi.responses import FileResponse
    
    teacher = get_teacher_from_token(db, token)
    if not teacher or not teacher.is_batch_admin:
        raise HTTPException(status_code=403, detail="Only batch admins can view certificates")
    
    leave = db.query(LeaveApplication).filter(LeaveApplication.id == leave_id).first()
    if not leave:
        raise HTTPException(status_code=404, detail="Leave application not found")
    
    if not leave.certificate_path:
        raise HTTPException(status_code=404, detail="No certificate attached")
    
    import os
    if not os.path.exists(leave.certificate_path):
        raise HTTPException(status_code=404, detail="Certificate file not found on disk")
    
    return FileResponse(leave.certificate_path)


@router.get("/notifications/{teacher_id}")
async def get_teacher_notifications(
    teacher_id: int,
    db: Session = Depends(get_db),
    token: str = Depends(validate_token)
):
    """Get notifications for a teacher."""
    # Check if Admin
    if token == "ADMIN":
        pass # Admin allowed
    else:
        # Check if Teacher
        requesting_teacher = get_teacher_from_token(db, token)
        if not requesting_teacher:
             raise HTTPException(status_code=403, detail="Invalid token credentials")
        
        if requesting_teacher.id != teacher_id:
            raise HTTPException(status_code=403, detail="Cannot access another teacher's notifications")

    teacher = db.query(Teacher).filter(Teacher.id == teacher_id).first()
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher not found")
    
    # Get notifications targeted at teachers or "all", plus batch_admin-specific if applicable
    from sqlalchemy import or_, and_
    
    filters = [
        Notification.target_type == "all",
        Notification.target_type == "teachers",
    ]
    
    # If this teacher is a batch admin, also include batch_admin notifications for their section
    if teacher.is_batch_admin:
        filters.append(
            and_(
                Notification.target_type == "batch_admin",
                Notification.target_year == teacher.batch_admin_year,
                Notification.target_section == teacher.batch_admin_section,
            )
        )
    
    # Subquery: notification IDs this teacher has dismissed
    from app.models.schemas import DismissedNotification
    from datetime import timedelta
    
    # Auto-cleanup: delete notifications older than 30 days
    cutoff = datetime.utcnow() - timedelta(days=30)
    db.query(Notification).filter(Notification.created_at < cutoff).delete(synchronize_session=False)
    db.commit()
    
    dismissed_ids = db.query(DismissedNotification.notification_id).filter(
        DismissedNotification.teacher_id == teacher.id
    ).subquery()
    
    notifications = db.query(Notification).filter(
        or_(*filters),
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


@router.delete("/notifications/{teacher_id}/{notification_id}")
async def dismiss_teacher_notification(
    teacher_id: int,
    notification_id: int,
    db: Session = Depends(get_db),
    token: str = Depends(validate_token)
):
    """Dismiss a notification for this teacher only (does not affect other teachers)."""
    from app.models.schemas import DismissedNotification
    
    teacher = get_teacher_from_token(db, token)
    if not teacher or teacher.id != teacher_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    # Check if already dismissed
    existing = db.query(DismissedNotification).filter(
        DismissedNotification.teacher_id == teacher.id,
        DismissedNotification.notification_id == notification_id
    ).first()
    
    if not existing:
        dismissal = DismissedNotification(
            teacher_id=teacher.id,
            notification_id=notification_id
        )
        db.add(dismissal)
        db.commit()
    
    return {"status": "success", "message": "Notification dismissed"}

class PushTokenRequest(BaseModel):
    token: str


@router.put("/push-token")
async def update_push_token(
    request: PushTokenRequest,
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """
    Update teacher's Expo push token.
    """
    teacher = get_teacher_from_token(db, token)
    
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher not found")
        
    teacher.push_token = request.token
    db.commit()
    
    return {
        "status": "success", 
        "message": "Push token updated"
    }

# ==================== Assignment Management ====================

@router.get("/assignments")
async def get_teacher_assignments(
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Get all assignments created by the teacher."""
    from app.models.schemas import Assignment, Subject
    
    teacher = get_teacher_from_token(db, token)
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher not found")
        
    assignments = db.query(Assignment).filter(
        Assignment.teacher_id == teacher.id
    ).order_by(Assignment.created_at.desc()).all()
    
    # Enrich with subject name
    result = []
    for a in assignments:
        image_url = None
        if a.image_path:
            filename = os.path.basename(a.image_path)
            image_url = f"/storage/assignments/{filename}"
            
        result.append({
            "id": a.id,
            "title": a.title,
            "description": a.description,
            "due_date": a.due_date,
            "study_year": a.study_year,
            "section": a.section,
            "image_url": image_url,
            "created_at": a.created_at.isoformat(),
            "subject_id": a.subject_id,
            "subject_name": a.subject.name if a.subject else "Unknown Subject"
        })
        
    return {
        "status": "success",
        "assignments": result
    }

@router.post("/assignment")
async def create_assignment(
    token: str = Depends(validate_token),
    subject_id: int = Form(...),
    title: str = Form(...),
    description: Optional[str] = Form(None),
    study_year: str = Form(...),
    section: str = Form(...),
    due_date: Optional[str] = Form(None),
    image: UploadFile = File(None),
    db: Session = Depends(get_db)
):
    """Create a new assignment."""
    from app.models.schemas import Assignment
    
    teacher = get_teacher_from_token(db, token)
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher not found")
        
    # Handle image upload
    image_path = None
    if image:
        db_path = os.getenv("DB_PATH", "./database")
        assignments_dir = os.path.join(db_path, "assignments")
        os.makedirs(assignments_dir, exist_ok=True)
        
        file_ext = image.filename.split(".")[-1] if "." in (image.filename or "") else "jpg"
        filename = f"assign_{teacher.id}_{uuid.uuid4().hex[:8]}.{file_ext}"
        full_path = os.path.join(assignments_dir, filename)
        
        import shutil
        with open(full_path, "wb") as buffer:
            shutil.copyfileobj(image.file, buffer)
            
        image_path = full_path

    new_assignment = Assignment(
        teacher_id=teacher.id,
        subject_id=subject_id,
        title=title,
        description=description,
        study_year=study_year,
        section=section,
        due_date=due_date,
        image_path=image_path
    )
    
    db.add(new_assignment)
    db.commit()
    db.refresh(new_assignment)
    
    # Notify students via Push Notification
    try:
        from app.utils.notifications import send_push_notifications
        from app.models.schemas import Student
        
        # dynamic targeting
        students = db.query(Student).filter(
            Student.study_year == study_year,
            Student.section == section
        ).all()
        
        tokens = [s.push_token for s in students if s.push_token]
        if tokens:
            send_push_notifications(
                tokens,
                title=f"New Assignment: {title}",
                message=f"Due: {due_date}" if due_date else "Check details in app.",
                data={"type": "assignment", "id": new_assignment.id}
            )
    except Exception as e:
        print(f"Failed to send assignment push notification: {e}")

    return {
        "status": "success",
        "message": "Assignment created successfully",
        "assignment_id": new_assignment.id
    }

@router.delete("/assignment/{assignment_id}")
async def delete_assignment(
    assignment_id: int,
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Delete an assignment."""
    from app.models.schemas import Assignment
    
    teacher = get_teacher_from_token(db, token)
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher not found")
        
    assignment = db.query(Assignment).filter(
        Assignment.id == assignment_id,
        Assignment.teacher_id == teacher.id
    ).first()
    
    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment not found")
        
    # Delete image file
    if assignment.image_path and os.path.exists(assignment.image_path):
        try:
            os.remove(assignment.image_path)
        except:
            pass
            
    db.delete(assignment)
    db.commit()
    
    return {
        "status": "success",
        "message": "Assignment deleted"
    }

# ==================== Marks Management ====================

@router.get("/marks/students")
async def get_students_for_marks_v2(
    subject_id: int,
    study_year: str,
    exam_type: str,
    section: Optional[str] = None,
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Get students list for a class with existing marks, filtered by teacher's assigned subject."""
    teacher = get_teacher_from_token(db, token)
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher not found")
    
    # Get the subject to know its branch_id and section
    subject = db.query(Subject).filter(Subject.id == subject_id).first()
    if not subject:
        raise HTTPException(status_code=404, detail="Subject not found")
    
    # 1. Get Students — filter by study_year, branch, and section
    query = db.query(Student).filter(Student.study_year == study_year)
    
    # Filter by branch if the subject has one
    if subject.branch_id:
        query = query.filter(Student.branch_id == subject.branch_id)
    
    # Filter by section: use the subject's section (set by admin)
    subject_section = subject.section
    if subject_section and subject_section not in ("", "null", "None", "none"):
        query = query.filter(Student.section == subject_section)
    elif section and section not in ("", "null", "None", "none"):
        query = query.filter(Student.section == section)
        
    students = query.order_by(Student.roll_number).all()
    
    # 2. Get Existing Marks
    marks_query = db.query(Marks).filter(
        Marks.subject_id == subject_id,
        Marks.exam_type == exam_type,
        Marks.study_year == study_year
    )
    existing_marks = marks_query.all()
    marks_map = {m.student_id: m.marks for m in existing_marks}
    
    result = []
    for s in students:
        result.append({
            "id": s.id,
            "name": s.name,
            "college_id": s.college_id,
            "marks": marks_map.get(s.id, "")
        })
        
    return {
        "status": "success",
        "students": result
    }

class MarksSubmission(BaseModel):
    subject_id: int
    exam_type: str
    study_year: str
    section: str
    max_marks: float
    marks: List[dict] # {student_id: int, marks: float}

@router.post("/marks")
async def submit_marks(
    submission: MarksSubmission,
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Submit or update marks."""
    from app.models.schemas import Marks
    
    teacher = get_teacher_from_token(db, token)
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher not found")
        
    processed_count = 0
    
    for item in submission.marks:
        student_id = item.get('student_id')
        score = item.get('marks')
        
        if score is None or score == "":
            continue
            
        # Check if exists
        existing = db.query(Marks).filter(
            Marks.student_id == student_id,
            Marks.subject_id == submission.subject_id,
            Marks.exam_type == submission.exam_type
        ).first()
        
        if existing:
            existing.marks = float(score)
            existing.max_marks = submission.max_marks
            existing.teacher_id = teacher.id # Update teacher if changed
        else:
            new_mark = Marks(
                student_id=student_id,
                subject_id=submission.subject_id,
                teacher_id=teacher.id,
                exam_type=submission.exam_type,
                marks=float(score),
                max_marks=submission.max_marks,
                study_year=submission.study_year,
                section=submission.section
            )
            db.add(new_mark)
            
        processed_count += 1
        
    db.commit()
    
    return {
        "status": "success",
        "message": f"Successfully saved marks for {processed_count} students"
    }


@router.get("/my-subjects")
async def get_my_subjects(
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """Get all subjects assigned to the authenticated teacher, plus available sections/years."""
    teacher = get_teacher_from_token(db, token)
    if not teacher:
        raise HTTPException(status_code=404, detail="Teacher not found")
    
    # Get subjects via SubjectTeacher join
    subjects = db.query(Subject).join(
        SubjectTeacher, SubjectTeacher.subject_id == Subject.id
    ).filter(
        SubjectTeacher.teacher_id == teacher.id
    ).all()
    
    # Build unique sections, years, and branches from the subjects
    sections = sorted(set(s.section for s in subjects if s.section))
    years = sorted(set(s.study_year for s in subjects if s.study_year))
    
    # Get branch details for subjects that have branch_id
    branch_ids = set(s.branch_id for s in subjects if s.branch_id)
    branches = []
    if branch_ids:
        branch_objs = db.query(Branch).filter(Branch.id.in_(branch_ids)).all()
        branches = [{"id": b.id, "name": b.name, "code": b.code} for b in branch_objs]
    
    return {
        "status": "success",
        "subjects": [
            {
                "id": s.id,
                "name": s.name,
                "code": s.code,
                "study_year": s.study_year,
                "section": s.section,
                "branch_id": s.branch_id
            } for s in subjects
        ],
        "sections": sections,
        "years": years,
        "branches": branches
    }
