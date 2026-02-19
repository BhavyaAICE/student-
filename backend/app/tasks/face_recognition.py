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
def process_attendance_scan(self, image_path: str, period: str, date: str, section: str = None, study_year: str = None, branch_id: int = None):
    """
    Background task to process attendance from group photo.
    
    This task uses the existing DeepFace logic with ArcFace + RetinaFace
    configuration preserved exactly from the original implementation.
    
    Args:
        image_path: Path to the temporary class photo
        period: Class period (e.g., "Math", "Period 1")
        date: Date in YYYY-MM-DD format
        section: Optional section filter (e.g., "A", "B")
        study_year: Optional year filter (e.g., "2024", "1st Year")
        branch_id: Optional branch filter
        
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
        
        # OPTIMIZATION: Query already-marked students for this period/date
        already_marked_rolls = set()
        db = SessionLocal()
        try:
            # Get or create class session first to check existing attendance
            class_session = db.query(Class).filter(
                Class.period == period, 
                Class.date == date
            ).first()
            
            if class_session:
                # Get all students already marked for this class (using college_id)
                marked_students = db.query(Student.college_id).join(
                    Attendance, Attendance.student_id == Student.id
                ).filter(
                    Attendance.class_id == class_session.id
                ).all()
                
                already_marked_rolls = {cid for (cid,) in marked_students}
                
                if already_marked_rolls:
                    print(f"⏭️  Pre-filtering: {len(already_marked_rolls)} students already marked")
        finally:
            db.close()
        
        if section or study_year or branch_id:
            # Create temporary directory for filtered student images
            temp_db_path = tempfile.mkdtemp(prefix="filtered_db_")
            
            # Query database for students matching filters
            db = SessionLocal()
            try:
                query = db.query(Student)
                
                if section:
                    query = query.filter(Student.section == section)
                if study_year:
                    query = query.filter(Student.study_year == study_year)
                if branch_id:
                    query = query.filter(Student.branch_id == branch_id)
                
                filtered_students = query.all()
                
                print(f"Filtering: branch={branch_id}, section={section}, year={study_year}")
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
        
        # Use existing DeepFace logic with filtered database and already-marked students
        # Configuration preserved: ArcFace model, RetinaFace detector, 0.62 threshold, 0.05 gap
        matches = face_lib.recognize_faces_in_group(image_path, db_path, already_marked_rolls)
        
        self.update_state(state='PROCESSING', meta={'status': f'Found {len(matches)} matches, marking attendance...'})
        
        marked_students = []
        duplicate_count = 0
        
        # Use sync connection for database operations to fetch student details
        with get_sync_db_connection() as db:
            for match in matches:
                # Parse student info from filename
                # Images are saved as collegeId_uuid.ext (e.g., 24cs008_a1b2c3d4.jpg)
                identity_path = match['identity']
                basename = os.path.basename(identity_path)
                name_without_ext = os.path.splitext(basename)[0]
                
                # Extract college_id (part before first underscore)
                parts = name_without_ext.split('_')
                college_id = parts[0] if parts else name_without_ext
                
                if not college_id:
                    print(f"Warning: Could not parse college_id from {identity_path}")
                    continue
                
                # Find student in database by college_id
                student = db.query(Student).filter(Student.college_id == college_id).first()
                
                # Fallback: try roll_number for legacy images (Roll_Name_ID.jpg format)
                if not student:
                    roll, name = parse_filename(identity_path)
                    if roll:
                        student = db.query(Student).filter(Student.roll_number == roll).first()
                
                if not student:
                    print(f"Warning: Student with college_id '{college_id}' not found in database")
                    continue
                
                marked_students.append({
                    "id": student.id,
                    "name": student.name,
                    "roll_number": student.roll_number,
                    "college_id": student.college_id,
                    "section": student.section,
                    "study_year": student.study_year,
                    "distance": match.get('distance', 0)
                })
        
        # Cleanup temporary files and caches
        face_lib.clear_all_caches(settings.DB_PATH)
        if temp_db_path and os.path.exists(temp_db_path):
            shutil.rmtree(temp_db_path)
        if os.path.exists(image_path):
            os.remove(image_path)
        
        return {
            "status": "success",
            "total_faces_detected": len(matches),
            "found_students": marked_students,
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
