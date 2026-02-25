"""Database migration: Add batch columns to students and classes tables."""
from app.database import engine
from sqlalchemy import text

def run_migration():
    with engine.connect() as conn:
        # Add batch column to students
        conn.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS batch VARCHAR"))
        print("✅ Added 'batch' column to students table")

        # Add batch column to classes
        conn.execute(text("ALTER TABLE classes ADD COLUMN IF NOT EXISTS batch VARCHAR"))
        print("✅ Added 'batch' column to classes table")

        # Drop old unique constraint
        conn.execute(text("ALTER TABLE classes DROP CONSTRAINT IF EXISTS _period_date_section_year_uc"))
        print("✅ Dropped old unique constraint")

        # Add new unique constraint including batch
        conn.execute(text(
            "ALTER TABLE classes ADD CONSTRAINT _period_date_section_year_batch_uc "
            "UNIQUE (period, date, section, study_year, batch)"
        ))
        print("✅ Added new unique constraint with batch")

        conn.commit()
        print("\n🎉 Migration completed successfully!")

if __name__ == "__main__":
    run_migration()
