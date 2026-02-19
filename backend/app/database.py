import os
import contextlib
from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
from app.config import settings

# Get Database URL
SQLALCHEMY_DATABASE_URL = settings.DATABASE_URL



# Fix for Heroku/Render if they use 'postgres://' instead of 'postgresql://'
if SQLALCHEMY_DATABASE_URL and SQLALCHEMY_DATABASE_URL.startswith("postgres://"):
    SQLALCHEMY_DATABASE_URL = SQLALCHEMY_DATABASE_URL.replace("postgres://", "postgresql://", 1)

# Create Engine
# If using SQLite, we need connect_args={"check_same_thread": False}
connect_args = {}
if "sqlite" in SQLALCHEMY_DATABASE_URL:
    connect_args = {"check_same_thread": False}



engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args=connect_args
)



# Create SessionLocal
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Create Base
Base = declarative_base()

# Database Instance for connection management
class Database:
    async def connect(self):
        # SQLAlchemy handles connections automatically via the engine
        pass

    async def close(self):
        # SQLAlchemy handles connection closing
        pass

db = Database()

# --- Dependencies ---

# Dependency for FastAPI (Sync Session)
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

# Alias for get_db to satisfy old imports if needed
# (Assuming get_db_connection was used for async, but we can standardise on sync for now or map it)
# For compatibility with existing code that expects 'get_db_connection'
def get_db_connection():
    # In the original code, this yielded a connection.
    # Here we yield a session which is compatible with most ORM operations.
    # If raw connection is absolutely needed, we can extract it from the session.
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

# Dependency for Celery (Sync Session)
# Dependency for Celery (Sync Session)
@contextlib.contextmanager
def get_sync_db_connection():
    # Return a new session for Celery tasks
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def create_tables():
    """Create all database tables if they don't exist."""
    # Import models to ensure they are registered with Base
    from app.models import schemas  # noqa: F401
    Base.metadata.create_all(bind=engine)

