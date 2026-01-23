// Global Variables
let videoStream = null;
let pollingInterval = null;
let capturedImageData = null;

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    // Set today's date
    document.getElementById('date').valueAsDate = new Date();
});

// ===== TAB SWITCHING =====
function switchTab(tabName) {
    // Hide all tabs
    document.querySelectorAll('.tab-content').forEach(tab => {
        tab.classList.remove('active');
    });

    // Remove active class from all buttons
    document.querySelectorAll('.tab-button').forEach(btn => {
        btn.classList.remove('active');
    });

    // Show selected tab
    document.getElementById(`${tabName}-tab`).classList.add('active');
    event.target.classList.add('active');

    // Load data if switching to logs
    if (tabName === 'logs') {
        loadAttendanceRecords();
        loadStudentsList();
    }
}

// ===== CAMERA FUNCTIONS =====
async function startCamera() {
    try {
        const video = document.getElementById('video-preview');
        videoStream = await navigator.mediaDevices.getUserMedia({
            video: {
                facingMode: 'environment',
                width: { ideal: 1280 },
                height: { ideal: 720 }
            }
        });

        video.srcObject = videoStream;
        document.getElementById('capture-btn').disabled = false;
        showStatus('Camera started successfully', 'success');
    } catch (error) {
        console.error('Camera error:', error);
        showError('Failed to access camera: ' + error.message);
    }
}

function stopCamera() {
    if (videoStream) {
        videoStream.getTracks().forEach(track => track.stop());
        videoStream = null;
    }
}

// ===== CAPTURE & MARK ATTENDANCE =====
async function captureAndMark() {
    const video = document.getElementById('video-preview');
    const canvas = document.getElementById('photo-canvas');
    const token = document.getElementById('teacher-token').value.trim();
    const period = document.getElementById('period').value.trim();
    const date = document.getElementById('date').value;

    if (!token) {
        showError('Please enter authorization token');
        return;
    }

    if (!period) {
        showError('Please enter period/class name');
        return;
    }

    // Capture image
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    ctx.save();
    ctx.scale(-1, 1);
    ctx.drawImage(video, -canvas.width, 0, canvas.width, canvas.height);
    ctx.restore();

    capturedImageData = canvas.toDataURL('image/jpeg');

    // Hide previous results
    hideElement('students-list');
    hideElement('stats-display');
    hideElement('error-display');

    // Show status
    showStatus('Uploading image...', 'processing');

    try {
        // POST to attendance scan endpoint
        const response = await fetch(`/api/attendance/scan?token=${token}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                image: capturedImageData,
                period: period,
                date: date
            })
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.detail || 'Failed to submit attendance scan');
        }

        const result = await response.json();

        // Check if we got a task_id (async processing)
        if (result.task_id) {
            showStatus('Processing faces... Please wait', 'processing');
            startPolling(result.task_id, token);
        } else {
            // Fallback for synchronous response
            handleAttendanceComplete(result);
        }

    } catch (error) {
        console.error('Attendance error:', error);
        showError('Failed to process attendance: ' + error.message);
    }
}

// ===== POLLING MECHANISM =====
function startPolling(taskId, token) {
    let attempts = 0;
    const maxAttempts = 60; // 2 minutes max (60 * 2 seconds)

    // Clear any existing polling
    if (pollingInterval) {
        clearInterval(pollingInterval);
    }

    pollingInterval = setInterval(async () => {
        attempts++;

        if (attempts > maxAttempts) {
            clearInterval(pollingInterval);
            showError('Processing timed out. Please try again.');
            return;
        }

        try {
            const response = await fetch(`/api/attendance/status/${taskId}?token=${token}`);

            if (!response.ok) {
                throw new Error('Failed to fetch task status');
            }

            const result = await response.json();

            switch (result.status) {
                case 'completed':
                    clearInterval(pollingInterval);
                    handleAttendanceComplete(result.result);
                    break;

                case 'failed':
                    clearInterval(pollingInterval);
                    showError('Processing failed: ' + (result.error || 'Unknown error'));
                    break;

                case 'processing':
                    showStatus(result.result?.status || 'Processing...', 'processing');
                    break;

                default:
                    showStatus('Status: ' + result.status, 'processing');
            }

        } catch (error) {
            console.error('Polling error:', error);
            clearInterval(pollingInterval);
            showError('Error checking status: ' + error.message);
        }

    }, 2000); // Poll every 2 seconds
}

// ===== HANDLE COMPLETION =====
function handleAttendanceComplete(result) {
    hideStatus();

    const totalFaces = result.total_faces_detected || 0;
    const markedCount = result.marked_count || 0;
    const students = result.students || [];

    // Show stats
    document.getElementById('stat-period').textContent = result.period || 'N/A';
    document.getElementById('stat-total').textContent = totalFaces;
    document.getElementById('stat-marked').textContent = markedCount;
    showElement('stats-display');

    // Show students list
    if (students.length > 0) {
        const container = document.getElementById('students-container');
        container.innerHTML = students.map(s => `
            <div class="bg-green-50 border border-green-200 rounded-lg p-3">
                <p class="font-semibold text-gray-800">${s.name}</p>
                <p class="text-sm text-gray-600">Roll: ${s.roll} • Distance: ${(s.distance || 0).toFixed(4)}</p>
            </div>
        `).join('');
        showElement('students-list');
    } else {
        showStatus('No students detected in the image', 'warning');
    }
}

// ===== ADMIN - REGISTER STUDENT =====
function previewImage(event) {
    const file = event.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            const preview = document.getElementById('image-preview');
            preview.src = e.target.result;
            preview.classList.remove('hidden');
            document.getElementById('upload-placeholder').classList.add('hidden');
        };
        reader.readAsDataURL(file);
    }
}

async function registerStudent() {
    const token = document.getElementById('admin-token').value.trim();
    const name = document.getElementById('student-name').value.trim();
    const rollNo = document.getElementById('roll-number').value.trim();
    const collegeId = document.getElementById('college-id').value.trim();
    const fileInput = document.getElementById('photo-upload');

    if (!token || !name || !rollNo || !collegeId || !fileInput.files[0]) {
        showAdminResult('Please fill all fields and upload a photo', 'error');
        return;
    }

    // Read image as base64
    const file = fileInput.files[0];
    const reader = new FileReader();

    reader.onload = async (e) => {
        try {
            const imageData = e.target.result;

            const response = await fetch(`/api/register/?token=${token}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: name,
                    roll_no: rollNo,
                    college_id: collegeId,
                    image: imageData
                })
            });

            const result = await response.json();

            if (result.status === 'success') {
                showAdminResult(result.message, 'success');
                // Clear form
                document.getElementById('student-name').value = '';
                document.getElementById('roll-number').value = '';
                document.getElementById('college-id').value = '';
                document.getElementById('photo-upload').value = '';
                document.getElementById('image-preview').classList.add('hidden');
                document.getElementById('upload-placeholder').classList.remove('hidden');
            } else {
                showAdminResult(result.message || result.detail || 'Registration failed', 'error');
            }

        } catch (error) {
            console.error('Registration error:', error);
            showAdminResult('Failed to register student: ' + error.message, 'error');
        }
    };

    reader.readAsDataURL(file);
}

// ===== LOGS - LOAD RECORDS =====
async function loadAttendanceRecords() {
    const tbody = document.getElementById('attendance-tbody');
    tbody.innerHTML = '<tr><td colspan="5" class="px-6 py-4 text-center text-gray-500">Loading...</td></tr>';

    try {
        const token = document.getElementById('teacher-token').value.trim() || 'c5df9386';
        const response = await fetch(`/api/attendance/records?token=${token}&limit=50`);

        if (!response.ok) {
            throw new Error('Failed to fetch records');
        }

        const result = await response.json();

        if (result.status === 'success' && result.records && result.records.length > 0) {
            tbody.innerHTML = result.records.map(record => `
                <tr class="hover:bg-gray-50 transition-colors">
                    <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900">${record.date}</td>
                    <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-600">${record.period}</td>
                    <td class="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">${record.roll_number}</td>
                    <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-600">${record.name}</td>
                    <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">${record.time}</td>
                </tr>
            `).join('');
        } else {
            tbody.innerHTML = '<tr><td colspan="5" class="px-6 py-4 text-center text-gray-500">No attendance records found</td></tr>';
        }

    } catch (error) {
        console.error('Load records error:', error);
        tbody.innerHTML = '<tr><td colspan="5" class="px-6 py-4 text-center text-red-500">Failed to load records: ' + error.message + '</td></tr>';
    }
}

async function loadStudentsList() {
    const grid = document.getElementById('students-grid');
    grid.innerHTML = '<div class="col-span-full text-center text-gray-500">Loading...</div>';

    try {
        const token = document.getElementById('admin-token').value.trim() || 'c5df9386';
        const response = await fetch(`/api/register/list?token=${token}`);
        const result = await response.json();

        if (result.status === 'success' && result.students) {
            grid.innerHTML = result.students.map(s => `
                <div class="bg-white border border-gray-200 rounded-lg p-4 shadow-sm hover:shadow-md transition-shadow">
                    <p class="font-semibold text-gray-800">${s.name}</p>
                    <p class="text-sm text-gray-600">Roll: ${s.roll_number}</p>
                    <p class="text-sm text-gray-500">ID: ${s.college_id}</p>
                </div>
            `).join('');
        } else {
            grid.innerHTML = '<div class="col-span-full text-center text-gray-500">No students registered yet</div>';
        }

    } catch (error) {
        console.error('Load students error:', error);
        grid.innerHTML = '<div class="col-span-full text-center text-red-500">Failed to load students</div>';
    }
}

// ===== UI HELPER FUNCTIONS =====
function showStatus(message, type = 'processing') {
    const statusCard = document.getElementById('status-card');
    const statusMessage = document.getElementById('status-message');
    const spinner = document.getElementById('status-spinner');

    statusMessage.textContent = message;

    if (type === 'processing') {
        spinner.classList.remove('hidden');
        statusCard.className = 'bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4';
    } else if (type === 'success') {
        spinner.classList.add('hidden');
        statusCard.className = 'bg-green-50 border border-green-200 rounded-lg p-4 mb-4';
    } else if (type === 'warning') {
        spinner.classList.add('hidden');
        statusCard.className = 'bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-4';
    }

    statusCard.classList.remove('hidden');
}

function hideStatus() {
    document.getElementById('status-card').classList.add('hidden');
}

function showError(message) {
    const errorDisplay = document.getElementById('error-display');
    errorDisplay.querySelector('p').textContent = message;
    errorDisplay.classList.remove('hidden');

    // Auto-hide after 5 seconds
    setTimeout(() => {
        errorDisplay.classList.add('hidden');
    }, 5000);
}

function showAdminResult(message, type) {
    const resultDiv = document.getElementById('admin-result');
    resultDiv.textContent = message;

    if (type === 'success') {
        resultDiv.className = 'mt-4 p-4 rounded-lg bg-green-50 border border-green-200 text-green-700';
    } else {
        resultDiv.className = 'mt-4 p-4 rounded-lg bg-red-50 border border-red-200 text-red-700';
    }

    resultDiv.classList.remove('hidden');

    // Auto-hide after 5 seconds
    setTimeout(() => {
        resultDiv.classList.add('hidden');
    }, 5000);
}

function showElement(id) {
    document.getElementById(id).classList.remove('hidden');
}

function hideElement(id) {
    document.getElementById(id).classList.add('hidden');
}

// Cleanup on page unload
window.addEventListener('beforeunload', () => {
    stopCamera();
    if (pollingInterval) {
        clearInterval(pollingInterval);
    }
});
