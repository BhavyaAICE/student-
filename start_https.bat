@echo off
setlocal
set "PROJECT_ROOT=%~dp0"
cd /d "%PROJECT_ROOT%"

echo ===================================================
echo   STARTING FULL SECURE SYSTEM (HTTPS) FOR MOBILE
echo ===================================================
echo.

REM Get Local IP Address
for /f "tokens=14" %%a in ('ipconfig ^| findstr "IPv4 Address"') do set IP_ADDRESS=%%a
REM If multiple IPs, this might grab the last one. Simple fallback.
if "%IP_ADDRESS%"=="" set IP_ADDRESS=127.0.0.1

echo [INFO] Detected Local IP: %IP_ADDRESS%

echo.
echo 1. Stopping old processes...
taskkill /F /IM uvicorn.exe >nul 2>&1
taskkill /F /IM celery.exe >nul 2>&1
taskkill /F /IM redis-server.exe >nul 2>&1

echo.
echo 2. Starting Services...
echo    [+] PostgreSQL Service...
REM Attempt to start service (might fail if already running or permission denied, which is fine)
net start postgresql-x64-15 >nul 2>&1

echo    [+] Redis Server...
REM Start Redis in background
start "Redis" /MIN cmd /c "redis-server.exe"

REM Activate Virtual Environment
if exist "venv\Scripts\activate.bat" (
    call venv\Scripts\activate.bat
) else (
    echo [ERROR] Virtual environment not found. Please run setup first.
    pause
    exit /b
)

echo    [+] Celery Worker...
set PYTHONPATH=%PROJECT_ROOT%
REM Start Celery in new window with explicit path
start "Celery Worker" cmd /k "venv\Scripts\celery.exe -A app.celery_worker worker --loglevel=info --pool=solo"

echo.
echo 3. Launching Secure Web Server...
echo.
echo ===================================================
echo    ACTION REQUIRED ON PHONE:
echo ===================================================
echo    1. Connect Phone to the SAME Wi-Fi as this PC.
echo    2. Open Chrome (Android) or Safari (iOS).
echo    3. Type this EXACT URL:
echo.
echo       https://%IP_ADDRESS%:8000
echo.
echo    4. You will see a "Not Secure" warning (because of self-signed cert).
echo       - Click "Advanced" -> "Proceed to %IP_ADDRESS% (unsafe)"
echo.
echo    5. Login and start using the app!
echo ===================================================
echo.

REM Start Uvicorn with SSL
uvicorn app.main:app --host 0.0.0.0 --port 8000 --ssl-keyfile key.pem --ssl-certfile cert.pem --reload

echo.
echo Shutting down...
taskkill /F /IM celery.exe >nul 2>&1
taskkill /F /IM redis-server.exe >nul 2>&1
pause
