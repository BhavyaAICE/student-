# 🚀 Quick Deployment Guide

## For VPS/Cloud Server (Ubuntu/Debian)

### 1. Clone Repository
```bash
git clone <your-github-repo-url>
cd Student-atd-sys-copy
```

### 2. Automated Setup
```bash
chmod +x deploy.sh
sudo ./deploy.sh
```

### 3. Configure Environment
```bash
nano .env
# Update these critical values:
# - ADMIN_PASSWORD (very important!)
# - SECRET_KEY (auto-generated, but verify)
# - DATABASE_URL (if not using auto-setup)
```

### 4. Start Application

**Option A: Systemd (Recommended)**
```bash
sudo systemctl start attendance
sudo systemctl status attendance
```

**Option B: Manual**
```bash
source venv/bin/activate
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

**Option C: Docker (Easiest)**
```bash
docker-compose -f docker-compose.prod.yml up -d
docker-compose logs -f
```

### 5. Setup Nginx (Production)
```bash
sudo cp nginx.conf /etc/nginx/sites-available/attendance
sudo ln -s /etc/nginx/sites-available/attendance /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl restart nginx
```

### 6. SSL Certificate (Let's Encrypt)
```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d yourdomain.com
```

---

## For Docker-Only Deployment

### Quick Start
```bash
# 1. Clone repo
git clone https://github.com/Ailish-tech/Student-attendnace-system.git
cd Student-atd-sys-copy

# 2. Copy and edit environment
cp .env.example .env
nano .env

# 3. Start everything
docker-compose -f docker-compose.prod.yml up -d

# 4. Check status
docker-compose ps
docker-compose logs -f web
```

### Commands
```bash
# Stop
docker-compose down

# Rebuild
docker-compose build --no-cache

# View logs
docker-compose logs -f web
docker-compose logs -f worker

# Database backup
docker exec attendance_db pg_dump -U postgres attendance_db > backup.sql
```

---

## For Shared Hosting (cPanel/Plesk)

### Requirements
- Python 3.10+ support
- SSH access
- PostgreSQL or MySQL database

### Steps
1. **Upload files via FTP/SFTP** (exclude: venv/, database/, __pycache__)

2. **SSH into server**
```bash
cd ~/public_html/attendance  # or your directory
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
```

3. **Setup database through cPanel**
   - Create PostgreSQL database
   - Update DATABASE_URL in .env

4. **Create startup script** (`start.sh`)
```bash
#!/bin/bash
cd ~/public_html/attendance
source venv/bin/activate
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

5. **Setup as background service** (ask hosting provider)

---

## Post-Deployment Checklist

- [ ] Change ADMIN_PASSWORD in .env
- [ ] Change SECRET_KEY in .env
- [ ] Setup SSL certificate (HTTPS)
- [ ] Configure firewall (open port 80, 443)
- [ ] Setup automated backups
- [ ] Test all features (login, registration, attendance)
- [ ] Monitor logs for errors
- [ ] Setup monitoring (optional: Prometheus, Grafana)

---

## Accessing the Application

- **Local**: http://localhost:8000
- **Server**: http://your-server-ip:8000
- **Domain**: https://yourdomain.com (with Nginx + SSL)

**Default Admin Login**:
- Username/Email: Set in your system
- Password: From ADMIN_PASSWORD in .env

---

## Troubleshooting

### Port already in use
```bash
# Find process
sudo lsof -i :8000
# Kill it
sudo kill -9 <PID>
```

### Database connection error
```bash
# Check PostgreSQL status
sudo systemctl status postgresql
# Restart
sudo systemctl restart postgresql
```

### Permission denied
```bash
chmod -R 755 database temp attendance_data static logs
chown -R www-data:www-data .  # For Nginx
```

### Docker issues
```bash
docker-compose down -v  # Remove volumes
docker system prune -a  # Clean everything
docker-compose up --build  # Rebuild
```

---

## Monitoring

### Check logs
```bash
# Systemd
journalctl -u attendance -f

# Docker
docker-compose logs -f

# Manual
tail -f logs/app.log
```

### Database backup
```bash
# PostgreSQL
pg_dump -U postgres attendance_db > backup_$(date +%Y%m%d).sql

# Docker PostgreSQL
docker exec attendance_db pg_dump -U postgres attendance_db > backup.sql
```

---

## Updating

### From Git
```bash
git pull origin main
pip install -r requirements.txt  # If new dependencies
sudo systemctl restart attendance
```

### Docker
```bash
git pull origin main
docker-compose down
docker-compose build --no-cache
docker-compose up -d
```

---

## Need Help?

- Check logs first
- Verify .env configuration
- Ensure all services are running (PostgreSQL, Redis)
- Check firewall settings
- Review GitHub issues
