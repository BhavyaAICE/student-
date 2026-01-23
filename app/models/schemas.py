"""SQLAlchemy database models."""
from sqlalchemy import Column, Integer, String, DateTime, Boolean, ForeignKey, UniqueConstraint
from sqlalchemy.orm import relationship
from datetime import datetime
from app.database import Base


class Student(Base):
    """Student model for storing registered students."""
    __tablename__ = "students"
    
    id = Column(Integer, primary_key=True, index=True)
    roll_number = Column(String, unique=True, index=True, nullable=False)
    name = Column(String, nullable=False)
    college_id = Column(String, nullable=False)
    section = Column(String, nullable=False, index=True)  # e.g., "A", "B", "CS-1"
    year = Column(String, nullable=False, index=True)      # e.g., "2024", "1st Year", "2024-2025"
    image_path = Column(String, nullable=False)
    registration_date = Column(DateTime, default=datetime.utcnow)
    
    # Relationships
    attendance_records = relationship("Attendance", back_populates="student", cascade="all, delete-orphan")


class Class(Base):
    """Class session model for storing class periods."""
    __tablename__ = "classes"
    
    id = Column(Integer, primary_key=True, index=True)
    period = Column(String, nullable=False, index=True)  # e.g., "Math", "Period 1"
    date = Column(String, nullable=False, index=True)     # Format: YYYY-MM-DD
    created_at = Column(DateTime, default=datetime.utcnow)
    
    # Composite unique constraint: one class per period per day
    __table_args__ = (UniqueConstraint('period', 'date', name='_period_date_uc'),)
    
    # Relationships
    attendance_records = relationship("Attendance", back_populates="class_session", cascade="all, delete-orphan")


class Attendance(Base):
    """Attendance record model."""
    __tablename__ = "attendance"
    
    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False)
    class_id = Column(Integer, ForeignKey("classes.id"), nullable=False)
    time = Column(String, nullable=False)  # Format: HH:MM:SS
    marked_at = Column(DateTime, default=datetime.utcnow)
    
    # Prevent duplicate attendance: one student can't be marked twice for same class
    __table_args__ = (UniqueConstraint('student_id', 'class_id', name='_student_class_uc'),)
    
    # Relationships
    student = relationship("Student", back_populates="attendance_records")
    class_session = relationship("Class", back_populates="attendance_records")


class AuthToken(Base):
    """Authorization token model for professor access."""
    __tablename__ = "auth_tokens"
    
    id = Column(Integer, primary_key=True, index=True)
    token = Column(String, unique=True, index=True, nullable=False)
    professor_name = Column(String, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    is_active = Column(Boolean, default=True)
