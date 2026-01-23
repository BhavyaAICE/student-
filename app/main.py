"""FastAPI application entry point."""
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from fastapi.templating import Jinja2Templates
from fastapi import Request
import os
from contextlib import asynccontextmanager

from app.routers import admin, attendance, registration, super_admin
from app.database import db
from app.utils.helpers import ensure_directories
from app.config import settings

# Ensure required directories exist
ensure_directories()

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Connect to database
    await db.connect()
    yield
    # Shutdown: Close connections
    await db.close()

# Create FastAPI app
app = FastAPI(
    title="Student Attendance System",
    description="High-performance face recognition-based attendance system powered by FastAPI + Celery",
    version="2.0.0",
    docs_url="/docs",  # Interactive API documentation
    redoc_url="/redoc",  # Alternative API documentation
    lifespan=lifespan
)

# CORS middleware for frontend requests
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Configure appropriately for production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount static files
if os.path.exists("static"):
    app.mount("/static", StaticFiles(directory="static"), name="static")

# Setup Jinja2 templates
templates = Jinja2Templates(directory="templates")

# Include API routers
app.include_router(registration.router, prefix="/api/register", tags=["Registration"])
app.include_router(attendance.router, prefix="/api/attendance", tags=["Attendance"])
app.include_router(admin.router, prefix="/api/admin", tags=["Admin"])
app.include_router(super_admin.router, prefix="/api/super-admin", tags=["Super Admin"])


@app.get("/", response_class=HTMLResponse)
async def root(request: Request):
    """
    Root endpoint - redirects to login.
    """
    return templates.TemplateResponse("login.html", {"request": request})

@app.get("/login", response_class=HTMLResponse)
async def login_page(request: Request):
    """
    Login page endpoint.
    """
    return templates.TemplateResponse("login.html", {"request": request})

@app.get("/dashboard", response_class=HTMLResponse)
async def dashboard(request: Request):
    """
    Professional Admin Dashboard.
    """
    return templates.TemplateResponse("dashboard.html", {"request": request})

@app.get("/students", response_class=HTMLResponse)
async def students_page(request: Request):
    """
    Student Registration Page.
    """
    return templates.TemplateResponse("students.html", {"request": request})

@app.get("/attendance", response_class=HTMLResponse)
async def attendance_page(request: Request):
    """
    Attendance Scanning Page.
    """
    return templates.TemplateResponse("attendance.html", {"request": request})

@app.get("/records", response_class=HTMLResponse)
async def records_page(request: Request):
    """
    Attendance Records Page.
    """
    return templates.TemplateResponse("records.html", {"request": request})

@app.get("/admin/settings", response_class=HTMLResponse)
async def settings_page(request: Request):
    """
    Admin Settings Page.
    """
    return templates.TemplateResponse("settings.html", {"request": request})

@app.get("/directory", response_class=HTMLResponse)
async def directory_page(request: Request):
    """
    Student Directory Page (Year-wise).
    """
    return templates.TemplateResponse("directory.html", {"request": request})

@app.get("/reports", response_class=HTMLResponse)
async def reports_page(request: Request):
    """
    Advanced Reports Page.
    """
    return templates.TemplateResponse("reports.html", {"request": request})

@app.get("/health")
async def health_check():
    """Health check endpoint - verify system status."""
    return {
        "status": "healthy",
        "version": "2.0.0",
        "database": "connected" if settings.DATABASE_URL else "not configured",
        "redis": "configured" if settings.CELERY_BROKER_URL else "not configured",
        "message": "Student Attendance System is running"
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=8000,
        reload=True
    )
