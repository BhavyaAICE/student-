# Student Attendance System - Quick Setup Script
# This script automates the database and environment setup

Write-Host "=====================================" -ForegroundColor Cyan
Write-Host "Student Attendance System - Setup" -ForegroundColor Cyan
Write-Host "=====================================" -ForegroundColor Cyan
Write-Host ""

# Step 1: Check PostgreSQL
Write-Host "Step 1: Checking PostgreSQL connection..." -ForegroundColor Yellow
try {
    $pgVersion = psql -U postgres -c "SELECT version();" 2>&1
    if ($LASTEXITCODE -eq 0) {
        Write-Host "✓ PostgreSQL is accessible" -ForegroundColor Green
    } else {
        Write-Host "✗ Cannot connect to PostgreSQL" -ForegroundColor Red
        Write-Host "  Make sure PostgreSQL is running and password is 'root'" -ForegroundColor Red
        exit 1
    }
} catch {
    Write-Host "✗ PostgreSQL not found in PATH" -ForegroundColor Red
    Write-Host "  Please ensure PostgreSQL is installed and added to PATH" -ForegroundColor Red
    exit 1
}

# Step 2: Check Redis
Write-Host ""
Write-Host "Step 2: Checking Redis connection..." -ForegroundColor Yellow
try {
    $redisCheck = redis-cli ping 2>&1
    if ($redisCheck -eq "PONG") {
        Write-Host "✓ Redis is running" -ForegroundColor Green
    } else {
        Write-Host "⚠ Redis may not be running" -ForegroundColor Yellow
        Write-Host "  Please start Redis server manually" -ForegroundColor Yellow
    }
} catch {
    Write-Host "⚠ Redis-cli not found in PATH" -ForegroundColor Yellow
    Write-Host "  Make sure Redis server is running on localhost:6379" -ForegroundColor Yellow
}

# Step 3: Create Database
Write-Host ""
Write-Host "Step 3: Creating database 'attendance_db'..." -ForegroundColor Yellow
$env:PGPASSWORD = "root"
$createDb = psql -U postgres -c "CREATE DATABASE attendance_db;" 2>&1
if ($LASTEXITCODE -eq 0) {
    Write-Host "✓ Database 'attendance_db' created successfully" -ForegroundColor Green
} else {
    if ($createDb -match "already exists") {
        Write-Host "✓ Database 'attendance_db' already exists" -ForegroundColor Green
    } else {
        Write-Host "✗ Error creating database: $createDb" -ForegroundColor Red
    }
}
Remove-Item Env:\PGPASSWORD

# Step 4: Install Python Dependencies
Write-Host ""
Write-Host "Step 4: Installing Python dependencies..." -ForegroundColor Yellow
Write-Host "  This may take a few minutes..." -ForegroundColor Gray
pip install -r requirements.txt --quiet
if ($LASTEXITCODE -eq 0) {
    Write-Host "✓ Python dependencies installed" -ForegroundColor Green
} else {
    Write-Host "✗ Error installing dependencies" -ForegroundColor Red
    Write-Host "  Try running: pip install -r requirements.txt" -ForegroundColor Yellow
}

# Step 5: Create necessary directories
Write-Host ""
Write-Host "Step 5: Creating application directories..." -ForegroundColor Yellow
$dirs = @("database", "attendance_data", "temp", "static\student_images")
foreach ($dir in $dirs) {
    if (-not (Test-Path $dir)) {
        New-Item -ItemType Directory -Path $dir -Force | Out-Null
        Write-Host "  Created: $dir" -ForegroundColor Gray
    }
}
Write-Host "✓ Application directories ready" -ForegroundColor Green

# Step 6: Initialize Database Tables
Write-Host ""
Write-Host "Step 6: Initializing database tables..." -ForegroundColor Yellow
$initScript = @"
from app.database import engine, Base
from app.models.schemas import Student, Class, Attendance, AuthToken
try:
    Base.metadata.create_all(bind=engine)
    print('SUCCESS: Database tables created')
except Exception as e:
    print(f'ERROR: {str(e)}')
"@

$result = python -c $initScript 2>&1
if ($result -match "SUCCESS") {
    Write-Host "✓ Database tables initialized" -ForegroundColor Green
} else {
    Write-Host "⚠ Database initialization: $result" -ForegroundColor Yellow
}

# Summary
Write-Host ""
Write-Host "=====================================" -ForegroundColor Cyan
Write-Host "Setup Complete!" -ForegroundColor Green
Write-Host "=====================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Next Steps:" -ForegroundColor Yellow
Write-Host "1. Start the web server:" -ForegroundColor White
Write-Host "   python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload" -ForegroundColor Cyan
Write-Host ""
Write-Host "2. In a NEW terminal, start Celery worker:" -ForegroundColor White
Write-Host "   celery -A app.tasks.celery_worker worker --loglevel=info --pool=solo" -ForegroundColor Cyan
Write-Host ""
Write-Host "3. Access the application at:" -ForegroundColor White
Write-Host "   http://localhost:8000" -ForegroundColor Cyan
Write-Host ""
Write-Host "4. View API documentation at:" -ForegroundColor White
Write-Host "   http://localhost:8000/docs" -ForegroundColor Cyan
Write-Host ""
Write-Host "For detailed setup information, see SETUP_GUIDE.md" -ForegroundColor Gray
Write-Host ""
