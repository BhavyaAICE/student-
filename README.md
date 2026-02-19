# 🎓 Student Attendance System

A modern, AI-powered student attendance management system using facial recognition technology. Built with FastAPI, PostgreSQL, and DeepFace for accurate and efficient attendance tracking.

## 🏗️ Architecture

This project supports **two frontend options**:

| Mode | Description | Use Case |
|------|-------------|----------|
| **Web App** | HTML/Jinja2 templates | Desktop/browser access |
| **Mobile App** | React Native (Expo) | iOS/Android phones & tablets |

Both use the same FastAPI backend with REST API endpoints.

## ✨ Features

- **📸 Face Recognition Attendance**: Automated attendance using advanced facial recognition
- **👨‍💼 Admin Dashboard**: Comprehensive management interface for professors/admins
- **📊 Real-time Reports**: Generate and export attendance reports in Excel/CSV format
- **🔒 Secure Authentication**: JWT-based authentication with role-based access control
- **📱 Mobile App**: Native React Native app for iOS/Android
- **🎯 Multi-Year Support**: Manage students across different academic years
- **🔄 Background Processing**: Asynchronous task processing with Celery
- **🐳 Docker Ready**: Full Docker containerization for easy deployment

## 🚀 Quick Start

### Prerequisites

- Python 3.10+
- PostgreSQL 15+ (or use Docker)
- Redis (or use Docker)
- Git

### Option 1: Docker Deployment (Recommended)

1. **Clone the repository**
```bash
git clone https://github.com/Ailish-tech/Student-attendnace-system.git
cd Student-atd-sys-copy
```

2. **Create environment file**
```bash
cp .env.example .env
# Edit .env with your production values
```

3. **Start with Docker Compose**
```bash
docker-compose up -d
```

4. **Access the application**
- Main App: http://localhost:8000
- API Docs: http://localhost:8000/docs

### Option 2: Manual Setup

1. **Clone and setup virtual environment**
```bash
git clone https://github.com/Ailish-tech/Student-attendnace-system.git
cd Student-atd-sys-copy
python -m venv venv

# Windows
venv\Scripts\activate

# Linux/Mac
source venv/bin/activate
```

2. **Install dependencies**
```bash
pip install -r requirements.txt
```

3. **Setup PostgreSQL database**
```bash
# Run the SQL setup script
psql -U postgres -f setup_postgres.sql
```

4. **Configure environment**
```bash
cp .env.example .env
# Edit .env with your database credentials
```

5. **Start Redis**
```bash
# Windows
redis-server.exe

# Linux/Mac
redis-server
```

6. **Run the application**
```bash
# Start Celery worker (separate terminal)
celery -A app.celery_worker worker --loglevel=info --pool=solo

# Start web server
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

### Option 3: Mobile App (React Native)

1. **Start the backend** (using Option 1 or 2 above)

2. **Setup mobile app**
```bash
cd mobile
npm install
```

3. **Configure API URL** - Edit `mobile/src/services/api.js`:
```javascript
const API_BASE_URL = 'http://YOUR_COMPUTER_IP:8000';
```

4. **Start the app**
```bash
npx expo start
```

5. **Test on device** - Scan QR code with Expo Go app

See `mobile/README.md` for detailed mobile development instructions.


## 🔧 Configuration

### Environment Variables

Create a `.env` file based on `.env.example`:

```env
# Database
DATABASE_URL=postgresql://user:password@localhost/attendance_db

# Redis/Celery
CELERY_BROKER_URL=redis://localhost:6379/0
CELERY_RESULT_BACKEND=redis://localhost:6379/0

# Security
ADMIN_PASSWORD=your_secure_password
SECRET_KEY=your_secret_key_change_this_in_production

# Paths
DB_PATH=./database
ATTENDANCE_DATA_PATH=./attendance_data
TEMP_PATH=./temp

# AI Model
MODEL_NAME=ArcFace
DETECTOR_BACKEND=retinaface
```

## 📱 Mobile Access

For HTTPS mobile access:

1. **Generate SSL certificates** (for development)
```bash
# Windows PowerShell
openssl req -x509 -newkey rsa:4096 -nodes -out cert.pem -keyout key.pem -days 365

# Or use the provided batch file
start_https.bat
```

2. **Connect from mobile**
- Connect phone to same Wi-Fi as server
- Navigate to `https://<server-ip>:8000`
- Accept security warning (self-signed certificate)

## 🌐 Production Deployment

### Server Setup

1. **On your server** (Ubuntu/Debian example):

```bash
# Install system dependencies
sudo apt update
sudo apt install -y python3.10 python3-pip postgresql redis-server git

# Clone your repository
git clone https://github.com/Ailish-tech/Student-attendnace-system.git
cd Student-atd-sys-copy

# Create virtual environment
python3 -m venv venv
source venv/bin/activate

# Install Python dependencies
pip install -r requirements.txt

# Setup PostgreSQL
sudo -u postgres psql -f setup_postgres.sql

# Configure environment
cp .env.example .env
nano .env  # Edit with production values
```

2. **Using systemd for auto-start** (create `/etc/systemd/system/attendance.service`):

```ini
[Unit]
Description=Student Attendance System
After=network.target postgresql.service redis.service

[Service]
Type=simple
User=www-data
WorkingDirectory=/path/to/Student-atd-sys-copy
Environment="PATH=/path/to/Student-atd-sys-copy/venv/bin"
ExecStart=/path/to/Student-atd-sys-copy/venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000

[Install]
WantedBy=multi-user.target
```

3. **Setup Nginx reverse proxy** (create `/etc/nginx/sites-available/attendance`):

```nginx
server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass http://localhost:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    client_max_body_size 10M;
}
```

4. **Enable and start services**:

```bash
sudo systemctl enable attendance
sudo systemctl start attendance
sudo systemctl enable nginx
sudo systemctl restart nginx
```

### Docker Production Deployment

```bash
# Build and run with docker-compose
docker-compose -f docker-compose.yml up -d

# Check logs
docker-compose logs -f

# Stop services
docker-compose down
```

## 📖 API Documentation

Once running, visit:
- **Swagger UI**: http://localhost:8000/docs
- **ReDoc**: http://localhost:8000/redoc

## 🗂️ Project Structure

```
Student-atd-sys-copy/
├── app/
│   ├── main.py              # FastAPI application entry point
│   ├── models.py            # Database models
│   ├── database.py          # Database configuration
│   ├── celery_worker.py     # Background task worker
│   └── ...                  # Other modules
├── static/
│   ├── css/                 # Stylesheets
│   ├── js/                  # JavaScript files
│   └── student_images/      # Student face images
├── templates/               # HTML templates
├── database/                # SQLite database (if used)
├── attendance_data/         # Attendance records
├── temp/                    # Temporary files
├── docker-compose.yml       # Docker composition
├── Dockerfile              # Docker image definition
├── requirements.txt        # Python dependencies
├── .env.example           # Environment template
└── README.md              # This file
```

## 🔐 Security

- **Never commit `.env` file** - Contains sensitive credentials
- **Change default passwords** - Update `ADMIN_PASSWORD` and `SECRET_KEY`
- **Use HTTPS in production** - Get proper SSL certificate (Let's Encrypt)
- **Regular backups** - Backup database and student images regularly
- **Update dependencies** - Keep packages up-to-date for security patches

## 🛠️ Development

### Running Tests
```bash
# Install dev dependencies
pip install pytest pytest-asyncio

# Run tests
pytest
```

### Database Migrations
```bash
# If using Alembic for migrations
alembic upgrade head
```

## 📝 License

This project is licensed under the MIT License.

## 🤝 Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📧 Support

For issues and questions, please open an issue in the GitHub repository.

## 🙏 Acknowledgments

- **DeepFace** - Face recognition library
- **FastAPI** - Modern web framework
- **PostgreSQL** - Robust database system
- **Redis** - In-memory data store for caching and queuing
