
show slice # 🎯 Pre-Deployment Checklist

Use this checklist before pushing to GitHub and deploying to your server.

## 📋 Repository Preparation

### Code Quality
- [ ] All unnecessary files removed (temp files, logs, cache)
- [ ] No sensitive data in code (passwords, API keys, etc.)
- [ ] All paths are relative, not absolute
- [ ] Code is properly commented
- [ ] No debug/development code left behind

### Configuration Files
- [ ] `.env` file is in `.gitignore` (never commit!)
- [ ] `.env.example` is updated with all required variables
- [ ] `requirements.txt` is up-to-date
- [ ] Database migrations are included (if any)

### Documentation
- [ ] README.md is complete and accurate
- [ ] DEPLOYMENT.md has server-specific instructions
- [ ] API endpoints are documented (in /docs)
- [ ] Installation steps are tested

### Git Repository
- [ ] `.gitignore` is properly configured
- [ ] No large files committed (use Git LFS if needed)
- [ ] Commit messages are clear
- [ ] All changes are committed
- [ ] No `venv/` or `__pycache__/` in repo

---

## 🔒 Security Check

### Credentials
- [ ] Default admin password will be changed on server
- [ ] SECRET_KEY will be regenerated on server
- [ ] Database credentials are secure
- [ ] No hardcoded passwords in code

### Files to Review
```bash
# Search for potential secrets
grep -r "password" --include="*.py" app/
grep -r "secret" --include="*.py" app/
grep -r "api_key" --include="*.py" app/
grep -r "token" --include="*.py" app/
```

### Environment Variables
- [ ] All sensitive data uses environment variables
- [ ] `.env` is never committed to Git
- [ ] `.env.example` has placeholder values only

---

## 🐳 Docker Deployment Check

### Files Present
- [ ] `Dockerfile` exists and is tested
- [ ] `docker-compose.yml` is present
- [ ] `docker-compose.prod.yml` for production
- [ ] `.dockerignore` is configured

### Testing
```bash
# Test Docker build
docker-compose build

# Test Docker run
docker-compose up -d

# Check all services are healthy
docker-compose ps

# Test application
curl http://localhost:8000/docs

# Clean up
docker-compose down -v
```

---

## 📦 Server Deployment Files

### Required Files on Server
- [ ] `deploy.sh` - Automated deployment script
- [ ] `DEPLOYMENT.md` - Deployment guide
- [ ] `nginx.conf` - Web server configuration
- [ ] `.env.example` - Environment template
- [ ] `requirements.txt` - Python dependencies
- [ ] `setup_postgres.sql` - Database initialization

### Optional Files
- [ ] GitHub Actions workflow (`.github/workflows/`)
- [ ] SSL certificates (will be generated on server)
- [ ] Backup scripts

---

## 🚀 Deployment Steps

### 1. GitHub Push
```bash
# Verify what will be pushed
git status
git diff

# Add all files
git add .

# Commit with meaningful message
git commit -m "Prepare for production deployment"

# Push to GitHub
git push origin main
```

### 2. Server Clone
```bash
# On your server
git clone https://github.com/Ailish-tech/Student-attendnace-system.git
cd Student-atd-sys-copy
```

### 3. Environment Setup
```bash
# Copy environment template
cp .env.example .env

# Edit with production values
nano .env

# Generate secure secret key
openssl rand -hex 32
# ^ Copy this to SECRET_KEY in .env
```

### 4. Run Deployment
```bash
# Option A: Automated script
chmod +x deploy.sh
sudo ./deploy.sh

# Option B: Docker
docker-compose -f docker-compose.prod.yml up -d

# Option C: Manual
# Follow steps in DEPLOYMENT.md
```

### 5. Verify Deployment
```bash
# Check if service is running
curl http://localhost:8000/docs

# Check logs
tail -f logs/app.log
# or
docker-compose logs -f
# or
journalctl -u attendance -f
```

---

## ✅ Post-Deployment Verification

### Application Access
- [ ] Can access the web interface
- [ ] API documentation loads (/docs)
- [ ] Admin login works
- [ ] Student registration works
- [ ] Face recognition works
- [ ] Attendance marking works
- [ ] Reports generation works

### Security
- [ ] HTTPS is enabled (if using Nginx/SSL)
- [ ] Admin password was changed from default
- [ ] Only necessary ports are open
- [ ] Database is not publicly accessible
- [ ] File permissions are correct

### Performance
- [ ] Application responds quickly
- [ ] Database queries are fast
- [ ] Image uploads work
- [ ] Face recognition is accurate
- [ ] No memory leaks (check with `htop` or `docker stats`)

### Backup
- [ ] Database backup script is set up
- [ ] Regular backups are scheduled
- [ ] Student images are backed up
- [ ] Backup restoration is tested

---

## 🔧 Common Issues & Fixes

### Port already in use
```bash
sudo lsof -i :8000
sudo kill -9 <PID>
```

### Database connection failed
```bash
sudo systemctl status postgresql
sudo systemctl restart postgresql
```

### Permission denied errors
```bash
sudo chmod -R 755 database temp attendance_data static logs
sudo chown -R $USER:$USER .
```

### Docker container won't start
```bash
docker-compose logs web
docker-compose down -v
docker system prune -a
docker-compose up --build
```

### Face recognition not working
- Check if DeepFace models are downloaded
- Verify student images exist in correct directory
- Check file permissions on image directories
- Review model configuration in .env

---

## 📊 Monitoring Setup (Optional)

### Application Monitoring
```bash
# Install monitoring tools
pip install prometheus-fastapi-instrumentator

# Setup Grafana for visualization
# Setup alerts for critical errors
```

### Log Monitoring
```bash
# Centralized logging
# ELK Stack or similar
# Email alerts on errors
```

### Backup Monitoring
```bash
# Verify backups are created
# Test backup restoration monthly
# Monitor backup storage space
```

---

## 🎓 Final Notes

### Before Going Live
1. Test with a small group first
2. Have a rollback plan ready
3. Inform users of any maintenance window
4. Keep backup of old system (if replacing one)

### Maintenance Schedule
- **Daily**: Check logs for errors
- **Weekly**: Verify backups are working
- **Monthly**: Update dependencies
- **Quarterly**: Security audit

### Support
- Document any custom changes made
- Keep deployment credentials secure
- Have emergency contact list ready
- Monitor server resources (CPU, RAM, disk)

---

## ✨ Ready to Deploy!

Once all items are checked:
1. ✅ Push to GitHub
2. ✅ SSH to server
3. ✅ Run deployment
4. ✅ Test everything
5. ✅ Celebrate! 🎉

**Deployment Command (Quick Reference)**:
```bash
# Ubuntu/Debian with Docker
git clone <repo-url> && cd Student-atd-sys-copy
cp .env.example .env && nano .env
docker-compose -f docker-compose.prod.yml up -d
```

Good luck with your deployment! 🚀
