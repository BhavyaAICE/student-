"""Configuration settings for the application."""
from pydantic_settings import BaseSettings
from typing import Optional


class Settings(BaseSettings):
    """Application settings with environment variable support."""
    
    # Database Configuration
    DATABASE_URL: str = "postgresql://adnaan:admin123@localhost:5432/attendance_db"
    
    # Celery Configuration
    CELERY_BROKER_URL: str = "redis://localhost:6379/0"
    CELERY_RESULT_BACKEND: str = "redis://localhost:6379/0"
    
    # Security
    ADMIN_PASSWORD: str = "admin123"  # Default, override in .env
    SUPER_ADMIN_PASSWORD: str = "admin123"  # Default, override in .env
    SECRET_KEY: str = "super_secret_key_change_this"
    
    # Application Paths
    DB_PATH: str = "./database"
    ATTENDANCE_DATA_PATH: str = "./attendance_data"
    TEMP_PATH: str = "./temp"
    STATIC_PATH: str = "./static"
    
    # DeepFace Configuration (preserved from original)
    MODEL_NAME: str = "ArcFace"
    DETECTOR_BACKEND: str = "retinaface"
    
    class Config:
        env_file = ".env"
        case_sensitive = True


settings = Settings()
