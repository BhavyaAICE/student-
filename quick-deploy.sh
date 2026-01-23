#!/bin/bash
# QUICK SERVER SETUP - ONE COMMAND DEPLOYMENT
# ============================================
# Usage: curl -sSL <raw-github-url-to-this-file> | bash
# Or: wget -qO- <raw-github-url-to-this-file> | bash

set -e

echo "========================================="
echo "   STUDENT ATTENDANCE SYSTEM"
echo "   Quick Server Deployment"
echo "========================================="
echo ""

# Variables
REPO_URL="${REPO_URL:-https://github.com/Ailish-tech/Student-attendnace-system.git}"
APP_DIR="${APP_DIR:-/opt/attendance-system}"
BRANCH="${BRANCH:-main}"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

# Check if running as root
if [ "$EUID" -ne 0 ]; then 
    echo -e "${RED}Please run as root (use sudo)${NC}"
    exit 1
fi

echo -e "${YELLOW}[1/6] Installing system dependencies...${NC}"
apt-get update -qq
apt-get install -y -qq \
    python3.10 \
    python3-pip \
    python3-venv \
    git \
    curl \
    wget \
    > /dev/null 2>&1

echo -e "${GREEN}✓ System dependencies installed${NC}"

echo -e "${YELLOW}[2/6] Cloning repository...${NC}"
if [ -d "$APP_DIR" ]; then
    echo "Directory exists, updating..."
    cd "$APP_DIR"
    git pull origin $BRANCH
else
    git clone -b $BRANCH $REPO_URL $APP_DIR
    cd "$APP_DIR"
fi

echo -e "${GREEN}✓ Repository ready${NC}"

echo -e "${YELLOW}[3/6] Setting up Python environment...${NC}"
python3 -m venv venv
source venv/bin/activate
pip install --upgrade pip -q
pip install -r requirements.txt -q

echo -e "${GREEN}✓ Python environment ready${NC}"

echo -e "${YELLOW}[4/6] Configuring environment...${NC}"
if [ ! -f ".env" ]; then
    cp .env.example .env
    
    # Generate random secret
    SECRET=$(openssl rand -hex 32)
    sed -i "s|SECRET_KEY=.*|SECRET_KEY=$SECRET|" .env
    
    # Generate random admin password
    ADMIN_PASS=$(openssl rand -base64 12)
    sed -i "s|ADMIN_PASSWORD=.*|ADMIN_PASSWORD=$ADMIN_PASS|" .env
    
    echo -e "${YELLOW}Generated credentials (SAVE THESE):${NC}"
    echo "ADMIN_PASSWORD: $ADMIN_PASS"
    echo ""
fi

echo -e "${GREEN}✓ Environment configured${NC}"

echo -e "${YELLOW}[5/6] Setting up directories...${NC}"
mkdir -p database temp attendance_data static/student_images logs backups
chmod -R 755 database temp attendance_data static logs backups

echo -e "${GREEN}✓ Directories created${NC}"

echo -e "${YELLOW}[6/6] Installing systemd service...${NC}"

cat > /etc/systemd/system/attendance.service <<EOF
[Unit]
Description=Student Attendance System
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=$APP_DIR
Environment="PATH=$APP_DIR/venv/bin"
ExecStart=$APP_DIR/venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable attendance.service

echo -e "${GREEN}✓ Service installed${NC}"

echo ""
echo -e "${GREEN}========================================="
echo "   DEPLOYMENT COMPLETE!"
echo "=========================================${NC}"
echo ""
echo "To start the application:"
echo "  sudo systemctl start attendance"
echo ""
echo "To check status:"
echo "  sudo systemctl status attendance"
echo ""
echo "To view logs:"
echo "  journalctl -u attendance -f"
echo ""
echo "Access at: http://$(hostname -I | awk '{print $1}'):8000"
echo ""
echo -e "${RED}IMPORTANT: Your admin password is above. Save it!${NC}"
echo ""
