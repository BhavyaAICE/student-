"""Attendance scanning routes."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from celery.result import AsyncResult
from pydantic import BaseModel
from datetime import datetime
import uuid
import os

from app.dependencies import validate_token
from app.database import get_db
from app.tasks.face_recognition import process_attendance_scan
from app.utils.helpers import save_base64_image
from app.config import settings
from app.models.schemas import Attendance, Student, Class

router = APIRouter()

class AttendanceScanRequest(BaseModel):
    image: str
    period: str
    date: str = None
    section: str = None  # Filter by section
    year: str = None     # Filter by year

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
    Note: Requires Celery worker to be running.
    """
    try:
        task_id = str(uuid.uuid4())
        temp_path = os.path.join(settings.TEMP_PATH, f"{task_id}.jpg")
        save_base64_image(request.image, temp_path)
        
        date = request.date or datetime.now().strftime('%Y-%m-%d')
        
        # Dispatch to Celery
        task = process_attendance_scan.delay(
            image_path=temp_path,
            period=request.period,
            date=date,
            section=request.section,
            year=request.year
        )
        
        return AttendanceScanResponse(
            status="processing",
            task_id=task.id,
            message="Scan started. Poll for status."
        )
    except Exception as e:
        # Fallback if Celery is not running/configured is handled by exception
        # But in local dev without celery, this might just hang or error out.
        print(f"Celery Error: {e}")
        raise HTTPException(status_code=500, detail="Background task failed. Is the worker running?")

@router.get("/status/{task_id}", response_model=TaskStatusResponse)
async def get_task_status(task_id: str):
    """Check task status."""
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
