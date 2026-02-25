"""Student registration routes for face recognition."""
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.orm import Session
from app.dependencies import validate_token
from app.database import get_db
from app.models.schemas import Student
from app.utils.helpers import save_base64_image
from app.config import settings
from pydantic import BaseModel
from datetime import datetime
import os

router = APIRouter()

class StudentRegistrationRequest(BaseModel):
    """Request model for student registration."""
    name: str
    roll_no: str
    college_id: str
    section: str
    study_year: str   # "1st Year", "2nd Year", etc.
    batch_year: str   # "2024", "2025", etc.
    image: str  # Base64

class StudentRegistrationResponse(BaseModel):
    """Response model for registration."""
    status: str
    message: str
    student: dict = None

@router.post("/", response_model=StudentRegistrationResponse)
async def register_student(
    request: StudentRegistrationRequest,
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """
    Register a new student with face image.
    Uses Synchronous SQLAlchemy ORM.
    """
    try:
        # Check if exists by college_id (unique identifier)
        existing = db.query(Student).filter(Student.college_id == request.college_id).first()
        if existing:
            raise HTTPException(status_code=400, detail=f"Student with college ID {request.college_id} already registered")
        
        # Save Student Image - use college_id as primary in filename
        filename = f"{request.college_id}_{request.name}_{request.roll_no}.jpg".replace(" ", "_")
        image_path = os.path.join(settings.DB_PATH, filename)
        save_base64_image(request.image, image_path)
        
        # Compute face embedding for fast attendance matching
        face_embedding_json = None
        try:
            from deepface import DeepFace
            import json
            embedding_objs = DeepFace.represent(
                img_path=image_path,
                model_name="ArcFace",
                detector_backend="retinaface",
                enforce_detection=False
            )
            if embedding_objs:
                face_embedding_json = json.dumps(embedding_objs[0]["embedding"])
                print(f"✅ Embedding computed for {request.college_id}")
        except Exception as emb_err:
            print(f"⚠️ Embedding computation failed for {request.college_id}: {emb_err}")
        
        new_student = Student(
            roll_number=request.roll_no,
            name=request.name,
            college_id=request.college_id,
            section=request.section,
            study_year=request.study_year,
            batch_year=request.batch_year,
            image_path=image_path,
            face_embedding=face_embedding_json,
            registration_date=datetime.utcnow()
        )
        
        db.add(new_student)
        db.commit()
        db.refresh(new_student)
        
        return StudentRegistrationResponse(
            status="success",
            message=f"Student {request.name} registered!",
            student={
                "id": new_student.id,
                "name": new_student.name,
                "roll_number": new_student.roll_number,
                "date": new_student.registration_date.strftime("%Y-%m-%d")
            }
        )
        
    except Exception as e:
        print(f"Registration Error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/list")
async def list_students(
    section: str = None,
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """
    List registered students. Supports section filtering.
    """
    query = db.query(Student)
    
    if section:
        query = query.filter(Student.section == section)
        
    students = query.order_by(Student.registration_date.desc()).limit(100).all()
    
    return {
        "status": "success",
        "students": [
            {
                "id": s.id, 
                "name": s.name, 
                "roll_number": s.roll_number,
                "registration_date": s.registration_date.isoformat()
            } 
            for s in students
        ]
    }

@router.get("/search")
async def search_students(
    query: str,
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """
    Search students by name or roll number.
    """
    students = db.query(Student).filter(
        (Student.name.ilike(f"%{query}%")) | 
        (Student.roll_number.ilike(f"%{query}%")) |
        (Student.college_id.ilike(f"%{query}%"))
    ).limit(10).all()
    
    return {
        "status": "success",
        "students": [
            {
                "id": s.id, 
                "name": s.name, 
                "roll_number": s.roll_number,
                "section": s.section,
                "study_year": s.study_year,
                "batch_year": s.batch_year,
                "registration_date": s.registration_date.isoformat()
            } 
            for s in students
        ]
    }

@router.delete("/{student_id}")
async def delete_student(
    student_id: int,
    token: str = Depends(validate_token),
    db: Session = Depends(get_db)
):
    """
    Delete a student record and their associated image.
    """
    try:
        # Find student
        student = db.query(Student).filter(Student.id == student_id).first()
        if not student:
            raise HTTPException(status_code=404, detail="Student not found")

        # Delete image file
        if student.image_path and os.path.exists(student.image_path):
            try:
                os.remove(student.image_path)
            except Exception as e:
                print(f"Error deleting image file: {e}")
                # Continue with db deletion even if file delete fails
        
        # Delete from database
        db.delete(student)
        db.commit()
        
        return {
            "status": "success", 
            "message": f"Student {student.name} deleted successfully"
        }
        
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))
