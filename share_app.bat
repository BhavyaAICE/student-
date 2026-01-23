@echo off
echo =========================================================
echo   GENERATING PUBLIC LINK (WORLDWIDE ACCESS)
echo =========================================================
echo.
echo This script uses a free tunneling service (localhost.run)
echo to give you a URL accessible from ANY DEVICE (Mobile/Tablet).
echo.
echo [!] IMPORTANT:
echo 1. Make sure 'start.bat' (Option 4) is RUNNING in another window.
echo 2. If it asks "Are you sure... (yes/no)?", type 'yes'.
echo.
echo Connecting to Tunnel...
echo.

ssh -R 80:localhost:8000 -o StrictHostKeyChecking=no nokey@localhost.run

pause
