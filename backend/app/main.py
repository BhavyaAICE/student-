"""FastAPI application entry point."""
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from fastapi.templating import Jinja2Templates
from fastapi import Request
import os
from contextlib import asynccontextmanager
from app.config import settings

from app.routers import admin, attendance, registration, student, teacher, schedule, super_admin
from app.database import db, create_tables
from app.utils.helpers import ensure_directories
from app.config import settings

# Ensure required directories exist
ensure_directories()



def _run_migrations():
    """
    Auto-migrate: add missing columns to existing tables.
    Safe to run repeatedly — checks if column exists before adding.
    Add new migrations here as (table, column, type) tuples.
    """
    from app.database import engine
    from sqlalchemy import inspect, text
    
    MIGRATIONS = [
        ("students", "face_embedding", "TEXT"),
    ]
    
    inspector = inspect(engine)
    
    with engine.connect() as conn:
        for table, column, col_type in MIGRATIONS:
            existing_cols = [c['name'] for c in inspector.get_columns(table)]
            if column not in existing_cols:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {col_type}"))
                conn.commit()
                print(f"  [MIGRATED] Added {table}.{column} ({col_type})")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Create tables and connect to database

    try:
        create_tables()

        print("[OK] Database tables created/verified")
    except Exception as e:

        print(f"[WARNING] Database table creation warning: {e}")

    # Auto-migrate: add new columns to existing tables
    try:
        _run_migrations()
        print("[OK] Schema migrations verified")
    except Exception as e:
        print(f"[WARNING] Migration warning: {e}")

    # Cleanup leftover temp files from previous sessions
    try:
        from app.utils.face_lib import clear_all_caches
        clear_all_caches(settings.DB_PATH)
        print("[OK] Startup cleanup completed")
    except Exception as e:
        print(f"[WARNING] Startup cleanup warning: {e}")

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

# Request logging middleware
import time
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("sas.access")

@app.middleware("http")
async def log_requests(request: Request, call_next):
    start = time.time()
    response = await call_next(request)
    duration = (time.time() - start) * 1000  # ms

    status = response.status_code
    # Color codes
    if status < 300:
        color = "\033[92m"  # Green
    elif status < 400:
        color = "\033[93m"  # Yellow
    elif status < 500:
        color = "\033[91m"  # Red
    else:
        color = "\033[95m"  # Magenta
    reset = "\033[0m"

    logger.info(
        f"{color}{request.method} {request.url.path} → {status}{reset}  "
        f"({duration:.0f}ms)"
    )
    return response


# Mount static files - path relative to where server is run from
FRONTEND_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "frontend")
STATIC_DIR = os.path.join(FRONTEND_DIR, "static")
TEMPLATES_DIR = os.path.join(FRONTEND_DIR, "templates")

if os.path.exists(STATIC_DIR):
    app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

# Mount storage for uploaded files (images, assignments)
DB_PATH = os.getenv("DB_PATH", "./database")
if not os.path.exists(DB_PATH):
    os.makedirs(DB_PATH, exist_ok=True)
app.mount("/storage", StaticFiles(directory=DB_PATH), name="storage")

# Mount static uploads (assignments, materials uploaded by teachers)
UPLOADS_DIR = settings.STATIC_PATH if hasattr(settings, 'STATIC_PATH') else "./static"
os.makedirs(UPLOADS_DIR, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=UPLOADS_DIR), name="uploads")

# Mount notification file uploads (notification attachments saved to ./uploads/)
NOTIFICATION_UPLOADS_DIR = os.path.join(os.getcwd(), "uploads")
os.makedirs(NOTIFICATION_UPLOADS_DIR, exist_ok=True)
app.mount("/notification-files", StaticFiles(directory=NOTIFICATION_UPLOADS_DIR), name="notification-files")

# Setup Jinja2 templates
templates = Jinja2Templates(directory=TEMPLATES_DIR)

# Include API routers
app.include_router(registration.router, prefix="/api/register", tags=["Registration"])
app.include_router(attendance.router, prefix="/api/attendance", tags=["Attendance"])
app.include_router(admin.router, prefix="/api/admin", tags=["Admin"])

app.include_router(student.router, prefix="/api/student", tags=["Student Portal"])
app.include_router(teacher.router, prefix="/api/teacher", tags=["Teacher Portal"])
app.include_router(schedule.router, prefix="/api/admin/schedule", tags=["Admin Schedule"])
app.include_router(super_admin.router, prefix="/api/super-admin", tags=["Super Admin"])


@app.get("/", response_class=HTMLResponse)
async def root(request: Request):
    """
    Root endpoint - Portal selection (Student, Teacher, Admin).
    """
    return templates.TemplateResponse("portal_select.html", {"request": request})

@app.get("/professor", response_class=HTMLResponse)
async def professor_portal(request: Request):
    """
    Professor/Teacher Portal - Mark attendance and register students.
    """
    return templates.TemplateResponse("index.html", {"request": request})

@app.get("/login")
async def login_page():
    """
    Login page - redirect to portal selection.
    """
    from fastapi.responses import RedirectResponse
    return RedirectResponse(url="/", status_code=302)

@app.get("/dashboard", response_class=HTMLResponse)
async def dashboard(request: Request):
    """
    Professional Admin Dashboard.
    """
    return templates.TemplateResponse("dashboard.html", {"request": request})

@app.get("/admin", response_class=HTMLResponse)
async def admin_page(request: Request):
    """
    Admin Panel - redirects to login page.
    """
    return templates.TemplateResponse("admin_login.html", {"request": request})

@app.get("/students", response_class=HTMLResponse)
async def students_page(request: Request):
    """
    Student Registration Page.
    """
    return templates.TemplateResponse("students.html", {"request": request})

@app.get("/student", response_class=HTMLResponse)
async def student_portal(request: Request):
    """
    Student Portal - View attendance, marks, assignments, and materials.
    """
    return templates.TemplateResponse("student_portal.html", {"request": request})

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

@app.get("/analytics", response_class=HTMLResponse)
async def analytics_page(request: Request):
    """
    Admin Analytics Dashboard with Charts.
    """
    return templates.TemplateResponse("analytics.html", {"request": request})

@app.get("/marks-analytics", response_class=HTMLResponse)
async def marks_analytics_page(request: Request):
    """
    Admin Marks & Attendance Analytics with drill-down.
    """
    return templates.TemplateResponse("marks_analytics.html", {"request": request})

@app.get("/timetable", response_class=HTMLResponse)
async def timetable_page(request: Request):
    """
    Admin Timetable Management.
    """
    return templates.TemplateResponse("timetable.html", {"request": request})

@app.get("/student-portal", response_class=HTMLResponse)
async def student_portal_page(request: Request):
    """
    Student Portal - Login and view attendance/marks.
    """
    return templates.TemplateResponse("student_portal.html", {"request": request})

@app.get("/teacher-portal", response_class=HTMLResponse)
async def teacher_portal_page(request: Request):
    """
    Teacher Portal - Manage assignments, materials, marks, and classes.
    """
    return templates.TemplateResponse("teacher_portal.html", {"request": request})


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
