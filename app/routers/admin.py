"""Admin panel routes for token management and attendance viewing."""
from fastapi import APIRouter, Depends, HTTPException, Response, Cookie
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.database import get_db
from app.models.schemas import AuthToken, Student, Attendance, Class
from app.config import settings
from datetime import datetime
import uuid
import os
import pandas as pd

router = APIRouter()


class AdminLoginRequest(BaseModel):
    """Admin login request."""
    password: str


class TokenGenerateRequest(BaseModel):
    """Token generation request."""
    professor_name: str


class TokenResponse(BaseModel):
    """Token response."""
    status: str
    token: str = None
    name: str = None
    message: str = None


import hashlib

# Simple admin authentication (Stateless)
def get_admin_hash():
    return hashlib.sha256(settings.ADMIN_PASSWORD.encode()).hexdigest()

@router.post("/login")
async def admin_login(request: AdminLoginRequest, response: Response):
    """
    Admin login endpoint.
    """
    if request.password == settings.ADMIN_PASSWORD:
        # Stateless session: Hash of password
        session_token = get_admin_hash()
        
        # Set session cookie
        response.set_cookie(key="admin_session", value=session_token, httponly=True)
        
        return {"status": "success", "message": "Logged in successfully"}
    
    raise HTTPException(status_code=401, detail="Invalid password")


@router.post("/logout")
async def admin_logout(response: Response):
    """Admin logout."""
    response.delete_cookie(key="admin_session")
    return {"status": "success", "message": "Logged out"}


def verify_admin_session(admin_session: str = Cookie(None)):
    """Verify admin session cookie."""
    expected_hash = get_admin_hash()
    
    if not admin_session or admin_session != expected_hash:
        raise HTTPException(status_code=401, detail="Unauthorized. Please login as admin.")
    return True


@router.post("/generate_token", response_model=TokenResponse)
async def generate_token(
    request: TokenGenerateRequest,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Generate a new authorization token for a professor.
    Requires Admin Login.
    
    Args:
        request: Professor name
        db: Database session
        authorized: Verified admin session
    """
    # Generate short token for convenience
    new_token = str(uuid.uuid4())[:8]
    
    token = AuthToken(
        token=new_token,
        professor_name=request.professor_name,
        is_active=True
    )
    
    db.add(token)
    db.commit()
    
    return TokenResponse(
        status="success",
        token=new_token,
        name=request.professor_name
    )


@router.post("/revoke_token", response_model=TokenResponse)
async def revoke_token(
    token: str,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Revoke an authorization token.
    Requires Admin Login.
    """
    auth_token = db.query(AuthToken).filter_by(token=token).first()
    
    if not auth_token:
        raise HTTPException(status_code=404, detail="Token not found")
    
    auth_token.is_active = False
    db.commit()
    
    return TokenResponse(
        status="success",
        message=f"Token for {auth_token.professor_name} revoked"
    )


@router.get("/tokens")
async def list_tokens(
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    List all authorization tokens.
    Requires Admin Login.
    """
    tokens = db.query(AuthToken).all()
    
    return {
        "status": "success",
        "tokens": [
            {
                "token": t.token,
                "professor_name": t.professor_name,
                "created_at": t.created_at.isoformat(),
                "is_active": t.is_active
            }
            for t in tokens
        ]
    }


@router.get("/attendance/export")
async def export_attendance(
    date: str = None,
    db: Session = Depends(get_db),
    authorized: bool = Depends(verify_admin_session)
):
    """
    Export attendance data as Excel file.
    Requires Admin Login.
    """
    # Build query
    query = db.query(
        Student.roll_number,
        Student.name,
        Class.period,
        Class.date,
        Attendance.time
    ).join(
        Attendance, Student.id == Attendance.student_id
    ).join(
        Class, Attendance.class_id == Class.id
    )
    
    if date:
        query = query.filter(Class.date == date)
    
    results = query.all()
    
    # Convert to DataFrame
    df = pd.DataFrame(results, columns=['Roll Number', 'Name', 'Period', 'Date', 'Time'])
    
    # Save to temp file
    filename = f"attendance_{date or 'all'}.xlsx"
    filepath = os.path.join(settings.TEMP_PATH, filename)
    df.to_excel(filepath, index=False)
    
    return FileResponse(
        path=filepath,
        filename=filename,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )


@router.get("/stats")
async def get_stats(
    db: Session = Depends(get_db),
    # authorized: bool = Depends(verify_admin_session) 
    # Note: Authorization check can be uncommented if needed, but dashboard calls it freely for now
):
    """
    Get dynamic system statistics.
    """
    now = datetime.now()
    
    # 1. Basic Counts
    total_students = db.query(func.count(Student.id)).scalar()
    total_classes = db.query(func.count(Class.id)).scalar()
    total_attendance = db.query(func.count(Attendance.id)).scalar()
    
    # 2. Today's Attendance
    today_str = now.strftime('%Y-%m-%d')
    today_attendance = db.query(func.count(Attendance.id))\
        .join(Class, Attendance.class_id == Class.id)\
        .filter(Class.date == today_str)\
        .scalar()
        
    # 3. Student Growth (New metrics this month)
    start_of_month = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    new_students_this_month = db.query(func.count(Student.id))\
        .filter(Student.registration_date >= start_of_month)\
        .scalar()
        
    growth_pct = 0
    if total_students > 0:
        prev_total = total_students - new_students_this_month
        if prev_total > 0:
            growth_pct = (new_students_this_month / prev_total) * 100
        else:
            growth_pct = 100 if new_students_this_month > 0 else 0
            
    # 4. Current Semester Logic
    month = now.month
    year = now.year
    if 1 <= month <= 5:
        semester = f"Spring {year}"
    elif 6 <= month <= 7:
        semester = f"Summer {year}"
    else:
        semester = f"Fall {year}"
        
    # 5. Year-wise Breakdown (Added for Dashboard)
    year_stats_query = db.query(Student.year, func.count(Student.id))\
        .group_by(Student.year).all()
        
    year_stats = [{"year": s[0] if s[0] else "Unknown", "count": s[1]} for s in year_stats_query]
    
    return {
        "status": "success",
        "stats": {
            "total_students": total_students,
            "total_classes": total_classes,
            "total_attendance_records": total_attendance,
            "today_attendance": today_attendance,
            "growth_pct": round(growth_pct, 1),
            "new_students": new_students_this_month,
            "current_semester": semester,
            "year_stats": year_stats
        }
    }
