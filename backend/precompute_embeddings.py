"""
Pre-compute face embeddings for all students who have images but no embeddings.
This enables the FAST recognition path (~1-2s) instead of the SLOW DeepFace fallback (~2+ min).
"""
import json
import os
import sys

# Add parent to path
sys.path.insert(0, os.path.dirname(__file__))

from app.database import SessionLocal
from app.models.schemas import Student


def precompute_all_embeddings():
    """Generate and store face embeddings for all students missing them."""
    # Import DeepFace lazily to show progress
    print("🔄 Loading face recognition models (first time may take a minute)...")
    from app.utils.face_lib import get_embeddings
    
    db = SessionLocal()
    try:
        # Get all students with images but no embeddings
        students = db.query(Student).filter(
            Student.image_path.isnot(None),
            Student.face_embedding.is_(None)
        ).all()
        
        total = len(students)
        if total == 0:
            print("✅ All students already have embeddings! Nothing to do.")
            return
        
        print(f"📋 Found {total} students needing embeddings\n")
        
        success = 0
        failed = 0
        
        for i, student in enumerate(students, 1):
            img_path = student.image_path
            
            # Check if image exists
            if not os.path.exists(img_path):
                print(f"  [{i}/{total}] ⚠️  {student.name} ({student.college_id}) — image not found: {img_path}")
                failed += 1
                continue
            
            print(f"  [{i}/{total}] Processing {student.name} ({student.college_id})...", end=" ", flush=True)
            
            try:
                embeddings = get_embeddings(img_path)
                
                if embeddings and len(embeddings) > 0:
                    # Store the first (primary) face embedding as JSON
                    student.face_embedding = json.dumps(embeddings[0])
                    db.commit()
                    print(f"✅ ({len(embeddings[0])} dims)")
                    success += 1
                else:
                    print(f"❌ No face detected")
                    failed += 1
            except Exception as e:
                print(f"❌ Error: {e}")
                failed += 1
                db.rollback()
        
        print(f"\n{'='*50}")
        print(f"✅ Success: {success}/{total}")
        if failed:
            print(f"❌ Failed:  {failed}/{total}")
        print(f"{'='*50}")
        print(f"\n🚀 Face recognition will now use the FAST path (~1-2 seconds per scan)")
        
    finally:
        db.close()


if __name__ == "__main__":
    precompute_all_embeddings()
