"""Helper utility functions."""
import os
import base64
from typing import Tuple, Optional


def parse_filename(filepath: str) -> Tuple[Optional[str], str]:
    """
    Parses student filename format 'Roll_Name_ID.jpg' -> ('Roll', 'Name').
    Returns (None, filename) if format is invalid.
    
    Args:
        filepath: Path to the student image file
        
    Returns:
        Tuple of (roll_number, name) or (None, filename)
    """
    basename = os.path.basename(filepath)
    name_with_ext = os.path.splitext(basename)[0]
    
    parts = name_with_ext.split('_')
    if len(parts) >= 2:
        roll = parts[0]
        # If we have Roll_Name_ID, the name is the middle part
        if len(parts) >= 3:
            name = "_".join(parts[1:-1])
        else:
            name = parts[1]
        return roll, name
    return None, name_with_ext


def save_base64_image(base64_string: str, output_path: str) -> str:
    """
    Saves a base64 encoded image to disk.
    
    Args:
        base64_string: Base64 encoded image (with or without data URI prefix)
        output_path: Path where to save the image
        
    Returns:
        Path to the saved image
    """
    # Handle data URI format: "data:image/jpeg;base64,..."
    if "," in base64_string:
        header, encoded = base64_string.split(",", 1)
    else:
        encoded = base64_string
    
    # Decode and save
    missing_padding = len(encoded) % 4
    if missing_padding:
        encoded += '=' * (4 - missing_padding)
    
    binary_data = base64.b64decode(encoded)
    
    # Ensure directory exists
    os.makedirs(os.path.dirname(output_path) if os.path.dirname(output_path) else ".", exist_ok=True)
    
    with open(output_path, "wb") as f:
        f.write(binary_data)
    
    return output_path


def ensure_directories():
    """Create necessary directories if they don't exist."""
    from app.config import settings
    
    directories = [
        settings.DB_PATH,
        settings.ATTENDANCE_DATA_PATH,
        settings.TEMP_PATH
    ]
    
    for directory in directories:
        os.makedirs(directory, exist_ok=True)
