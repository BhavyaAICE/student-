"""Copy of existing face_lib.py - DeepFace logic preserved exactly."""
import cv2
import pandas as pd
from deepface import DeepFace
import numpy as np
import os
from PIL import Image
from concurrent.futures import ThreadPoolExecutor, as_completed
import threading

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

def upscale_image_for_distant_faces(img_path, scale_factor=2):
    """
    Upscales image using super-resolution for better distant face detection.
    Uses OpenCV's EDSR (Enhanced Deep Super-Resolution) or bicubic interpolation.
    
    Args:
        img_path: Path to input image
        scale_factor: Upscaling factor (2x or 4x recommended)
    
    Returns:
        Path to upscaled image
    """
    try:
        img = cv2.imread(img_path)
        if img is None:
            return img_path
        
        h, w = img.shape[:2]
        
        # Only upscale if image is relatively small (to avoid huge files)
        # For 10m distance, faces are typically 40-80 pixels, so upscaling helps
        if h < 2000 or w < 2000:
            print(f"🔍 Upscaling image from {w}x{h} to {w*scale_factor}x{h*scale_factor} for better distant face detection...")
            
            # Method 1: Try OpenCV DNN Super Resolution (if available)
            try:
                # Use EDSR model for 2x upscaling (best quality)
                # Note: This requires pre-trained models, fallback to bicubic if not available
                sr = cv2.dnn_superres.DnnSuperResImpl_create()
                
                # Try to load EDSR model (you'd need to download this)
                # For now, we'll use high-quality bicubic interpolation
                raise NotImplementedError("Using fallback method")
                
            except:
                # Method 2: High-quality bicubic interpolation (works everywhere)
                new_width = int(w * scale_factor)
                new_height = int(h * scale_factor)
                upscaled = cv2.resize(img, (new_width, new_height), interpolation=cv2.INTER_CUBIC)
            
            # Apply sharpening to enhance facial features
            kernel = np.array([[-1,-1,-1],
                             [-1, 9,-1],
                             [-1,-1,-1]])
            upscaled = cv2.filter2D(upscaled, -1, kernel)
            
            # Save upscaled image
            base_name = os.path.splitext(img_path)[0]
            upscaled_path = f"{base_name}_upscaled_{scale_factor}x.jpg"
            cv2.imwrite(upscaled_path, upscaled, [cv2.IMWRITE_JPEG_QUALITY, 95])
            
            print(f"✅ Upscaling complete: {upscaled_path}")
            return upscaled_path
        else:
            print(f"ℹ️  Image already high-res ({w}x{h}), skipping upscaling")
            return img_path
            
    except Exception as e:
        print(f"⚠️  Error in upscaling: {e}, using original image")
        return img_path

def slice_image(img_path, output_dir=None):
    """
    Slices a high-res image into overlapping tiles to improve small face detection.
    Returns: List of paths to the tiles (and original image if small enough).
    """
    try:
        if output_dir is None:
            output_dir = os.path.dirname(img_path)
            
        img = cv2.imread(img_path)
        if img is None:
            return []
            
        h, w, _ = img.shape
        
        # If image is small, don't slice
        if h < 1000 and w < 1000:
            return []
            
        # Define 2x2 grid with overlap
        tiles = []
        
        # Calculate split points with 20% overlap
        mid_h = h // 2
        mid_w = w // 2
        overlap_h = int(h * 0.1) # 10% overlap each side
        overlap_w = int(w * 0.1)
        
        # Coordinates: y1, y2, x1, x2
        # Top-Left
        tiles.append((0, mid_h + overlap_h, 0, mid_w + overlap_w, "tl"))
        # Top-Right
        tiles.append((0, mid_h + overlap_h, mid_w - overlap_w, w, "tr"))
        # Bottom-Left
        tiles.append((mid_h - overlap_h, h, 0, mid_w + overlap_w, "bl"))
        # Bottom-Right
        tiles.append((mid_h - overlap_h, h, mid_w - overlap_w, w, "br"))
        
        tile_paths = []
        base_name = os.path.splitext(os.path.basename(img_path))[0]
        
        for y1, y2, x1, x2, suffix in tiles:
            tile = img[y1:y2, x1:x2]
            tile_path = os.path.join(output_dir, f"temp_tile_{base_name}_{suffix}.jpg")
            cv2.imwrite(tile_path, tile)
            tile_paths.append(tile_path)
            
        return tile_paths
        
    except Exception as e:
        print(f"Error slicing image: {e}")
        return []

def process_single_image(current_img_path, db_path, img_path, processed_identities, lock):
    """Process a single image (or tile) for face recognition."""
    is_tile = current_img_path != img_path
    print(f"Processing {'tile' if is_tile else 'full image'}: {os.path.basename(current_img_path)}...")
    
    try:
        results = DeepFace.find(
            img_path=current_img_path,
            db_path=db_path,
            model_name=MODEL_NAME,
            detector_backend=DETECTOR_BACKEND,
            enforce_detection=False,
            align=True,           
            expand_percentage=10 if is_tile else 5,  # More context for tiles
            normalization='base',
            silent=True,
            anti_spoofing=False
        )
        
        local_matches = {}
        for i, df in enumerate(results):
            if df.empty: continue

            df = df.sort_values("distance")
            best_match = df.iloc[0]
            identity = best_match['identity']
            best_dist = best_match['distance']
            
            # Check 2nd candidate gap
            second_dist = df.iloc[1]['distance'] if len(df) > 1 else 1.0
            gap = second_dist - best_dist
            
            # Apply Thresholds (confidence-tiered matching)
            if best_dist < 0.50:
                # High confidence — no gap needed
                local_matches[identity] = (best_dist, i)
                print(f"  ✓ Found: {os.path.basename(identity)} (dist: {best_dist:.4f}, tier: HIGH)")
            elif best_dist < 0.68:
                if gap >= 0.03 or len(df) == 1:
                    local_matches[identity] = (best_dist, i)
                    print(f"  ✓ Found: {os.path.basename(identity)} (dist: {best_dist:.4f}, tier: NORMAL)")
        
        # Thread-safe update of shared dictionary
        with lock:
            for identity, (dist, idx) in local_matches.items():
                if identity in processed_identities:
                    existing_dist, _ = processed_identities[identity]
                    if dist < existing_dist:
                        processed_identities[identity] = (dist, idx)
                else:
                    processed_identities[identity] = (dist, idx)
                    
    except Exception as e:
        print(f"Error processing {os.path.basename(current_img_path)}: {e}")


def recognize_faces_with_embeddings(img_path, student_embeddings, already_marked_rolls=None):
    """
    Fast face recognition using pre-computed embeddings.
    
    Pipeline:
    1. Detect faces in the group photo (original image — NO preprocessing)
    2. If few faces found, retry with upscaled image for small/distant faces
    3. Compute embeddings for detected faces
    4. Compare against pre-computed DB embeddings via cosine distance
    
    IMPORTANT: We do NOT preprocess (CLAHE, denoise) the image because the DB
    embeddings were computed from raw registration photos. Preprocessing changes
    pixel values → different embeddings → worse matching.
    
    Args:
        img_path: Path to the group photo
        student_embeddings: List of dicts with 'college_id', 'student_id', 'embedding'
        already_marked_rolls: Set of college_ids to skip
        
    Returns:
        List of match dicts: {'face_idx', 'identity', 'college_id', 'student_id', 'distance'}
    """
    import json
    
    if not student_embeddings:
        print("⚠️ No pre-computed embeddings provided, returning empty")
        return []
    
    # Convert AVIF to JPG if needed
    img_path = convert_avif_to_jpg(img_path)
    
    print(f"\n{'='*60}")
    print(f"🚀 FACE RECOGNITION STARTING")
    print(f"   Image: {img_path}")
    print(f"   DB students: {len(student_embeddings)}")
    print(f"{'='*60}")
    
    # ── Step 1: Detect faces on ORIGINAL image (no preprocessing!) ──
    detected_faces = _detect_faces_aggressive(img_path)
    
    if not detected_faces:
        print("❌ No faces detected at all")
        return []
    
    # ── Step 2: Build DB embedding matrix ──
    db_college_ids = []
    db_student_ids = []
    db_embeddings = []
    
    for s in student_embeddings:
        emb = s['embedding']
        if isinstance(emb, str):
            emb = json.loads(emb)
        db_embeddings.append(emb)
        db_college_ids.append(s['college_id'])
        db_student_ids.append(s['student_id'])
    
    db_matrix = np.array(db_embeddings, dtype=np.float32)
    db_norms = np.linalg.norm(db_matrix, axis=1, keepdims=True)
    db_norms[db_norms == 0] = 1
    db_matrix_norm = db_matrix / db_norms
    
    # ── Step 3: Match each detected face against DB ──
    found_matches = []
    matched_student_ids = set()
    
    # Thresholds — tuned for ArcFace + cosine distance
    DIST_HIGH_CONF = 0.50    # Very strong match, no gap check
    DIST_THRESHOLD  = 0.68   # Standard threshold for ArcFace cosine
    GAP_THRESHOLD   = 0.03   # Min gap between 1st and 2nd best
    
    print(f"\n📊 MATCHING {len(detected_faces)} detected faces:")
    print(f"   Thresholds: high_conf<{DIST_HIGH_CONF}, normal<{DIST_THRESHOLD}, gap>={GAP_THRESHOLD}")
    print(f"   {'-'*50}")
    
    for face_idx, face_obj in enumerate(detected_faces):
        face_emb = np.array(face_obj['embedding'], dtype=np.float32)
        face_norm = np.linalg.norm(face_emb)
        if face_norm == 0:
            print(f"   Face {face_idx}: ⚠️ zero-norm embedding, skipping")
            continue
        face_emb_norm = face_emb / face_norm
        
        # Compute distances to all DB embeddings
        similarities = db_matrix_norm @ face_emb_norm
        distances = 1 - similarities
        
        sorted_indices = np.argsort(distances)
        best_idx = sorted_indices[0]
        best_dist = float(distances[best_idx])
        second_dist = float(distances[sorted_indices[1]]) if len(sorted_indices) > 1 else 1.0
        gap = second_dist - best_dist
        
        best_id = db_college_ids[best_idx]
        
        # Get face region info for debugging
        face_area = face_obj.get('facial_area', {})
        face_w = face_area.get('w', 0)
        face_h = face_area.get('h', 0)
        face_conf = face_obj.get('face_confidence', 0)
        
        # Decision logic
        accept = False
        tier = ""
        reason = ""
        
        if best_dist < DIST_HIGH_CONF:
            accept = True
            tier = "HIGH"
        elif best_dist < DIST_THRESHOLD:
            if gap >= GAP_THRESHOLD or len(sorted_indices) == 1:
                accept = True
                tier = "NORMAL"
            else:
                reason = f"gap {gap:.3f} < {GAP_THRESHOLD}"
        else:
            reason = f"dist {best_dist:.3f} >= {DIST_THRESHOLD}"
        
        # Log EVERY face (accepted or not) for debugging
        status = "✓" if accept else "✗"
        print(f"   Face {face_idx}: {status} best={best_id} dist={best_dist:.4f} gap={gap:.4f} "
              f"size={face_w}x{face_h} conf={face_conf:.2f} "
              f"{'['+tier+']' if accept else '[REJECTED: '+reason+']'}")
        
        if not accept:
            continue
            
        matched_college_id = db_college_ids[best_idx]
        matched_student_id = db_student_ids[best_idx]
        
        # Skip already-marked students
        if already_marked_rolls and matched_college_id in already_marked_rolls:
            print(f"           ⏭️ already marked, skipping")
            continue
        
        # Skip duplicate matches
        if matched_student_id in matched_student_ids:
            print(f"           ⏭️ duplicate match, skipping")
            continue
        
        matched_student_ids.add(matched_student_id)
        found_matches.append({
            'face_idx': face_idx,
            'identity': matched_college_id,
            'college_id': matched_college_id,
            'student_id': matched_student_id,
            'distance': best_dist
        })
    
    print(f"\n{'='*60}")
    print(f"✅ RESULT: {len(found_matches)} matches from {len(detected_faces)} detected faces")
    print(f"{'='*60}\n")
    return found_matches


def recognize_faces_batch_with_embeddings(image_paths, student_embeddings, already_marked_rolls=None):
    """
    Batch face recognition across MULTIPLE images.

    Processes all images' face detection in parallel, then matches all
    detected faces against the DB embedding matrix in one vectorized pass.
    This is much faster than processing images sequentially.

    Args:
        image_paths: List of paths to group photos
        student_embeddings: List of dicts with 'college_id', 'student_id', 'embedding'
        already_marked_rolls: Set of college_ids to skip

    Returns:
        List of match dicts: {'face_idx', 'identity', 'college_id', 'student_id', 'distance'}
    """
    import json
    from concurrent.futures import ThreadPoolExecutor, as_completed
    import time

    if not student_embeddings:
        print("⚠️ No pre-computed embeddings provided, returning empty")
        return []

    if not image_paths:
        print("⚠️ No images provided, returning empty")
        return []

    start_time = time.time()

    print(f"\n{'='*60}")
    print(f"🚀 BATCH FACE RECOGNITION — {len(image_paths)} images")
    print(f"   DB students: {len(student_embeddings)}")
    print(f"{'='*60}")

    # ── Step 1: Build DB embedding matrix ONCE ──
    db_college_ids = []
    db_student_ids = []
    db_embeddings = []

    for s in student_embeddings:
        emb = s['embedding']
        if isinstance(emb, str):
            emb = json.loads(emb)
        db_embeddings.append(emb)
        db_college_ids.append(s['college_id'])
        db_student_ids.append(s['student_id'])

    db_matrix = np.array(db_embeddings, dtype=np.float32)
    db_norms = np.linalg.norm(db_matrix, axis=1, keepdims=True)
    db_norms[db_norms == 0] = 1
    db_matrix_norm = db_matrix / db_norms

    print(f"   ✅ DB matrix built: {db_matrix_norm.shape}")

    # ── Step 2: Detect faces from ALL images in parallel ──
    # Convert AVIF images first
    converted_paths = [convert_avif_to_jpg(p) for p in image_paths]

    all_detected_faces = []

    def detect_single_image(img_path, img_idx):
        """Detect faces in one image (run in thread)."""
        print(f"\n   📷 Image {img_idx + 1}/{len(converted_paths)}: {os.path.basename(img_path)}")
        faces = _detect_faces_aggressive(img_path)
        return faces

    # Use ThreadPoolExecutor for parallel detection
    # Limit workers to avoid GPU memory issues
    max_workers = min(len(converted_paths), 3)
    with ThreadPoolExecutor(max_workers=max_workers) as executor:
        future_to_idx = {
            executor.submit(detect_single_image, path, idx): idx
            for idx, path in enumerate(converted_paths)
        }

        results = [None] * len(converted_paths)
        for future in as_completed(future_to_idx):
            idx = future_to_idx[future]
            try:
                results[idx] = future.result()
            except Exception as e:
                print(f"   ❌ Image {idx + 1} detection failed: {e}")
                results[idx] = []

    # Collect all faces
    for idx, faces in enumerate(results):
        if faces:
            all_detected_faces.extend(faces)
            print(f"   📷 Image {idx + 1}: {len(faces)} faces detected")

    detect_time = time.time() - start_time
    print(f"\n   ⏱️ Detection complete: {len(all_detected_faces)} total faces in {detect_time:.1f}s")

    if not all_detected_faces:
        print("❌ No faces detected in any image")
        return []

    # ── Step 3: Match ALL faces against DB in one vectorized pass ──
    match_start = time.time()

    # Thresholds — same as single-image version
    DIST_HIGH_CONF = 0.50
    DIST_THRESHOLD = 0.68
    GAP_THRESHOLD = 0.03

    found_matches = []
    matched_student_ids = set()

    # Build face embedding matrix for batch similarity computation
    face_embeddings = []
    valid_face_indices = []

    for face_idx, face_obj in enumerate(all_detected_faces):
        face_emb = np.array(face_obj['embedding'], dtype=np.float32)
        face_norm = np.linalg.norm(face_emb)
        if face_norm == 0:
            continue
        face_embeddings.append(face_emb / face_norm)
        valid_face_indices.append(face_idx)

    if not face_embeddings:
        print("❌ No valid face embeddings")
        return []

    # Vectorized cosine distance: all faces × all DB students at once
    face_matrix = np.array(face_embeddings, dtype=np.float32)  # (N_faces, 512)
    similarity_matrix = face_matrix @ db_matrix_norm.T             # (N_faces, N_students)
    distance_matrix = 1.0 - similarity_matrix                      # (N_faces, N_students)

    print(f"   📊 MATCHING {len(face_embeddings)} faces × {len(db_college_ids)} students:")
    print(f"   Thresholds: high_conf<{DIST_HIGH_CONF}, normal<{DIST_THRESHOLD}, gap>={GAP_THRESHOLD}")

    for i, face_idx in enumerate(valid_face_indices):
        distances = distance_matrix[i]
        sorted_indices = np.argsort(distances)
        best_idx = sorted_indices[0]
        best_dist = float(distances[best_idx])
        second_dist = float(distances[sorted_indices[1]]) if len(sorted_indices) > 1 else 1.0
        gap = second_dist - best_dist

        face_obj = all_detected_faces[face_idx]
        face_area = face_obj.get('facial_area', {})
        face_conf = face_obj.get('face_confidence', 0)

        # Decision logic — same tiers as single-image
        accept = False
        tier = ""

        if best_dist < DIST_HIGH_CONF:
            accept = True
            tier = "HIGH"
        elif best_dist < DIST_THRESHOLD:
            if gap >= GAP_THRESHOLD or len(sorted_indices) == 1:
                accept = True
                tier = "NORMAL"

        if not accept:
            continue

        matched_college_id = db_college_ids[best_idx]
        matched_student_id = db_student_ids[best_idx]

        if already_marked_rolls and matched_college_id in already_marked_rolls:
            continue

        # Skip duplicate matches (same student detected in multiple photos)
        if matched_student_id in matched_student_ids:
            continue

        matched_student_ids.add(matched_student_id)
        found_matches.append({
            'face_idx': face_idx,
            'identity': matched_college_id,
            'college_id': matched_college_id,
            'student_id': matched_student_id,
            'distance': best_dist
        })

        print(f"   ✓ {matched_college_id} dist={best_dist:.4f} [{tier}]")

    match_time = time.time() - match_start
    total_time = time.time() - start_time

    print(f"\n{'='*60}")
    print(f"✅ BATCH RESULT: {len(found_matches)} matches from {len(all_detected_faces)} faces across {len(image_paths)} images")
    print(f"   ⏱️ Detect: {detect_time:.1f}s | Match: {match_time:.1f}s | Total: {total_time:.1f}s")
    print(f"{'='*60}\n")
    return found_matches


def _detect_faces_aggressive(img_path):
    """
    Aggressive multi-pass face detection for group photos of 65+ students.
    
    Strategy:
    - Pass 1: Original image (fast, catches large faces)
    - Pass 2: Upscaled image (smart scale based on resolution, catches small faces)
    - Pass 3: Image tiling — split into overlapping quadrants, detect in each
    
    Uses whichever single pass found the most faces.
    For tiling, merges unique faces from tiles with the best full-image pass.
    """
    img = cv2.imread(img_path)
    if img is None:
        print(f"   ❌ Could not read image: {img_path}")
        return []
    
    h, w = img.shape[:2]
    print(f"   📐 Image size: {w}x{h}")
    
    best_faces = []
    temp_files = []  # Track files to cleanup
    
    # ── Pass 1: Original image ──
    try:
        faces_p1 = DeepFace.represent(
            img_path=img_path,
            model_name=MODEL_NAME,
            detector_backend=DETECTOR_BACKEND,
            enforce_detection=False,
            align=True
        )
        print(f"   🔍 Pass 1 (original): {len(faces_p1)} faces")
        if len(faces_p1) > len(best_faces):
            best_faces = faces_p1
    except Exception as e:
        print(f"   ❌ Pass 1 failed: {e}")
    
    if not best_faces:
        return []
    
    # ── Pass 2: Smart upscale (only if image isn't already huge) ──
    # For a 4032x3024 phone photo with 65 faces, each face is ~60px wide
    # Upscaling to make faces ~120px dramatically improves detection
    if w < 5000 and h < 4000:
        # Smart scale: aim for faces to be at least 100px wide
        # Rough estimate: face width ≈ image_width / sqrt(num_expected_faces * 2)
        scale = min(2.0, max(1.3, 3000 / max(w, 1)))
        
        try:
            upscaled = cv2.resize(img, (int(w * scale), int(h * scale)),
                                   interpolation=cv2.INTER_CUBIC)
            up_path = os.path.splitext(img_path)[0] + '_upscaled_detect.jpg'
            cv2.imwrite(up_path, upscaled, [cv2.IMWRITE_JPEG_QUALITY, 92])
            temp_files.append(up_path)
            
            faces_p2 = DeepFace.represent(
                img_path=up_path,
                model_name=MODEL_NAME,
                detector_backend=DETECTOR_BACKEND,
                enforce_detection=False,
                align=True
            )
            print(f"   🔍 Pass 2 (upscaled {scale:.1f}x → {int(w*scale)}x{int(h*scale)}): {len(faces_p2)} faces")
            
            if len(faces_p2) > len(best_faces):
                best_faces = faces_p2
                print(f"   ✅ Using upscaled results ({len(best_faces)} faces)")
        except Exception as e:
            print(f"   ⚠️ Pass 2 failed: {e}")
    
    # ── Pass 3: Tiling (split into overlapping quadrants) ──
    # Critical for 65 faces — faces at edges/corners are often missed in full-image
    if len(best_faces) < 60:  # If we haven't found most of the expected faces
        try:
            tile_faces = _detect_with_tiling(img, img_path, temp_files)
            if tile_faces:
                # Merge tile faces with best full-image faces
                merged = _merge_face_results(best_faces, tile_faces, w, h)
                if len(merged) > len(best_faces):
                    print(f"   ✅ Tiling found {len(merged) - len(best_faces)} additional faces")
                    best_faces = merged
        except Exception as e:
            print(f"   ⚠️ Tiling pass failed: {e}")
    
    # Cleanup temp files
    for f in temp_files:
        try:
            os.remove(f)
        except:
            pass
    
    # Filter out low-confidence ghost detections
    if best_faces:
        filtered = [f for f in best_faces if f.get('face_confidence', 1.0) > 0.5]
        if len(filtered) < len(best_faces):
            print(f"   🧹 Filtered {len(best_faces) - len(filtered)} low-confidence detections")
            best_faces = filtered if filtered else best_faces
    
    print(f"   📊 Final detection: {len(best_faces)} faces")
    return best_faces


def _detect_with_tiling(img, img_path, temp_files):
    """
    Split image into overlapping tiles and detect faces in each.
    Helps catch small faces that RetinaFace misses in full-image mode.
    
    Grid: 2x3 (2 rows, 3 columns) with 20% overlap — good for classroom rows.
    """
    h, w = img.shape[:2]
    all_tile_faces = []
    
    # Define grid
    rows, cols = 2, 3
    overlap = 0.2  # 20% overlap between tiles
    
    tile_h = h // rows
    tile_w = w // cols
    overlap_h = int(tile_h * overlap)
    overlap_w = int(tile_w * overlap)
    
    base = os.path.splitext(img_path)[0]
    
    for r in range(rows):
        for c in range(cols):
            y1 = max(0, r * tile_h - overlap_h)
            y2 = min(h, (r + 1) * tile_h + overlap_h)
            x1 = max(0, c * tile_w - overlap_w)
            x2 = min(w, (c + 1) * tile_w + overlap_w)
            
            tile = img[y1:y2, x1:x2]
            tile_path = f"{base}_tile_{r}_{c}.jpg"
            cv2.imwrite(tile_path, tile, [cv2.IMWRITE_JPEG_QUALITY, 92])
            temp_files.append(tile_path)
            
            try:
                tile_results = DeepFace.represent(
                    img_path=tile_path,
                    model_name=MODEL_NAME,
                    detector_backend=DETECTOR_BACKEND,
                    enforce_detection=False,
                    align=True
                )
                
                # Remap face coordinates back to full image space
                for face in tile_results:
                    fa = face.get('facial_area', {})
                    fa['x'] = fa.get('x', 0) + x1
                    fa['y'] = fa.get('y', 0) + y1
                    face['facial_area'] = fa
                    face['_from_tile'] = True
                
                all_tile_faces.extend(tile_results)
                if tile_results:
                    print(f"      Tile [{r},{c}]: {len(tile_results)} faces")
            except Exception as e:
                print(f"      Tile [{r},{c}]: failed ({e})")
    
    print(f"   🧩 Tiling total (raw): {len(all_tile_faces)} faces")
    return all_tile_faces


def _merge_face_results(full_faces, tile_faces, img_w, img_h):
    """
    Merge face results from full-image and tiled detection.
    Deduplicates by checking if face centers are close (within 15% of face size).
    """
    merged = list(full_faces)  # Start with full-image results
    
    for tf in tile_faces:
        tf_area = tf.get('facial_area', {})
        tf_cx = tf_area.get('x', 0) + tf_area.get('w', 0) / 2
        tf_cy = tf_area.get('y', 0) + tf_area.get('h', 0) / 2
        tf_size = max(tf_area.get('w', 30), tf_area.get('h', 30))
        
        # Check if this face already exists in merged results
        is_duplicate = False
        threshold = tf_size * 0.6  # Face centers must be within 60% of face size
        
        for mf in merged:
            mf_area = mf.get('facial_area', {})
            mf_cx = mf_area.get('x', 0) + mf_area.get('w', 0) / 2
            mf_cy = mf_area.get('y', 0) + mf_area.get('h', 0) / 2
            
            dist = ((tf_cx - mf_cx) ** 2 + (tf_cy - mf_cy) ** 2) ** 0.5
            if dist < threshold:
                is_duplicate = True
                break
        
        if not is_duplicate:
            merged.append(tf)
    
    return merged

def recognize_faces_in_group(img_path, db_path, already_marked_rolls=None, enable_upscaling=True):
    """
    Detects ALL faces in a group photo and matches them against the database.
    Uses DeepFace's built-in multi-face processing with batch optimization.
    
    OPTIMIZATIONS:
    - Super-resolution upscaling for distant faces (10m+)
    - Batch processing with ThreadPoolExecutor for parallel face recognition
    - Pre-filtering to skip already-marked students
    
    Args:
        img_path: Path to group photo
        db_path: Path to student database
        already_marked_rolls: Set of roll numbers already marked (for filtering)
        enable_upscaling: Whether to upscale image for better distant face detection
    """
    # Convert AVIF to JPG if needed
    img_path = convert_avif_to_jpg(img_path)
    
    # OPTIMIZATION: Super-resolution upscaling for distant faces
    upscaled_path = None
    if enable_upscaling:
        upscaled_path = upscale_image_for_distant_faces(img_path, scale_factor=2)
        if upscaled_path != img_path:
            # Use upscaled image for processing
            img_path = upscaled_path
    
    # Create a list of images to process: [Original, Tile1, Tile2, Tile3, Tile4]
    images_to_process = [img_path]
    tiles = slice_image(img_path)
    if tiles:
        print(f"Sliced image into {len(tiles)} tiles for better detection.")
        images_to_process.extend(tiles)

    processed_identities = {}  # Key: identity_path, Value: (distance, face_idx)
    lock = threading.Lock()  # Thread-safe access to shared dictionary
    
    # Pre-warm DeepFace models (load once before processing tiles)
    try:
        print("\n🔄 Pre-loading face recognition models...")
        DeepFace.build_model(MODEL_NAME)
        print("✅ Models loaded successfully")
    except Exception as e:
        print(f"⚠️  Model pre-load warning: {e}")
    
    # Process images sequentially to avoid memory crash from parallel model loading
    # On CPU, parallel processing causes OOM when each thread loads ~500MB models
    max_workers = 1
    
    print(f"\n🚀 Processing {len(images_to_process)} image(s) sequentially...")
    with ThreadPoolExecutor(max_workers=max_workers) as executor:
        futures = [
            executor.submit(process_single_image, img, db_path, img_path, processed_identities, lock)
            for img in images_to_process
        ]
        
        # Wait for all to complete
        for future in as_completed(futures):
            try:
                future.result()
            except Exception as e:
                print(f"Thread error: {e}")

    # OPTIMIZATION 2: Filter out already-marked students
    found_matches = []
    skipped_count = 0
    
    for identity, (dist, idx) in processed_identities.items():
        # Extract college_id from filename to check against already-marked set
        if already_marked_rolls:
            filename = os.path.basename(identity)
            name_without_ext = os.path.splitext(filename)[0]
            # Images saved as collegeId_uuid.ext — college_id is before first underscore
            college_id = name_without_ext.split('_')[0] if '_' in name_without_ext else name_without_ext
            
            if college_id in already_marked_rolls:
                skipped_count += 1
                print(f"  ⏭️  Skipped (already marked): {college_id}")
                continue
        
        found_matches.append({
            "face_idx": idx,
            "identity": identity,
            "distance": dist
        })

    # Cleanup tiles
    for tile in tiles:
        try:
            if os.path.exists(tile):
                os.remove(tile)
        except: pass
    
    # Cleanup upscaled image
    if upscaled_path and upscaled_path != img_path and os.path.exists(upscaled_path):
        try:
            os.remove(upscaled_path)
            print(f"🗑️  Cleaned up upscaled image")
        except: pass

    print(f"\n✅ Final Count: {len(found_matches)} unique faces identified")
    if skipped_count > 0:
        print(f"⏭️  Skipped: {skipped_count} already marked students")
    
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

    # 3. Clear ./temp directory (orphaned attendance photos)
    temp_dir = "./temp"
    if os.path.exists(temp_dir):
        for f in os.listdir(temp_dir):
            filepath = os.path.join(temp_dir, f)
            try:
                if os.path.isfile(filepath):
                    os.remove(filepath)
                    print(f"  Removed temp file: {f}")
            except: pass

    # 4. Clear leftover filtered_db_ temp directories (from crashed sessions)
    import glob, shutil, tempfile as _tempfile
    temp_root = _tempfile.gettempdir()
    for d in glob.glob(os.path.join(temp_root, "filtered_db_*")):
        try:
            if os.path.isdir(d):
                shutil.rmtree(d)
                print(f"  Removed leftover filtered DB: {os.path.basename(d)}")
        except: pass

    # 5. Clear old exported reports (older than 7 days)
    reports_dir = "./uploads/reports"
    if os.path.exists(reports_dir):
        import time
        cutoff = time.time() - (7 * 86400)
        for f in os.listdir(reports_dir):
            filepath = os.path.join(reports_dir, f)
            try:
                if os.path.isfile(filepath) and os.path.getmtime(filepath) < cutoff:
                    os.remove(filepath)
                    print(f"  Removed old report: {f}")
            except: pass

    print("Cleanup complete. Ready for next session.")
