const video = document.getElementById('webcam');
const canvas = document.getElementById('photo-canvas');
const captureBtn = document.getElementById('capture-btn');
const retakeBtn = document.getElementById('retake-btn');
const submitBtn = document.getElementById('submit-btn');
const statusMsg = document.getElementById('status-msg');
const modeRegBtn = document.getElementById('mode-reg');
const modeAtdBtn = document.getElementById('mode-atd');
const regFields = document.getElementById('registration-fields');
const atdFields = document.getElementById('attendance-fields');
const cardTitle = document.getElementById('card-title');
const cameraOverlay = document.getElementById('camera-overlay');
const mainCard = document.getElementById('main-card');
const resultsPanel = document.getElementById('results-panel');
const markedList = document.getElementById('marked-students-list');
const nativeCameraInput = document.getElementById('native-camera');
const nativeCaptureBtn = document.getElementById('native-capture-btn');

let capturedImage = null;
let currentMode = 'attendance'; // Default shifted to attendance for professors

// Initialize Camera
async function setupCamera() {
    // 1. Security Check Diagnostics
    if (!window.isSecureContext && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1") {
        showStatus("⚠️ Insecure Context: Browsers block cameras on HTTP IP addresses. Use 'Phone Camera' fallback below.", "error");
        captureBtn.style.display = 'none';
        nativeCaptureBtn.style.display = 'inline-flex';
    }

    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            video: {
                facingMode: currentMode === 'registration' ? "user" : "environment",
                width: { ideal: 1280 },
                height: { ideal: 720 }
            }
        });
        video.srcObject = stream;
        video.play();

        // If webcam starts, hide fallback and show primary
        captureBtn.style.display = 'inline-flex';
        nativeCaptureBtn.style.display = 'none';

    } catch (err) {
        console.warn("Direct webcam access failed:", err);
        // On failure (common for IP-based access), show the native camera button
        showStatus("Webcam blocked. Using Phone Camera fallback.", "error");
        captureBtn.style.display = 'none';
        nativeCaptureBtn.style.display = 'inline-flex';
    }
}

// Mode Switching
modeRegBtn.addEventListener('click', () => switchMode('registration'));
modeAtdBtn.addEventListener('click', () => switchMode('attendance'));

function switchMode(mode) {
    currentMode = mode;
    modeRegBtn.classList.toggle('active', mode === 'registration');
    modeAtdBtn.classList.toggle('active', mode === 'attendance');

    regFields.style.display = mode === 'registration' ? 'block' : 'none';
    atdFields.style.display = mode === 'attendance' ? 'block' : 'none';

    cardTitle.innerHTML = mode === 'registration'
        ? '<i class="fas fa-user-plus"></i> New Student Registration'
        : '<i class="fas fa-camera"></i> Class Photo Capture';

    submitBtn.innerHTML = mode === 'registration'
        ? '<i class="fas fa-user-check"></i> Register Student'
        : '<i class="fas fa-paper-plane"></i> Process Attendance';

    // Hide previous results
    resultsPanel.style.display = 'none';

    retakeBtn.click();
    setupCamera();
}

// Capture Photo
captureBtn.addEventListener('click', () => {
    const context = canvas.getContext('2d');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    capturedImage = canvas.toDataURL('image/jpeg');

    video.style.display = 'none';
    canvas.style.display = 'block';
    captureBtn.style.display = 'none';
    retakeBtn.style.display = 'inline-flex';
    validateForm();
});

retakeBtn.addEventListener('click', () => {
    video.style.display = 'block';
    canvas.style.display = 'none';

    // Determine which capture button to show
    if (nativeCaptureBtn.style.display === 'none' && !captureBtn.style.display.includes('none')) {
        captureBtn.style.display = 'inline-flex';
    } else if (captureBtn.style.display === 'none') {
        nativeCaptureBtn.style.display = 'inline-flex';
    }

    retakeBtn.style.display = 'none';
    capturedImage = null;
    validateForm();
});

// Native Camera Fallback Handling
nativeCaptureBtn.addEventListener('click', () => {
    nativeCameraInput.click();
});

nativeCameraInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
        capturedImage = event.target.result;

        // Show the captured image in the canvas for review
        const img = new Image();
        img.onload = () => {
            canvas.width = img.width;
            canvas.height = img.height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0);

            video.style.display = 'none';
            canvas.style.display = 'block';
            nativeCaptureBtn.style.display = 'none';
            retakeBtn.style.display = 'inline-flex';
            validateForm();
        };
        img.src = capturedImage;
    };
    reader.readAsDataURL(file);
});

// Validation
function validateForm() {
    if (currentMode === 'registration') {
        const name = document.getElementById('student-name').value.trim();
        const roll = document.getElementById('roll-no').value.trim();
        const id = document.getElementById('college-id').value.trim();
        submitBtn.disabled = !(name && roll && id && capturedImage);
    } else {
        const period = document.getElementById('period').value.trim();
        submitBtn.disabled = !(period && capturedImage);
    }
}

['student-name', 'roll-no', 'college-id', 'period'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', validateForm);
});

// Submit Action
submitBtn.addEventListener('click', async () => {
    // Get token from URL
    const urlParams = new URLSearchParams(window.location.search);
    const token = urlParams.get('token');

    const baseUrl = currentMode === 'registration' ? '/api/register/' : '/api/attendance/scan';
    const url = `${baseUrl}?token=${token}`;

    const data = {
        image: capturedImage,
        ...(currentMode === 'registration' ? {
            name: document.getElementById('student-name').value.trim(),
            roll_no: document.getElementById('roll-no').value.trim(),
            college_id: document.getElementById('college-id').value.trim()
        } : {
            period: document.getElementById('period').value.trim(),
            date: document.getElementById('date-select').value
        })
    };

    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processing...';

    // Add scanning effect class
    mainCard.classList.add('scanning');

    try {
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        const result = await response.json();

        if (currentMode === 'registration') {
            // Registration is synchronous
            if (result.status === 'success') {
                showStatus(result.message, 'success');
                setTimeout(() => retakeBtn.click(), 2000);
            } else {
                showStatus(result.message || result.detail || 'Registration failed', 'error');
            }
        } else {
            // Attendance is asynchronous with task polling
            if (result.task_id) {
                showStatus('Processing attendance... Please wait.', 'info');
                // Poll for task status
                await pollTaskStatus(result.task_id, token);
            } else if (result.status === 'success') {
                // Fallback for synchronous response (if old Flask is running)
                handleAttendanceSuccess(result);
            } else {
                showStatus(result.message || result.detail || 'Scan failed', 'error');
            }
        }
    } catch (err) {
        console.error('Error:', err);
        showStatus("Connection error. Check your server.", "error");
    } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = currentMode === 'registration' ? 'Register Student' : 'Process Attendance';
        mainCard.classList.remove('scanning');
        validateForm();
    }
});

// Poll task status for asynchronous attendance processing
async function pollTaskStatus(taskId, token) {
    const maxAttempts = 60; // 60 attempts * 2 seconds = 2 minutes max
    let attempts = 0;

    while (attempts < maxAttempts) {
        try {
            await new Promise(resolve => setTimeout(resolve, 2000)); // Wait 2 seconds

            const response = await fetch(`/api/attendance/status/${taskId}?token=${token}`);
            const result = await response.json();

            if (result.status === 'completed') {
                handleAttendanceSuccess(result.result);
                return;
            } else if (result.status === 'failed') {
                showStatus(`Scan failed: ${result.error || 'Unknown error'}`, 'error');
                return;
            } else if (result.status === 'processing') {
                showStatus(`Processing... ${result.result?.status || ''}`, 'info');
            }

            attempts++;
        } catch (err) {
            console.error('Polling error:', err);
            showStatus("Error checking task status.", "error");
            return;
        }
    }

    showStatus("Scan timed out. Please try again.", "error");
}

// Handle successful attendance results
function handleAttendanceSuccess(result) {
    const count = result.marked_count || result.students?.length || 0;
    const total = result.total_faces_detected || count;
    showStatus(`Scanned ${total} faces. Marked attendance for ${count} students.`, 'success');

    // Show results list
    if (result.students && result.students.length > 0) {
        markedList.innerHTML = result.students.map(s => `
            <li><strong>${s.name}</strong> (${s.roll})</li>
        `).join('');
        resultsPanel.style.display = 'block';
    }
}

function showStatus(msg, type) {
    statusMsg.textContent = msg;
    statusMsg.className = `status-msg ${type}`;
    statusMsg.style.display = 'block';
    if (type === 'success') {
        setTimeout(() => { statusMsg.style.display = 'none'; }, 6000);
    }
}

// Initial Setup
const today = new Date().toISOString().split('T')[0];
const dateInput = document.getElementById('date-select');
if (dateInput) dateInput.value = today;

setupCamera();
switchMode('attendance'); // Start in attendance mode for professors

