#!/bin/bash

# ========================================
# Student Attendance System - Deployment Script
# ========================================
# Quick deployment script for Linux/Unix servers
# Run: chmod +x deploy.sh && ./deploy.sh

set -e  # Exit on error

echo "========================================="
echo "  Student Attendance System Deployment"
echo "========================================="
echo ""

# Color codes
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Step 1: Check if root or sudo
echo -e "${YELLOW}[1/8] Checking permissions...${NC}"
if [ "$EUID" -ne 0 ]; then 
    echo -e "${YELLOW}Please run with sudo for system packages installation${NC}"
    USE_SUDO="sudo"
else
    USE_SUDO=""
fi

# Step 2: Install system dependencies
echo -e "${YELLOW}[2/8] Installing system dependencies...${NC}"
$USE_SUDO apt-get update
$USE_SUDO apt-get install -y \
    python3.10 \
    python3-pip \
    python3-venv \
    postgresql \
    postgresql-contrib \
    redis-server \
    nginx \
    git \
    libgl1-mesa-glx \
    libglib2.0-0 \
    libpq-dev \
    gcc

echo -e "${GREEN}✓ System dependencies installed${NC}"

# Step 3: Create virtual environment
echo -e "${YELLOW}[3/8] Setting up Python virtual environment...${NC}"
if [ ! -d "venv" ]; then
    python3 -m venv venv
fi
source venv/bin/activate

echo -e "${GREEN}✓ Virtual environment ready${NC}"

# Step 4: Install Python dependencies
echo -e "${YELLOW}[4/8] Installing Python packages...${NC}"
pip install --upgrade pip
pip install -r requirements.txt

echo -e "${GREEN}✓ Python packages installed${NC}"

# Step 5: Setup PostgreSQL database
echo -e "${YELLOW}[5/8] Setting up PostgreSQL database...${NC}"

read -p "Do you want to setup PostgreSQL database? (y/n): " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    read -p "Enter PostgreSQL username [postgres]: " DB_USER
    DB_USER=${DB_USER:-postgres}
    
    read -sp "Enter PostgreSQL password: " DB_PASSWORD
    echo
    
    read -p "Enter database name [attendance_db]: " DB_NAME
    DB_NAME=${DB_NAME:-attendance_db}
    
    # Create database
    $USE_SUDO -u postgres psql -c "CREATE DATABASE $DB_NAME;" 2>/dev/null || echo "Database may already exist"
    $USE_SUDO -u postgres psql -c "CREATE USER $DB_USER WITH PASSWORD '$DB_PASSWORD';" 2>/dev/null || echo "User may already exist"
    $USE_SUDO -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE $DB_NAME TO $DB_USER;" 2>/dev/null
    
    echo -e "${GREEN}✓ Database configured${NC}"
else
    echo -e "${YELLOW}Skipping database setup${NC}"
fi

# Step 6: Configure environment
echo -e "${YELLOW}[6/8] Configuring environment...${NC}"

if [ ! -f ".env" ]; then
    cp .env.example .env
    echo -e "${YELLOW}Created .env file. Please edit it with your configuration.${NC}"
    
    # Update DATABASE_URL if we created database
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        sed -i "s|DATABASE_URL=.*|DATABASE_URL=postgresql://$DB_USER:$DB_PASSWORD@localhost:5432/$DB_NAME|" .env
    fi
    
    # Generate secret key
    SECRET_KEY=$(openssl rand -hex 32)
    sed -i "s|SECRET_KEY=.*|SECRET_KEY=$SECRET_KEY|" .env
    
    echo -e "${GREEN}✓ Environment configured${NC}"
else
    echo -e "${YELLOW}.env file already exists, skipping${NC}"
fi

# Step 7: Create necessary directories
echo -e "${YELLOW}[7/8] Creating application directories...${NC}"
mkdir -p database temp attendance_data static/student_images logs backups

chmod -R 755 database temp attendance_data static logs backups

echo -e "${GREEN}✓ Directories created${NC}"

# Step 8: Setup systemd service (optional)
echo -e "${YELLOW}[8/8] Setting up systemd service...${NC}"

read -p "Do you want to setup systemd service for auto-start? (y/n): " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    CURRENT_DIR=$(pwd)
    VENV_PATH="$CURRENT_DIR/venv"
    
    cat > /tmp/attendance.service <<EOF
[Unit]
Description=Student Attendance System
After=network.target postgresql.service redis.service

[Service]
Type=simple
User=$USER
WorkingDirectory=$CURRENT_DIR
Environment="PATH=$VENV_PATH/bin"
ExecStart=$VENV_PATH/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF

    $USE_SUDO mv /tmp/attendance.service /etc/systemd/system/attendance.service
    $USE_SUDO systemctl daemon-reload
    $USE_SUDO systemctl enable attendance.service
    
    echo -e "${GREEN}✓ Systemd service installed${NC}"
    echo -e "${YELLOW}Use: sudo systemctl start attendance to start the service${NC}"
fi

# Final instructions
echo ""
echo -e "${GREEN}========================================="
echo "  Deployment Complete!"
echo "=========================================${NC}"
echo ""
echo "Next steps:"
echo "  1. Edit .env file with your configuration"
echo "  2. Start Redis: sudo systemctl start redis"
echo "  3. Start PostgreSQL: sudo systemctl start postgresql"
echo ""
echo "To run the application:"
echo "  Development mode:"
echo "    source venv/bin/activate"
echo "    uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload"
echo ""
echo "  Production mode with systemd:"
echo "    sudo systemctl start attendance"
echo ""
echo "  Or use Docker:"
echo "    docker-compose up -d"
echo ""
echo "Access the application at: http://localhost:8000"
echo "API Documentation: http://localhost:8000/docs"
echo ""
echo -e "${YELLOW}Don't forget to configure Nginx as reverse proxy for production!${NC}"
