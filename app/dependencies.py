"""FastAPI dependencies for authentication and database."""
from fastapi import HTTPException, Query, Depends
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.schemas import AuthToken


async def validate_token(
    token: str = Query(..., description="Authorization token"),
    db: Session = Depends(get_db)
) -> str:
    """
    Validates that the provided token is authorized.
    
    Args:
        token: Authorization token from query parameter
        db: Database session
        
    Returns:
        str: The validated token
        
    Raises:
        HTTPException: If token is invalid or inactive
    """
    auth_token = db.query(AuthToken).filter_by(token=token, is_active=True).first()
    
    if not auth_token:
        raise HTTPException(
            status_code=403,
            detail="Invalid or inactive token. Please contact admin for access."
        )
    
    return token
