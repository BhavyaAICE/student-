@echo off
title Student Attendance System - Backend Server & Expo
color 0A

echo.
echo  ╔══════════════════════════════════════════════════════════════════╗
echo  ║                                                                  ║
echo  ║   ███████╗████████╗██╗   ██╗██████╗ ███████╗███╗   ██╗████████╗  ║
echo  ║   ██╔════╝╚══██╔══╝██║   ██║██╔══██╗██╔════╝████╗  ██║╚══██╔══╝  ║
echo  ║   ███████╗   ██║   ██║   ██║██║  ██║█████╗  ██╔██╗ ██║   ██║     ║
echo  ║   ╚════██║   ██║   ██║   ██║██║  ██║██╔══╝  ██║╚██╗██║   ██║     ║
echo  ║   ███████║   ██║   ╚██████╔╝██████╔╝███████╗██║ ╚████║   ██║     ║
echo  ║   ╚══════╝   ╚═╝    ╚═════╝ ╚═════╝ ╚══════╝╚═╝  ╚═══╝   ╚═╝     ║
echo  ║                                                                  ║
echo  ║          ATTENDANCE SYSTEM - Face Recognition + Mobile          ║
echo  ╚══════════════════════════════════════════════════════════════════╝
echo.

:: Get the directory where this batch file is located
cd /d "%~dp0"

:: Check if virtual environment exists
if not exist "venv\Scripts\python.exe" (
    echo [ERROR] Virtual environment not found!
    echo Please run: python -m venv venv ^& venv\Scripts\pip install -r requirements.txt
    pause
    exit /b 1
)

:: Get local IP address for phone access
echo  Finding your network IP address...
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4 Address"') do (
    set IP=%%a
    goto :found_ip
)
:found_ip
:: Trim leading space
set IP=%IP:~1%

echo.
echo  ╔══════════════════════════════════════════════════════════════════╗
echo  ║                        SYSTEM INFORMATION                        ║
echo  ╠══════════════════════════════════════════════════════════════════╣
echo  ║                                                                  ║
echo  ║  📱 MOBILE DEVELOPMENT (Expo Go):                                ║
echo  ║     Scan the QR code below to preview/test changes instantly     ║
echo  ║                                                                  ║
echo  ║  🖥️  BACKEND API:                                                ║
echo  ║     http://%IP%:8000                                       ║
echo  ║                                                                  ║
echo  ╚══════════════════════════════════════════════════════════════════╝
echo.

:: Free port 8000 if already in use
echo  Checking port 8000...
for /f "tokens=5" %%a in ('netstat -ano 2^>nul ^| findstr ":8000" ^| findstr "LISTENING"') do (
    echo  Stopping existing process on port 8000...
    taskkill /F /PID %%a 2>nul
    timeout /t 2 /nobreak >nul
)

:: Start Celery worker in a separate minimized window
echo  [1/3] Starting Celery Worker (Face Recognition)...
cd backend
start /min "Celery Worker" cmd /k "..\venv\Scripts\python.exe -m celery -A app.celery_worker worker --loglevel=info --pool=solo"

:: Give Celery a moment to start
timeout /t 2 /nobreak >nul

:: Start the FastAPI server in a separate window
echo  [2/3] Starting FastAPI Server (Port 8000)...
start "FastAPI Server" cmd /k "..\venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload"
cd ..

:: Start Expo for QR code generation
echo  [3/3] Starting Expo Dev Server (QR Code)...
echo.
echo       Backend is running in a new window.
echo       Expo QR code will appear below for development updates.
echo.
cd mobile
call npx expo start --clear --host lan --port 19000

pause
