"""Copy of existing face_lib.py - DeepFace logic preserved exactly."""
import cv2
import pandas as pd
from deepface import DeepFace
import numpy as np
import os
from PIL import Image

# Configuration for Scalability - PRESERVED FROM ORIGINAL
MODEL_NAME = "ArcFace"         # Better accuracy for large datasets
DETECTOR_BACKEND = "retinaface" # Better for small faces / group photos

def convert_avif_to_jpg(img_path):
    """
    Converts AVIF image to JPG if needed.
    Returns path to JPG file (either converted or original).
    """
    if img_path.lower().endswith('.avif'):
        try:
            # Convert AVIF to JPG
            img = Image.open(img_path)
            jpg_path = img_path.rsplit('.', 1)[0] + '_converted.jpg'
            img.convert('RGB').save(jpg_path, 'JPEG')
            return jpg_path
        except Exception as e:
            print(f"Error converting AVIF: {e}")
            return img_path
    return img_path

def get_embeddings(img_path):
    """
    Generates face embeddings for a given image.
    """
    try:
        embedding_objs = DeepFace.represent(
            img_path=img_path, 
            model_name=MODEL_NAME, 
            detector_backend=DETECTOR_BACKEND, 
            enforce_detection=False
        )
        return [obj["embedding"] for obj in embedding_objs]
    except Exception as e:
        print(f"Error in get_embeddings: {e}")
        return []

def recognize_faces_in_group(img_path, db_path):
    """
    Detects ALL faces in a group photo and matches them against the database.
    Uses DeepFace's built-in multi-face processing.
    
    PRESERVED FROM ORIGINAL - NO CHANGES TO DEEPFACE CONFIGURATION
    """
    # Convert AVIF to JPG if needed
    img_path = convert_avif_to_jpg(img_path)
    
    print(f"Processing group photo with {DETECTOR_BACKEND} backend...")
    
    found_matches = []
    
    try:
        # DeepFace.find can detect multiple faces in source and match them
        # Returns a list of DataFrames, one for each face found in img_path
        results = DeepFace.find(
            img_path=img_path,
            db_path=db_path,
            model_name=MODEL_NAME,
            detector_backend=DETECTOR_BACKEND,
            enforce_detection=False,
            align=True,           
            expand_percentage=5,  # 5% padding helps with side views (like Ranveer)
            normalization='base', # Standard normalization for ArcFace
            silent=True,
            anti_spoofing=False
        )
        
        print(f"Detected {len(results)} potential faces in the frame.")
        
        for i, df in enumerate(results):
            if df.empty:
                print(f"  Face {i+1}: No candidates found in database.")
                continue
                
            # Sort by distance (should already be sorted)
            df = df.sort_values("distance")
            
            # Get top candidates
            best_match = df.iloc[0]
            identity = best_match['identity']
            best_dist = best_match['distance']
            
            # Calculate confidence gap if there's a second candidate
            second_dist = df.iloc[1]['distance'] if len(df) > 1 else 1.0
            gap = second_dist - best_dist
            
            # Display stats
            print(f"  Face {i+1} candidates:")
            for idx, row in df.head(2).iterrows():
                print(f"    - {os.path.basename(row['identity'])} (dist: {row['distance']:.4f})")
            
            # Acceptance Criteria (Precision Primary) - PRESERVED FROM ORIGINAL
            # 0.62 allows for slight side views (Ranveer) while rejecting strangers (Salman/Akshay)
            if best_dist < 0.62: 
                if gap >= 0.05 or len(df) == 1:
                    print(f"  ✓ Accepted: {os.path.basename(identity)} (gap: {gap:.4f})")
                    found_matches.append({
                        "face_idx": i,
                        "identity": identity,
                        "distance": best_dist
                    })
                else:
                    print(f"  ✗ Rejected: Ambiguous gap ({gap:.4f} < 0.05)")
            else:
                print(f"  ✗ Rejected: Distance too high ({best_dist:.4f} > 0.62)")
                
    except Exception as e:
        print(f"Error in recognize_faces_in_group: {e}")
        print("Note: If no faces are detected, ensure the image has visible faces.")
        
    return found_matches

def clear_all_caches(db_path):
    """
    Deletes all temporary files and DeepFace caches to ensure the next
    run starts fresh from the database.
    """
    print("\nCleaning up caches and temporary files...")
    
    # 1. Clear .pkl files in database
    if os.path.exists(db_path):
        for f in os.listdir(db_path):
            if f.endswith(".pkl"):
                try:
                    os.remove(os.path.join(db_path, f))
                    print(f"  Removed database cache: {f}")
                except: pass

    # 2. Clear temp faces and converted images in current directory
    for f in os.listdir("."):
        if f.startswith("temp_face_") and f.endswith(".jpg"):
            try:
                os.remove(f)
            except: pass
        if f.endswith("_converted.jpg"):
            try:
                os.remove(f)
                print(f"  Removed converted image: {f}")
            except: pass
            
    print("Cleanup complete. Ready for next session.")
