
from app.tasks.face_recognition import celery_app

# This file serves as the entry point for the Celery worker
# Command: celery -A app.celery_worker worker --loglevel=info
