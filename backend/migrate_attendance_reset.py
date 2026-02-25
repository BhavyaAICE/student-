"""Migration: Add attendance_reset_date column to college_settings table.
Works with both SQLite and PostgreSQL via SQLAlchemy.
"""
from sqlalchemy import text
from app.database import engine

def migrate():
    with engine.connect() as conn:
        # Check if column already exists
        try:
            conn.execute(text("SELECT attendance_reset_date FROM college_settings LIMIT 1"))
            print("✅ Column 'attendance_reset_date' already exists — nothing to do.")
        except Exception:
            conn.execute(text("""
                ALTER TABLE college_settings
                ADD COLUMN attendance_reset_date VARCHAR DEFAULT NULL
            """))
            conn.commit()
            print("✅ Added 'attendance_reset_date' column to college_settings table.")

if __name__ == "__main__":
    migrate()
