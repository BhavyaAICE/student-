@echo off
REM Student Attendance System - Celery Worker Script
REM This script starts the Celery worker for background tasks

echo =====================================
echo Celery Worker for Background Tasks
echo =====================================
echo.

REM Check if virtual environment exists
if exist "venv\Scripts\activate.bat" (
    echo Activating virtual environment...
    call venv\Scripts\activate.bat
)

echo Starting Celery worker...
echo.
echo This handles background tasks like:
echo   - Face recognition processing
echo   - Attendance report generation
echo   - Image processing
echo.
echo Press Ctrl+C to stop the worker
echo.

REM Start Celery worker with solo pool (required for Windows)
venv\Scripts\celery.exe -A app.celery_worker worker --loglevel=info --pool=solo

pause
