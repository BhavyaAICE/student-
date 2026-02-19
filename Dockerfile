# Use Python 3.10
FROM python:3.10-slim

# Install system dependencies (for OpenCV and Postgres)
RUN apt-get update && apt-get install -y \
    libgl1-mesa-glx \
    libglib2.0-0 \
    libpq-dev \
    gcc \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Set working directory
WORKDIR /app

# Copy requirements from backend (has all dependencies)
COPY backend/requirements.txt .

# Install Python dependencies
# Note: DeepFace installs TensorFlow which is large
RUN pip install --no-cache-dir -r requirements.txt

# Copy backend application code
COPY backend/app ./app

# Copy root-level files needed by the app
COPY backend/.env .env

# Create directories for runtime data
RUN mkdir -p database temp attendance_data static/student_images uploads/reports uploads/notifications uploads/leaves logs backups

# Expose port
EXPOSE 8000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --retries=3 --start-period=40s \
    CMD curl -f http://localhost:8000/docs || exit 1

# Command to run application
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
