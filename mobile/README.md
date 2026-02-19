# 📱 Student Attendance System - Mobile App

React Native (Expo) mobile app for the AI-powered Student Attendance System with face recognition.

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- Expo Go app on your phone (for testing)
- Backend API running (see `../backend/README.md`)

### Installation

```bash
cd mobile

# Install dependencies
npm install

# Start development server
npx expo start
```

### Testing Options

| Method | Command | Notes |
|--------|---------|-------|
| Physical Device | Scan QR code with Expo Go | Recommended for camera testing |
| iOS Simulator | Press `i` in terminal | Mac only |
| Android Emulator | Press `a` in terminal | Requires Android Studio |

## ⚙️ Configuration

### API Connection

Edit `src/services/api.js` and update the API base URL:

```javascript
const API_BASE_URL = 'http://YOUR_COMPUTER_IP:8000';
```

**Finding your IP:**
- **Windows**: `ipconfig` → Look for IPv4 Address
- **Mac/Linux**: `ifconfig` or `ip addr`

> ⚠️ **Important**: Use your computer's local IP address (e.g., `192.168.1.x`), not `localhost`.

## 📱 App Screens

| Screen | Description | Access |
|--------|-------------|--------|
| **Login** | Professor token / Admin password | All |
| **Dashboard** | Stats, quick actions, health status | All |
| **Registration** | Register students with face capture | All |
| **Attendance** | Scan class photo for attendance | All |
| **Records** | View attendance records | All |
| **Directory** | Search and manage students | All |
| **Settings** | Token management, system config | Admin only |
| **Reports** | Analytics and data export | All |

## 🎨 Features

- **Dark Mode Theme**: Modern purple/indigo color scheme
- **Pull-to-Refresh**: All list screens support pull-to-refresh
- **Secure Storage**: Authentication tokens stored in Expo SecureStore
- **Camera Integration**: Face capture for registration and attendance
- **Error Handling**: User-friendly error messages and loading states

## 🏗️ Building for Production

### Development Build (Recommended for Testing)
```bash
# Install EAS CLI
npm install -g eas-cli

# Login to Expo
eas login

# Build development APK
eas build --profile development --platform android
```

### Production Build

**Android APK:**
```bash
eas build --platform android --profile preview
# or for app bundles:
eas build --platform android
```

**iOS:**
```bash
eas build --platform ios
```

## 📁 Project Structure

```
mobile/
├── App.js                     # Entry point with providers
├── app.json                   # Expo configuration
├── package.json               # Dependencies
├── src/
│   ├── screens/               # All app screens (8 total)
│   │   ├── LoginScreen.js
│   │   ├── DashboardScreen.js
│   │   ├── StudentRegistrationScreen.js
│   │   ├── AttendanceScanScreen.js
│   │   ├── RecordsScreen.js
│   │   ├── DirectoryScreen.js
│   │   ├── SettingsScreen.js
│   │   └── ReportsScreen.js
│   ├── components/            # Reusable UI components
│   ├── services/
│   │   └── api.js             # API client with auth interceptors
│   ├── context/
│   │   └── AuthContext.js     # Auth state management
│   ├── navigation/
│   │   └── AppNavigator.js    # Tab & stack navigation
│   └── styles/
│       └── theme.js           # Design system tokens
└── assets/                    # App icons, splash screen
```

## 🔧 Troubleshooting

### "Network request failed"
- Ensure backend is running on port 8000
- Check that the API_BASE_URL uses your computer's IP, not localhost
- Both devices must be on the same WiFi network

### "Camera not working"
- Expo Go requires camera permissions - accept when prompted
- Use a physical device; simulators have limited camera support

### "Login failed"
- Verify backend is accessible: `curl http://YOUR_IP:8000/health`
- For admin login, check ADMIN_PASSWORD in backend's `.env`
- For professor login, use a valid token from admin panel

## 📄 License

MIT License - See LICENSE file in project root
