# Student Attendance System - Windows Quick Start
# PowerShell script for easy terminal management

Write-Host "=========================================" -ForegroundColor Green
Write-Host "Student Attendance System - Quick Start" -ForegroundColor Green
Write-Host "=========================================" -ForegroundColor Green
Write-Host ""

# Check if virtual environment exists
if (-not (Test-Path "venv")) {
    Write-Host "[ERROR] Virtual environment not found!" -ForegroundColor Red
    Write-Host "Please run setup_dev.bat first" -ForegroundColor Yellow
    pause
    exit 1
}

Write-Host "This script will help you start the application." -ForegroundColor Cyan
Write-Host ""
Write-Host "You have 3 options:" -ForegroundColor Yellow
Write-Host "  1. Start Redis only (if not running)"
Write-Host "  2. Start Celery Worker"
Write-Host "  3. Start FastAPI Server"
Write-Host "  4. Start ALL (recommended)"
Write-Host ""

$choice = Read-Host "Enter your choice (1-4)"

switch ($choice) {
    "1" {
        Write-Host "`nStarting Redis..." -ForegroundColor Green
        Write-Host "Choose Redis method:" -ForegroundColor Yellow
        Write-Host "  1. WSL Redis"
        Write-Host "  2. Docker Redis"
        Write-Host "  3. Memurai"
        $redis_choice = Read-Host "Enter choice (1-3)"
        
        switch ($redis_choice) {
            "1" { 
                Write-Host "Starting Redis in WSL..." -ForegroundColor Green
                wsl redis-server 
            }
            "2" { 
                Write-Host "Starting Redis in Docker..." -ForegroundColor Green
                docker run -d -p 6379:6379 --name attendance-redis redis
                Write-Host "Redis container 'attendance-redis' started" -ForegroundColor Green
            }
            "3" { 
                Write-Host "Please start Memurai service manually" -ForegroundColor Yellow
                Start-Process "https://www.memurai.com"
            }
        }
    }
    
    "2" {
        Write-Host "`nStarting Celery Worker..." -ForegroundColor Green
        Write-Host "Make sure Redis is running first!`n" -ForegroundColor Yellow
        & venv\Scripts\activate
        celery -A app.tasks.face_recognition worker --loglevel=info --pool=solo
    }
    
    "3" {
        Write-Host "`nStarting FastAPI Server..." -ForegroundColor Green
        & venv\Scripts\activate
        uvicorn app.main:app --reload --port 8000
    }
    
    "4" {
        Write-Host "`nStarting ALL services..." -ForegroundColor Green
        Write-Host "This will open 3 new PowerShell windows" -ForegroundColor Yellow
        Write-Host ""
        
        # Start Redis in WSL (or show instructions)
        $redis_method = Read-Host "Redis method (1=WSL, 2=Docker, 3=Already running)"
        
        if ($redis_method -eq "1") {
            Start-Process powershell -ArgumentList "-NoExit", "-Command", "wsl redis-server"
        }
        elseif ($redis_method -eq "2") {
            docker run -d -p 6379:6379 --name attendance-redis redis
            Write-Host "Redis Docker container started" -ForegroundColor Green
        }
        
        Start-Sleep -Seconds 2
        
        # Start Celery Worker
        $celery_cmd = "cd '$PWD'; venv\Scripts\activate; celery -A app.tasks.face_recognition worker --loglevel=info --pool=solo"
        Start-Process powershell -ArgumentList "-NoExit", "-Command", $celery_cmd
        
        Start-Sleep -Seconds 3
        
        # Start FastAPI Server
        $fastapi_cmd = "cd '$PWD'; venv\Scripts\activate; uvicorn app.main:app --reload --port 8000"
        Start-Process powershell -ArgumentList "-NoExit", "-Command", $fastapi_cmd
        
        Start-Sleep -Seconds 2
        
        Write-Host "`n=========================================" -ForegroundColor Green
        Write-Host "All services started!" -ForegroundColor Green
        Write-Host "=========================================" -ForegroundColor Green
        Write-Host "`nApplication running at: http://localhost:8000" -ForegroundColor Cyan
        Write-Host "API Docs: http://localhost:8000/api/docs`n" -ForegroundColor Cyan
        
        # Get LAN IP for Mobile Access
        try {
            $ip = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.InterfaceAlias -match "Wi-Fi|Ethernet" -and $_.PrefixOrigin -eq "Dhcp" } | Select-Object -ExpandProperty IPAddress | Select-Object -First 1)
            if ($ip) {
                Write-Host "=========================================" -ForegroundColor Yellow
                Write-Host "MOBILE APP ACCESS" -ForegroundColor Yellow
                Write-Host "To install on your phone:" -ForegroundColor Cyan
                Write-Host "1. Connect phone to same Wi-Fi" 
                Write-Host "2. Go to: http://$($ip):8000" -ForegroundColor Cyan
                Write-Host "3. Tap 'Add to Home Screen'"
                Write-Host "=========================================" -ForegroundColor Yellow
            }
        } catch {}

        # Open browser
        Start-Process "http://localhost:8000"
    }
    
    default {
        Write-Host "Invalid choice" -ForegroundColor Red
    }
}
