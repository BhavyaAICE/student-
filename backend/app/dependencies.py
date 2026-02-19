"""FastAPI dependencies for authentication and database."""
from fastapi import HTTPException, Query, Depends, Cookie, Request
from sqlalchemy.orm import Session
from typing import Optional
from app.database import get_db
from app.models.schemas import AuthToken
from app.config import settings
import hashlib


def get_admin_hash():
    """Get the hash of admin password for session validation."""
    return hashlib.sha256(settings.ADMIN_PASSWORD.encode()).hexdigest()


async def validate_token(
    request: Request,
    token: str = Query(None, description="Authorization token"),
    admin_session: Optional[str] = Cookie(None),
    db: Session = Depends(get_db)
) -> str:
    """
    Validates that the provided token or admin session is authorized.
    
    Token can come from: Query param, or Authorization: Bearer <token> header (for mobile).
    Priority:
    1. If a valid professor token is provided, use it (allows admins to test professor links)
    2. If no token or invalid token, check admin session cookie
    
    Returns:
        str: The validated token or "ADMIN"
    """
    # Extract token from Authorization header (Bearer) if not in query
    if not token and request.headers.get("Authorization", "").startswith("Bearer "):
        token = request.headers.get("Authorization", "").replace("Bearer ", "").strip()
    # First, check for explicit professor token (prioritize over admin session)
    if token and not token.startswith("ADMIN_"):
        # Check Legacy AuthToken
        auth_token = db.query(AuthToken).filter_by(token=token, is_active=True).first()
        if auth_token:
            return token
            
        # Check Teacher access_token (Mobile App)
        from app.models.schemas import Teacher, Student
        teacher = db.query(Teacher).filter(Teacher.access_token == token).first()
        if teacher:
            return token
            
        # Check Student access_token
        student = db.query(Student).filter(Student.access_token == token).first()
        if student:
            return token
    
    # Then check admin session cookie
    if admin_session:
        expected_hash = get_admin_hash()
        if admin_session == expected_hash:
            # Check for admin-prefixed tokens 
            if token and token.startswith("ADMIN_"):
                return "ADMIN"
            # No valid professor token, return admin
            if not token:
                return "ADMIN"
            # Token was provided but invalid - still let admin through
            return "ADMIN"
    
    raise HTTPException(
        status_code=403,
        detail="Invalid or inactive token. Please login again or contact admin for access."
    )

