"""SQLAlchemy database models."""
from sqlalchemy import Column, Integer, String, DateTime, Boolean, ForeignKey, UniqueConstraint, Text, Float
from sqlalchemy.orm import relationship
from datetime import datetime
from app.database import Base


class Branch(Base):
    """Branch/Department model (e.g., CSE, ECE, ME)."""
    __tablename__ = "branches"
    
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)  # "Computer Science Engineering"
    code = Column(String, unique=True, nullable=False)  # "CSE", "ECE", "ME"
    created_at = Column(DateTime, default=datetime.utcnow)
    
    # Relationships
    students = relationship("Student", back_populates="branch")
    batch_admins = relationship("Teacher", back_populates="batch_admin_branch", foreign_keys="[Teacher.batch_admin_branch_id]")
    subjects = relationship("Subject", back_populates="branch")


class Student(Base):
    """Student model for storing registered students."""
    __tablename__ = "students"
    
    id = Column(Integer, primary_key=True, index=True)
    college_id = Column(String, unique=True, index=True, nullable=False)  # Primary identifier: 24cs008
    roll_number = Column(String, nullable=True)  # Can be same for different students
    name = Column(String, nullable=False)
    password_hash = Column(String, nullable=True)  # For student login
    phone = Column(String, nullable=True)  # Student's phone number
    father_phone = Column(String, nullable=True)  # Father's phone number
    section = Column(String, nullable=False, index=True)
    study_year = Column(String, nullable=False, index=True)  # "1st Year", "2nd Year", etc.
    batch_year = Column(String, nullable=False, index=True)  # "2024", "2025", etc.
    branch_id = Column(Integer, ForeignKey("branches.id"), nullable=True)  # Department/Branch
    batch = Column(String, nullable=True)  # Sub-batch: "A1", "A2", etc. NULL = unassigned
    image_path = Column(String, nullable=False)
    face_embedding = Column(Text, nullable=True)  # JSON-serialized ArcFace 512-dim embedding
    push_token = Column(String, nullable=True)  # Expo Push Token
    access_token = Column(String, unique=True, nullable=True)  # Session token
    registration_date = Column(DateTime, default=datetime.utcnow)
    
    # Relationships
    branch = relationship("Branch", back_populates="students")
    attendance_records = relationship("Attendance", back_populates="student", cascade="all, delete-orphan")
    leave_applications = relationship("LeaveApplication", back_populates="student", cascade="all, delete-orphan")
    faculty_ratings = relationship("FacultyRating", back_populates="student", cascade="all, delete-orphan")
    assignment_submissions = relationship("AssignmentSubmission", back_populates="student", cascade="all, delete-orphan")


class Teacher(Base):
    """Teacher/Professor model."""
    __tablename__ = "teachers"
    
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    email = Column(String, unique=True, nullable=True)
    phone = Column(String, nullable=True)
    access_token = Column(String, unique=True, nullable=True)  # For mobile login
    push_token = Column(String, nullable=True)  # Expo Push Token
    token_id = Column(Integer, ForeignKey("auth_tokens.id"), nullable=True)
    # Batch Admin fields - assigned by Admin
    is_batch_admin = Column(Boolean, default=False)
    batch_admin_branch_id = Column(Integer, ForeignKey("branches.id"), nullable=True)
    batch_admin_section = Column(String, nullable=True)
    batch_admin_year = Column(String, nullable=True)
    
    # Teaching Assignments (stored as JSON/comma-separated strings for now)
    teaching_years = Column(String, nullable=True)  # e.g. "1st Year, 2nd Year"
    teaching_subjects = Column(String, nullable=True)  # e.g. "DSA, DBMS, OS"
    teaching_branches = Column(String, nullable=True)  # e.g. "1,2,3" (branch IDs)
    
    created_at = Column(DateTime, default=datetime.utcnow)
    
    # Relationships
    token = relationship("AuthToken", back_populates="teacher")
    batch_admin_branch = relationship("Branch", foreign_keys=[batch_admin_branch_id])
    subject_assignments = relationship("SubjectTeacher", back_populates="teacher", cascade="all, delete-orphan")
    assignments = relationship("Assignment", back_populates="teacher", cascade="all, delete-orphan")
    study_materials = relationship("StudyMaterial", back_populates="teacher", cascade="all, delete-orphan")
    faculty_ratings = relationship("FacultyRating", back_populates="teacher", cascade="all, delete-orphan")
    processed_leaves = relationship("LeaveApplication", back_populates="batch_admin", cascade="all, delete-orphan")
    batch_admin_assignments = relationship("BatchAdminAssignment", back_populates="teacher", cascade="all, delete-orphan")


class Section(Base):
    """Dynamic sections created by admin."""
    __tablename__ = "sections"
    
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)  # e.g., "A", "B", "CS-1"
    study_year = Column(String, nullable=False)  # e.g., "1st Year", "2nd Year"
    branch_id = Column(Integer, ForeignKey("branches.id"), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    
    # Relationship
    branch = relationship("Branch")
    
    __table_args__ = (UniqueConstraint('name', 'study_year', 'branch_id', name='_section_year_branch_uc'),)


class Subject(Base):
    """Subject/Course model."""
    __tablename__ = "subjects"
    
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)  # e.g., "Mathematics", "Physics"
    code = Column(String, nullable=True)  # e.g., "MATH101" - Optional, can be reused for different years/sections
    branch_id = Column(Integer, ForeignKey("branches.id"), nullable=True)
    study_year = Column(String, nullable=False)
    section = Column(String, nullable=True) # Optional now, subjects can be year-wide
    created_at = Column(DateTime, default=datetime.utcnow)
    
    branch = relationship("Branch", back_populates="subjects")
    
    # Relationships
    teacher_assignments = relationship("SubjectTeacher", back_populates="subject", cascade="all, delete-orphan")
    schedule_entries = relationship("Schedule", back_populates="subject", cascade="all, delete-orphan")
    assignments = relationship("Assignment", back_populates="subject", cascade="all, delete-orphan")
    study_materials = relationship("StudyMaterial", back_populates="subject", cascade="all, delete-orphan")
    classes = relationship("Class", back_populates="subject", cascade="all, delete-orphan")


class SubjectTeacher(Base):
    """Many-to-Many: Teacher teaches Subject."""
    __tablename__ = "subject_teachers"
    
    id = Column(Integer, primary_key=True, index=True)
    teacher_id = Column(Integer, ForeignKey("teachers.id"), nullable=False)
    subject_id = Column(Integer, ForeignKey("subjects.id"), nullable=False)
    assigned_at = Column(DateTime, default=datetime.utcnow)
    
    __table_args__ = (UniqueConstraint('teacher_id', 'subject_id', name='_teacher_subject_uc'),)
    
    teacher = relationship("Teacher", back_populates="subject_assignments")
    subject = relationship("Subject", back_populates="teacher_assignments")


class Schedule(Base):
    """Weekly timetable/schedule for subjects."""
    __tablename__ = "schedules"
    
    id = Column(Integer, primary_key=True, index=True)
    subject_id = Column(Integer, ForeignKey("subjects.id"), nullable=False)
    day_of_week = Column(Integer, nullable=False)  # 0=Monday, 6=Sunday
    start_time = Column(String, nullable=False)  # "09:00"
    end_time = Column(String, nullable=False)  # "10:00"
    room = Column(String, nullable=True)
    study_year = Column(String, nullable=False)
    section = Column(String, nullable=False)
    
    subject = relationship("Subject", back_populates="schedule_entries")


class Class(Base):
    """Class session model for storing class periods."""
    __tablename__ = "classes"
    
    id = Column(Integer, primary_key=True, index=True)
    subject_id = Column(Integer, ForeignKey("subjects.id"), nullable=True)
    period = Column(String, nullable=False, index=True)
    date = Column(String, nullable=False, index=True)
    study_year = Column(String, nullable=True)
    section = Column(String, nullable=True)
    batch = Column(String, nullable=True)  # Sub-batch: NULL = all students, "A1"/"A2" = specific batch
    teacher_id = Column(Integer, ForeignKey("teachers.id"), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    
    __table_args__ = (UniqueConstraint('period', 'date', 'section', 'study_year', 'batch', name='_period_date_section_year_batch_uc'),)
    
    # Relationships
    subject = relationship("Subject", back_populates="classes")
    attendance_records = relationship("Attendance", back_populates="class_session", cascade="all, delete-orphan")


class Attendance(Base):
    """Attendance record model."""
    __tablename__ = "attendance"
    
    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False)
    class_id = Column(Integer, ForeignKey("classes.id"), nullable=False)
    time = Column(String, nullable=False)
    marked_at = Column(DateTime, default=datetime.utcnow)
    
    __table_args__ = (UniqueConstraint('student_id', 'class_id', name='_student_class_uc'),)
    
    student = relationship("Student", back_populates="attendance_records")
    class_session = relationship("Class", back_populates="attendance_records")


class Assignment(Base):
    """Assignment uploaded by teacher."""
    __tablename__ = "assignments"
    
    id = Column(Integer, primary_key=True, index=True)
    subject_id = Column(Integer, ForeignKey("subjects.id"), nullable=False)
    teacher_id = Column(Integer, ForeignKey("teachers.id"), nullable=False)
    title = Column(String, nullable=False)
    description = Column(Text, nullable=True)
    image_path = Column(String, nullable=True)
    due_date = Column(String, nullable=True)
    study_year = Column(String, nullable=False)
    section = Column(String, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    subject = relationship("Subject", back_populates="assignments")
    teacher = relationship("Teacher", back_populates="assignments")


class StudyMaterial(Base):
    """Study material uploaded by teacher."""
    __tablename__ = "study_materials"
    
    id = Column(Integer, primary_key=True, index=True)
    subject_id = Column(Integer, ForeignKey("subjects.id"), nullable=False)
    teacher_id = Column(Integer, ForeignKey("teachers.id"), nullable=False)
    title = Column(String, nullable=False)
    description = Column(Text, nullable=True)
    file_path = Column(String, nullable=False)
    file_type = Column(String, nullable=True)  # "pdf", "image", "doc"
    study_year = Column(String, nullable=False)
    section = Column(String, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    subject = relationship("Subject", back_populates="study_materials")
    teacher = relationship("Teacher", back_populates="study_materials")


class AuthToken(Base):
    """Authorization token model for professor access."""
    __tablename__ = "auth_tokens"
    
    id = Column(Integer, primary_key=True, index=True)
    token = Column(String, unique=True, index=True, nullable=False)
    professor_name = Column(String, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    is_active = Column(Boolean, default=True)
    
    # Relationship
    teacher = relationship("Teacher", back_populates="token", uselist=False)


class CollegeSettings(Base):
    """Dynamic college timing settings per section/year."""
    __tablename__ = "college_settings"
    
    id = Column(Integer, primary_key=True, index=True)
    study_year = Column(String, nullable=False)
    section = Column(String, nullable=False)
    college_start_time = Column(String, nullable=False)  # "08:30"
    college_end_time = Column(String, nullable=False)    # "16:30"
    total_periods = Column(Integer, default=8)
    period_duration_mins = Column(Integer, default=45)  # Default 45 mins per period
    timetable_published = Column(Boolean, default=False)  # Only show to students/teachers when True
    timetable_version = Column(Integer, default=0)  # Incremented on every timetable change for auto-refresh
    batches = Column(String, default='["A1", "A2", "B1", "B2"]')  # JSON string of batch names
    attendance_reset_date = Column(String, nullable=True)  # YYYY-MM-DD: attendance counts from this date onward (mid-term reset)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    __table_args__ = (UniqueConstraint('study_year', 'section', name='_college_settings_uc'),)


class PeriodSlot(Base):
    """Dynamic period/break slots for timetable."""
    __tablename__ = "period_slots"
    
    id = Column(Integer, primary_key=True, index=True)
    study_year = Column(String, nullable=False)
    section = Column(String, nullable=False)
    day_of_week = Column(Integer, nullable=True)  # 0=Monday, 5=Saturday. NULL = applies to all days (legacy)
    slot_number = Column(Integer, nullable=False)  # 1, 2, 3... order within the day
    slot_type = Column(String, nullable=False)     # "period" or "break" or "lunch"
    slot_name = Column(String, nullable=False)     # "Period 1", "Short Break", "Lunch"
    start_time = Column(String, nullable=False)    # "08:30"
    end_time = Column(String, nullable=False)      # "09:15"
    duration_mins = Column(Integer, nullable=False)
    parent_slot_id = Column(Integer, ForeignKey("period_slots.id"), nullable=True)  # For split periods
    is_split = Column(Boolean, default=False)      # True if this period is split
    split_index = Column(Integer, nullable=True)   # 1 or 2 for split periods (which part)
    
    __table_args__ = (UniqueConstraint('study_year', 'section', 'day_of_week', 'slot_number', 'split_index', name='_period_slot_uc'),)


class TimetableEntry(Base):
    """Actual timetable entries mapping period slots to subjects per day."""
    __tablename__ = "timetable_entries"
    
    id = Column(Integer, primary_key=True, index=True)
    study_year = Column(String, nullable=False)
    section = Column(String, nullable=False)
    day_of_week = Column(Integer, nullable=False)  # 0=Monday, 6=Sunday
    period_slot_id = Column(Integer, ForeignKey("period_slots.id"), nullable=False)
    subject_id = Column(Integer, ForeignKey("subjects.id"), nullable=True)
    teacher_id = Column(Integer, ForeignKey("teachers.id"), nullable=True)
    room = Column(String, nullable=True)
    notes = Column(String, nullable=True)  # Custom text/notes for the entry
    batch = Column(String, nullable=True)  # Sub-group: NULL=all, "A1", "A2", etc.
    
    # Unique constraint now includes batch to allow multiple entries per slot (one per batch)
    __table_args__ = (UniqueConstraint('study_year', 'section', 'day_of_week', 'period_slot_id', 'batch', name='_timetable_entry_batch_uc'),)
    
    period_slot = relationship("PeriodSlot")
    subject = relationship("Subject")
    teacher = relationship("Teacher")


class Marks(Base):
    """Student marks for midterm exams (Mid 1, Mid 2)."""
    __tablename__ = "marks"
    
    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False)
    subject_id = Column(Integer, ForeignKey("subjects.id"), nullable=False)
    teacher_id = Column(Integer, ForeignKey("teachers.id"), nullable=False)
    exam_type = Column(String, nullable=False)  # "mid1" or "mid2"
    marks = Column(Float, nullable=False)
    max_marks = Column(Float, default=30.0)  # Typically 30 marks for midterms
    study_year = Column(String, nullable=False)
    section = Column(String, nullable=False)
    remarks = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    __table_args__ = (UniqueConstraint('student_id', 'subject_id', 'exam_type', name='_student_subject_exam_uc'),)
    
    student = relationship("Student")
    subject = relationship("Subject")
    teacher = relationship("Teacher")


# Note: Branch class is defined at the top of this file


class LeaveApplication(Base):
    """Leave application submitted by student to batch admin."""
    __tablename__ = "leave_applications"
    
    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False)
    reason = Column(Text, nullable=False)  # No character limit
    start_date = Column(String, nullable=False)  # "2024-01-15"
    end_date = Column(String, nullable=False)  # "2024-01-17"
    certificate_path = Column(String, nullable=True)  # Medical/other certificate upload
    status = Column(String, default="pending")  # pending/approved/rejected
    batch_admin_id = Column(Integer, ForeignKey("teachers.id"), nullable=True)
    admin_notified = Column(Boolean, default=False)  # True when admin sees approved leave
    approved_dates = Column(Text, nullable=True)  # JSON list of dates attendance granted
    admin_remarks = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    processed_at = Column(DateTime, nullable=True)
    
    # Relationships
    student = relationship("Student", back_populates="leave_applications")
    batch_admin = relationship("Teacher", back_populates="processed_leaves")


class FacultyRating(Base):
    """Rating given by student after attendance is marked."""
    __tablename__ = "faculty_ratings"
    
    id = Column(Integer, primary_key=True, index=True)
    teacher_id = Column(Integer, ForeignKey("teachers.id"), nullable=False)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False)
    class_id = Column(Integer, ForeignKey("classes.id"), nullable=False)
    rating = Column(Integer, nullable=False)  # 1-10 scale
    comment = Column(Text, nullable=True)  # Optional comment from student
    created_at = Column(DateTime, default=datetime.utcnow)
    
    __table_args__ = (UniqueConstraint('student_id', 'class_id', name='_student_class_rating_uc'),)
    
    # Relationships
    teacher = relationship("Teacher", back_populates="faculty_ratings")
    student = relationship("Student", back_populates="faculty_ratings")
    class_session = relationship("Class")


class Notification(Base):
    """Notifications/Announcements from admin to students/teachers."""
    __tablename__ = "notifications"
    
    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False)
    message = Column(Text, nullable=False)
    document_path = Column(String, nullable=True)  # QR code, PDF attachment
    sender_type = Column(String, nullable=False)  # "admin", "super_admin"
    # Target filters
    target_type = Column(String, nullable=False)  # "all", "students", "teachers", "section"
    target_branch_id = Column(Integer, ForeignKey("branches.id"), nullable=True)
    target_year = Column(String, nullable=True)
    target_section = Column(String, nullable=True)
    target_student_id = Column(Integer, ForeignKey("students.id"), nullable=True)
    is_read = Column(Boolean, default=False)  # For tracking read status per user (simplified)
    created_at = Column(DateTime, default=datetime.utcnow)
    
    # Relationships
    target_branch = relationship("Branch")
    dismissals = relationship("DismissedNotification", cascade="all, delete-orphan", passive_deletes=True)


class DismissedNotification(Base):
    """Tracks which notifications a student/teacher has dismissed (per-user, not global)."""
    __tablename__ = "dismissed_notifications"
    
    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=True)
    teacher_id = Column(Integer, ForeignKey("teachers.id"), nullable=True)
    notification_id = Column(Integer, ForeignKey("notifications.id", ondelete="CASCADE"), nullable=False)
    dismissed_at = Column(DateTime, default=datetime.utcnow)
    
    __table_args__ = (UniqueConstraint('student_id', 'notification_id', name='_student_notification_dismiss_uc'),)


class AssignmentSubmission(Base):
    """Tracks which students have submitted assignments."""
    __tablename__ = "assignment_submissions"
    
    id = Column(Integer, primary_key=True, index=True)
    assignment_id = Column(Integer, ForeignKey("assignments.id"), nullable=False)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False)
    file_path = Column(String, nullable=True)  # Submitted file if any
    remarks = Column(String, nullable=True)
    submitted_at = Column(DateTime, default=datetime.utcnow)
    
    __table_args__ = (UniqueConstraint('assignment_id', 'student_id', name='_assignment_student_uc'),)
    
    # Relationships
    assignment = relationship("Assignment")
    student = relationship("Student", back_populates="assignment_submissions")



class BatchAdminAssignment(Base):
    """Many-to-many: links a teacher to a batch (branch + year + section) as a batch admin.
    Allows multiple batch admins per section."""
    __tablename__ = "batch_admin_assignments"

    id = Column(Integer, primary_key=True, index=True)
    teacher_id = Column(Integer, ForeignKey("teachers.id"), nullable=False)
    branch_id = Column(Integer, ForeignKey("branches.id"), nullable=False)
    study_year = Column(String, nullable=False)
    section = Column(String, nullable=False)
    assigned_at = Column(DateTime, default=datetime.utcnow)

    __table_args__ = (UniqueConstraint(
        'teacher_id', 'branch_id', 'study_year', 'section',
        name='_batch_admin_assignment_uc'
    ),)

    teacher = relationship("Teacher", back_populates="batch_admin_assignments")
    branch = relationship("Branch")
