#!/bin/bash

# Student Attendance System - Development Setup Script
# This script helps you run Redis, Celery, and FastAPI in separate terminals

set -e  # Exit on error

echo "========================================="
echo "Student Attendance System - Dev Setup"
echo "========================================="
echo ""

# Colors for output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Check if Redis is installed
echo -e "${YELLOW}Checking dependencies...${NC}"
if ! command -v redis-server &> /dev/null; then
    echo -e "${RED}❌ Redis is not installed!${NC}"
    echo "Please install Redis first:"
    echo "  macOS: brew install redis"
    echo "  Ubuntu: sudo apt-get install redis-server"
    exit 1
fi

# Check if Python virtual environment exists
if [ ! -d "venv" ]; then
    echo -e "${YELLOW}Creating Python virtual environment...${NC}"
    python3 -m venv venv
fi

# Activate virtual environment
echo -e "${YELLOW}Activating virtual environment...${NC}"
source venv/bin/activate

# Install dependencies
echo -e "${YELLOW}Installing Python dependencies...${NC}"
pip install --upgrade pip
pip install -r requirements.txt

# Create .env file if it doesn't exist
if [ ! -f ".env" ]; then
    echo -e "${YELLOW}Creating .env file from template...${NC}"
    cp .env.example .env
fi

echo ""
echo -e "${GREEN}✅ Setup complete!${NC}"
echo ""
echo "========================================="
echo "To run the application, open 3 terminals:"
echo "========================================="
echo ""
echo -e "${GREEN}Terminal 1 - Redis Server:${NC}"
echo "  redis-server"
echo ""
echo -e "${GREEN}Terminal 2 - Celery Worker:${NC}"
echo "  source venv/bin/activate"
echo "  celery -A app.tasks.face_recognition worker --loglevel=info"
echo ""
echo -e "${GREEN}Terminal 3 - FastAPI Server:${NC}"
echo "  source venv/bin/activate"
echo "  uvicorn app.main:app --reload --port 8000"
echo ""
echo "========================================="
echo "Then visit: http://localhost:8000"
echo "API Docs: http://localhost:8000/api/docs"
echo "========================================="
