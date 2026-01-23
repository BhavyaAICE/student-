# Use Python 3.10
FROM python:3.10-slim

# Install system dependencies (for OpenCV and Postgres)
RUN apt-get update && apt-get install -y \
    libgl1-mesa-glx \
    libglib2.0-0 \
    libpq-dev \
    gcc \
    && rm -rf /var/lib/apt/lists/*

# Set working directory
WORKDIR /app

# Copy requirements
COPY requirements.txt .

# Install Python dependencies
# Note: DeepFace installs TensorFlow which is large
RUN pip install --no-cache-dir -r requirements.txt

# Copy application code
COPY . .

# Create directories for images and data
RUN mkdir -p database temp attendance_data static/student_images

# Expose port
EXPOSE 8000

# Command to run application
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
