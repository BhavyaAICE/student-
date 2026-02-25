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
def process_attendance_scan(self, image_path: str, period: str, date: str, section: str = None, study_year: str = None, branch_id: int = None, batch: str = None):
    """
    Background task to process attendance from group photo.
    
    Uses pre-computed embeddings when available (fast path),
    falls back to DeepFace.find() image scanning (slow path).
    """
    import tempfile
    import shutil
    from app.models.schemas import Student, Class, Attendance
    from app.database import SessionLocal
    
    temp_db_path = None
    
    try:
        self.update_state(state='PROCESSING', meta={'status': 'Loading embeddings...'})
        
        # ── Step 1: Try FAST path (pre-computed embeddings) ──
        db = SessionLocal()
        try:
            query = db.query(Student).filter(Student.face_embedding.isnot(None))
            if section:
                query = query.filter(Student.section == section)
            if study_year:
                query = query.filter(Student.study_year == study_year)
            if branch_id:
                query = query.filter(Student.branch_id == branch_id)
            if batch and batch.lower() != 'all':
                query = query.filter(Student.batch == batch)
            
            students_with_embeddings = query.all()
            
            # Also get already-marked students for this period/date
            already_marked_rolls = set()
            class_session = db.query(Class).filter(
                Class.period == period, 
                Class.date == date
            ).first()
            if class_session:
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
        
        use_fast_path = len(students_with_embeddings) > 0
        print(f"   Students with embeddings: {len(students_with_embeddings)} → {'FAST path' if use_fast_path else 'SLOW fallback'}")

        self.update_state(state='PROCESSING', meta={'status': 'Analyzing faces...'})

        if use_fast_path:
            # ── FAST PATH: pre-computed embeddings ──
            student_embeddings = [
                {
                    'college_id': s.college_id,
                    'student_id': s.id,
                    'embedding': s.face_embedding
                }
                for s in students_with_embeddings
            ]
            
            matches = face_lib.recognize_faces_with_embeddings(
                image_path, student_embeddings, already_marked_rolls
            )

            marked_students = []
            db = SessionLocal()
            try:
                for match in matches:
                    student = db.query(Student).filter(Student.id == match['student_id']).first()
                    if student:
                        marked_students.append({
                            "id": student.id,
                            "name": student.name,
                            "roll_number": student.roll_number,
                            "college_id": student.college_id,
                            "section": student.section,
                            "study_year": student.study_year,
                            "distance": match.get('distance', 0)
                        })
            finally:
                db.close()

        else:
            # ── SLOW FALLBACK: old DeepFace.find() with image copying ──
            db_path = settings.DB_PATH
            
            if section or study_year or branch_id or batch:
                temp_db_path = tempfile.mkdtemp(prefix="filtered_db_")
                db = SessionLocal()
                try:
                    q = db.query(Student)
                    if section:
                        q = q.filter(Student.section == section)
                    if study_year:
                        q = q.filter(Student.study_year == study_year)
                    if branch_id:
                        q = q.filter(Student.branch_id == branch_id)
                    if batch and batch.lower() != 'all':
                        q = q.filter(Student.batch == batch)
                    filtered_students = q.all()
                    print(f"Found {len(filtered_students)} students matching criteria")
                    for student in filtered_students:
                        if os.path.exists(student.image_path):
                            dest_path = os.path.join(temp_db_path, os.path.basename(student.image_path))
                            shutil.copy2(student.image_path, dest_path)
                    db_path = temp_db_path
                finally:
                    db.close()
            
            matches = face_lib.recognize_faces_in_group(image_path, db_path, already_marked_rolls)
            
            self.update_state(state='PROCESSING', meta={'status': f'Found {len(matches)} matches, marking attendance...'})
            
            marked_students = []
            from app.utils.helpers import parse_filename
            
            with get_sync_db_connection() as db:
                for match in matches:
                    identity_path = match['identity']
                    basename = os.path.basename(identity_path)
                    name_without_ext = os.path.splitext(basename)[0]
                    parts = name_without_ext.split('_')
                    college_id = parts[0] if parts else name_without_ext
                    
                    if not college_id:
                        print(f"Warning: Could not parse college_id from {identity_path}")
                        continue
                    
                    student = db.query(Student).filter(Student.college_id == college_id).first()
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
            "total_faces_detected": len(marked_students),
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
