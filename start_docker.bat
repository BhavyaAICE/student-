@echo off
REM Student Attendance System - Docker Start Script
REM This script starts all services using Docker Compose

echo =====================================
echo Student Attendance System - Docker
echo =====================================
echo.

echo Starting all services with Docker Compose...
echo.
echo This will start:
echo   - PostgreSQL Database
echo   - Redis Cache/Queue
echo   - FastAPI Web Server
echo   - Celery Worker
echo.

REM Start all services in detached mode
docker-compose up -d

if %ERRORLEVEL% EQU 0 (
    echo.
    echo =====================================
    echo All services started successfully!
    echo =====================================
    echo.
    echo Application is available at:
    echo   - Main App: http://localhost:8000
    echo   - API Docs: http://localhost:8000/docs
    echo.
    echo To view logs:
    echo   docker-compose logs -f
    echo.
    echo To stop all services:
    echo   docker-compose down
    echo.
) else (
    echo.
    echo Error starting services!
    echo Please check Docker Desktop is running.
    echo.
)

pause
