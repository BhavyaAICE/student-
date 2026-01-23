"""Celery worker for background face recognition tasks."""
from celery import Celery
from app.utils import face_lib
from app.utils.helpers import parse_filename
from app.database import get_sync_db_connection
from app.config import settings
from datetime import datetime
import os

# Initialize Celery app
celery_app = Celery(
    "attendance_worker",
    broker=settings.CELERY_BROKER_URL,
    backend=settings.CELERY_RESULT_BACKEND
)

# Celery configuration
celery_app.conf.update(
    task_serializer='json',
    accept_content=['json'],
    result_serializer='json',
    timezone='UTC',
    enable_utc=True,
    task_track_started=True,
    task_time_limit=300,  # 5 minutes max per task
    result_expires=3600,  # Results expire after 1 hour
)


@celery_app.task(bind=True, name="process_attendance_scan")
def process_attendance_scan(self, image_path: str, period: str, date: str, section: str = None, year: str = None):
    """
    Background task to process attendance from group photo.
    
    This task uses the existing DeepFace logic with ArcFace + RetinaFace
    configuration preserved exactly from the original implementation.
    
    Args:
        image_path: Path to the temporary class photo
        period: Class period (e.g., "Math", "Period 1")
        date: Date in YYYY-MM-DD format
        section: Optional section filter (e.g., "A", "B")
        year: Optional year filter (e.g., "2024", "1st Year")
        
    Returns:
        dict: Results containing total faces found and students marked
    """
    import tempfile
    import shutil
    from sqlalchemy.orm import Session
    from app.models.schemas import Student, Class, Attendance
    from app.database import SessionLocal
    
    temp_db_path = None
    
    try:
        # Update task state to show progress
        self.update_state(state='PROCESSING', meta={'status': 'Analyzing faces...'})
        
        # If section or year filters are provided, create a filtered temporary database
        db_path = settings.DB_PATH
        
        if section or year:
            # Create temporary directory for filtered student images
            temp_db_path = tempfile.mkdtemp(prefix="filtered_db_")
            
            # Query database for students matching filters
            db = SessionLocal()
            try:
                query = db.query(Student)
                
                if section:
                    query = query.filter(Student.section == section)
                if year:
                    query = query.filter(Student.year == year)
                
                filtered_students = query.all()
                
                print(f"Filtering: section={section}, year={year}")
                print(f"Found {len(filtered_students)} students matching criteria")
                
                # Copy/symlink filtered student images to temp directory
                for student in filtered_students:
                    if os.path.exists(student.image_path):
                        dest_path = os.path.join(temp_db_path, os.path.basename(student.image_path))
                        # Use copy instead of symlink for Windows compatibility
                        shutil.copy2(student.image_path, dest_path)
                
                db_path = temp_db_path
                
            finally:
                db.close()
        
        # Use existing DeepFace logic with filtered database
        # Configuration preserved: ArcFace model, RetinaFace detector, 0.62 threshold, 0.05 gap
        matches = face_lib.recognize_faces_in_group(image_path, db_path)
        
        self.update_state(state='PROCESSING', meta={'status': f'Found {len(matches)} matches, marking attendance...'})
        
        marked_students = []
        duplicate_count = 0
        
        # Use sync connection for database operations
        # Use sync connection for database operations
        with get_sync_db_connection() as db:
            # Get or create class session
            class_session = db.query(Class).filter(
                Class.period == period, 
                Class.date == date
            ).first()
            
            if not class_session:
                class_session = Class(period=period, date=date)
                db.add(class_session)
                db.commit()
                db.refresh(class_session)
            
            class_id = class_session.id
            
            for match in matches:
                # Parse student info from filename (Roll_Name_ID.jpg format)
                identity_path = match['identity']
                roll, name = parse_filename(identity_path)
                
                if not roll:
                    print(f"Warning: Could not parse roll number from {identity_path}")
                    continue
                
                # Find student in database
                student = db.query(Student).filter(Student.roll_number == roll).first()
                
                if not student:
                    print(f"Warning: Student with roll {roll} not found in database")
                    continue
                
                # Check if already marked (database constraint prevents duplicates)
                existing = db.query(Attendance).filter(
                    Attendance.student_id == student.id,
                    Attendance.class_id == class_id
                ).first()
                
                if existing:
                    duplicate_count += 1
                    continue
                
                # Mark attendance
                new_attendance = Attendance(
                    student_id=student.id,
                    class_id=class_id,
                    time=datetime.now().strftime('%H:%M:%S')
                )
                db.add(new_attendance)
                
                marked_students.append({
                    "name": name,
                    "roll": roll,
                    "section": student.section,
                    "year": student.year,
                    "distance": match.get('distance', 0)
                })
            
            # Commit all attendance records
            db.commit()
        
        # Cleanup temporary files and caches
        face_lib.clear_all_caches(settings.DB_PATH)
        if temp_db_path and os.path.exists(temp_db_path):
            shutil.rmtree(temp_db_path)
        if os.path.exists(image_path):
            os.remove(image_path)
        
        return {
            "status": "success",
            "total_faces_detected": len(matches),
            "marked_count": len(marked_students),
            "duplicate_count": duplicate_count,
            "students": marked_students,
            "period": period,
            "date": date
        }
        
    except Exception as e:
        print(f"Error in process_attendance_scan: {str(e)}")
        
        # Cleanup on error
        if temp_db_path and os.path.exists(temp_db_path):
            shutil.rmtree(temp_db_path)
        if os.path.exists(image_path):
            os.remove(image_path)
        
        raise self.retry(exc=e, countdown=5, max_retries=2)
