@echo off
REM Student Attendance System - Start Script
REM This script starts the FastAPI web server

echo =====================================
echo Student Attendance System
echo =====================================
echo.

REM Check if virtual environment exists
if exist "venv\Scripts\activate.bat" (
    echo Activating virtual environment...
    call venv\Scripts\activate.bat
)

echo Starting FastAPI server...
echo.
echo Server will be available at:
echo   - Main App: http://localhost:8000
echo   - API Docs: http://localhost:8000/docs
echo.
echo Press Ctrl+C to stop the server
echo.

REM Start the FastAPI server with auto-reload
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

pause
