import axios from 'axios';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

// Cross-platform storage wrapper: uses localStorage on web, SecureStore on native
export const Storage = {
  setItemAsync: async (key, value) => {
    if (Platform.OS === 'web') {
      localStorage.setItem(key, value);
    } else {
      await SecureStore.setItemAsync(key, value);
    }
  },
  getItemAsync: async (key) => {
    if (Platform.OS === 'web') {
      return localStorage.getItem(key);
    }
    return await SecureStore.getItemAsync(key);
  },
  deleteItemAsync: async (key) => {
    if (Platform.OS === 'web') {
      localStorage.removeItem(key);
    } else {
      await SecureStore.deleteItemAsync(key);
    }
  },
};

// API Base URL - Change this for production
// API Base URL - Change this for production
export const BASE_URL = 'http://192.168.1.35:8000';
export const API_BASE_URL = `${BASE_URL}/api`;

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});


// Token storage keys
const STUDENT_TOKEN_KEY = 'student_token';
const TEACHER_TOKEN_KEY = 'teacher_token';
const STUDENT_DATA_KEY = 'student_data';
const TEACHER_DATA_KEY = 'teacher_data';
export const ADMIN_TOKEN_KEY = 'admin_token';
const ADMIN_DATA_KEY = 'admin_data';

// ==================== Auth Functions ====================

export const saveStudentSession = async (data) => {
  await Storage.setItemAsync(STUDENT_DATA_KEY, JSON.stringify(data));
  // Also store token separately for easy auth header injection
  if (data.token) {
    await Storage.setItemAsync(STUDENT_TOKEN_KEY, data.token);
  }
};

export const getStudentSession = async () => {
  const data = await Storage.getItemAsync(STUDENT_DATA_KEY);
  return data ? JSON.parse(data) : null;
};

export const getStudentToken = async () => {
  return await Storage.getItemAsync(STUDENT_TOKEN_KEY);
};

export const clearStudentSession = async () => {
  await Storage.deleteItemAsync(STUDENT_DATA_KEY);
  await Storage.deleteItemAsync(STUDENT_TOKEN_KEY);
};

export const saveTeacherSession = async (token, data) => {
  await Storage.setItemAsync(TEACHER_TOKEN_KEY, token);
  await Storage.setItemAsync(TEACHER_DATA_KEY, JSON.stringify(data));
};

export const getTeacherSession = async () => {
  const token = await Storage.getItemAsync(TEACHER_TOKEN_KEY);
  const data = await Storage.getItemAsync(TEACHER_DATA_KEY);
  return { token, data: data ? JSON.parse(data) : null };
};

export const clearTeacherSession = async () => {
  await Storage.deleteItemAsync(TEACHER_TOKEN_KEY);
  await Storage.deleteItemAsync(TEACHER_DATA_KEY);
};

export const saveAdminSession = async (token) => {
  await Storage.setItemAsync(ADMIN_TOKEN_KEY, token);
};

export const getAdminSession = async () => {
  const token = await Storage.getItemAsync(ADMIN_TOKEN_KEY);
  return { token };
};

export const clearAdminSession = async () => {
  await Storage.deleteItemAsync(ADMIN_TOKEN_KEY);
};

// ==================== Student API ====================

export const studentLogin = async (collegeId) => {
  const response = await api.post('/student/login', { college_id: collegeId });
  return response.data;
};

export const getStudentProfile = async (collegeId) => {
  const token = await getStudentToken();
  const response = await api.get(`/student/profile/${collegeId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const getStudentSubjects = async (collegeId) => {
  const token = await getStudentToken();
  const response = await api.get(`/student/subjects/${collegeId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const getAttendanceSummary = async (collegeId) => {
  const token = await getStudentToken();
  const response = await api.get(`/student/attendance-summary/${collegeId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const getStudentMarks = async (collegeId, examType = null) => {
  const token = await getStudentToken();
  let url = `/student/marks/${collegeId}`;
  if (examType) url += `?exam_type=${examType}`;
  const response = await api.get(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const getSubjectAssignments = async (collegeId, subjectId) => {
  const token = await getStudentToken();
  const response = await api.get(`/student/subjects/${collegeId}/${subjectId}/assignments`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const getSubjectMaterials = async (collegeId, subjectId) => {
  const token = await getStudentToken();
  const response = await api.get(`/student/subjects/${collegeId}/${subjectId}/materials`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const getAllStudentAssignments = async (collegeId) => {
  const token = await getStudentToken();
  const response = await api.get(`/student/assignments/${collegeId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

// Leave Application
export const applyLeave = async (collegeId, leaveData) => {
  const formData = new FormData();
  formData.append('reason', leaveData.reason);
  formData.append('start_date', leaveData.startDate);
  formData.append('end_date', leaveData.endDate);
  if (leaveData.certificate) {
    const uri = leaveData.certificate;
    const filename = uri.split('/').pop() || 'certificate.jpg';
    const ext = filename.split('.').pop()?.toLowerCase() || 'jpg';
    const mimeType = ext === 'png' ? 'image/png' : ext === 'pdf' ? 'application/pdf' : 'image/jpeg';
    formData.append('certificate', {
      uri,
      name: filename,
      type: mimeType,
    });
  }
  const token = await getStudentToken();
  const response = await api.post(`/student/leave/${collegeId}`, formData, {
    headers: { 'Content-Type': 'multipart/form-data', Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const getLeaveApplications = async (collegeId) => {
  const token = await getStudentToken();
  const response = await api.get(`/student/leave/${collegeId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};



// Photo Update
export const updateStudentPhoto = async (collegeId, photoData) => {
  const token = await getStudentToken();
  const formData = new FormData();
  formData.append('photo', photoData);
  const response = await api.post(`/student/update-photo/${collegeId}`, formData, {
    headers: { 'Content-Type': 'multipart/form-data', Authorization: `Bearer ${token}` },
  });
  return response.data;
};

// Notifications
export const getStudentNotifications = async (collegeId) => {
  const token = await getStudentToken();
  const response = await api.get(`/student/notifications/${collegeId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const dismissStudentNotification = async (collegeId, notificationId) => {
  const token = await getStudentToken();
  const response = await api.delete(`/student/notifications/${collegeId}/${notificationId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const updateStudentPushToken = async (collegeId, pushToken) => {
  const authToken = await getStudentToken();
  const response = await api.put(`/student/push-token/${collegeId}`, { token: pushToken }, {
    headers: { Authorization: `Bearer ${authToken}` },
  });
  return response.data;
};

// ==================== Teacher API ====================

export const teacherLogin = async (token) => {
  const response = await api.post('/teacher/login', { token });
  return response.data;
};

export const getTeacherProfile = async (token) => {
  const response = await api.get('/teacher/profile', {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

// Teacher Timetable
export const getTeacherTimetable = async (token) => {
  // If token is not provided as arg, try to get from storage (optional, depending on how it's called)
  // But usually api calls in this file rely on the caller passing the token or the function retrieving it.
  // Looking at other functions: getTodayClasses takes token.
  // TeacherTimetableScreen.js calls it as: getTeacherTimetable().
  // So we need to retrieve the token inside if not passed? 
  // Wait, TeacherTimetableScreen.js DOES NOT pass the token: const data = await getTeacherTimetable();
  // So this function must retrieve the token itself like getTeacherSession? 
  // Let's check getTeacherSession usage or how axios interceptor handles it.
  // The axios instance doesn't seem to auto-inject token.
  // Let's check other functions.
  // generic `getTeacherProfile` takes token.
  // `getTodayClasses` takes token.
  // `TeacherTimetableScreen` likely fails to pass token too!
  // I need to fix `TeacherTimetableScreen.js` to pass the token OR make `getTeacherTimetable` get it.

  // Let's safe-guard by getting token if not passed.
  let authToken = token;
  if (!authToken) {
    const session = await getTeacherSession();
    authToken = session?.token;
  }

  const response = await api.get('/teacher/schedule', {
    headers: { Authorization: `Bearer ${authToken}` },
  });
  return response.data;
};

export const getTodayClasses = async (token) => {
  const response = await api.get('/teacher/today-classes', {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

// Batch Admin: Register Student
export const registerStudent = async (token, studentData) => {
  const formData = new FormData();
  Object.keys(studentData).forEach(key => {
    if (key === 'photo') {
      formData.append('photo', studentData[key]);
    } else {
      formData.append(key, studentData[key]);
    }
  });
  const response = await api.post('/teacher/batch-admin/register-student', formData, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'multipart/form-data',
    },
  });
  return response.data;
};

// Batch Admin: Get Section Students
export const getSectionStudents = async (token) => {
  const response = await api.get('/teacher/batch-admin/students', {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

// Batch Admin: Delete Student
export const deleteStudentBatchAdmin = async (token, studentId) => {
  const response = await api.delete(`/teacher/batch-admin/student/${studentId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

// Batch Admin: Get Leave Requests
export const getLeaveRequests = async (token) => {
  const response = await api.get('/teacher/leave-requests', {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

// Batch Admin: Approve Leave
export const approveLeave = async (token, leaveId, remarks = '') => {
  const response = await api.post(
    `/teacher/leave/${leaveId}/approve`,
    { admin_remarks: remarks },
    { headers: { Authorization: `Bearer ${token}` } }
  );
  return response.data;
};

// Batch Admin: Reject Leave
export const rejectLeave = async (token, leaveId, remarks = '') => {
  const response = await api.post(
    `/teacher/leave/${leaveId}/reject`,
    { admin_remarks: remarks },
    { headers: { Authorization: `Bearer ${token}` } }
  );
  return response.data;
};

// Batch Admin: Get Leave Certificate URL
export const getLeaveCertificateUrl = (leaveId, token) => {
  return `${api.defaults.baseURL}/teacher/leave-certificate/${leaveId}?token=${token}`;
};


// ==================== Admin API ====================

export const adminLogin = async (password) => {
  const response = await api.post('/admin/login', { password });
  return response.data;
};

export const superAdminLogin = async (password) => {
  const response = await api.post('/super-admin/login', { password });
  return response.data;
};

export const getDashboardStats = async () => {
  const response = await api.get('/admin/stats', {
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

// Branches
export const getBranches = async () => {
  const response = await api.get('/super-admin/branches', {
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

export const createBranch = async (name, code) => {
  const response = await api.post(`/super-admin/branches?name=${encodeURIComponent(name)}&code=${encodeURIComponent(code)}`, {}, {
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

// Sections
export const getBranchSections = async (branchId) => {
  const response = await api.get(`/admin/branches/${branchId}/sections`, {
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

export const createBranchSections = async (branchId, year, count) => {
  const response = await api.post(`/super-admin/branches/${branchId}/sections`, {
    study_year: year,
    count: count
  }, {
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

export const deleteSection = async (sectionId) => {
  const response = await api.delete(`/super-admin/sections/${sectionId}`, {
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

export const transferStudents = async (studentIds, targetBranchId, targetYear, targetSection) => {
  const response = await api.post('/admin/students/transfer', {
    student_ids: studentIds,
    target_branch_id: targetBranchId,
    target_study_year: targetYear,
    target_section: targetSection,
  }, {
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

// Teachers
export const getTeachers = async () => {
  const response = await api.get('/super-admin/teachers', {
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

export const createTeacher = async (teacherData) => {
  const response = await api.post('/super-admin/teachers', teacherData, {
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

export const updateTeacher = async (teacherId, teacherData) => {
  const response = await api.put(`/super-admin/teachers/${teacherId}`, teacherData, {
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

export const deleteTeacher = async (teacherId) => {
  const response = await api.delete(`/super-admin/teachers/${teacherId}`, {
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

export const regenerateTeacherToken = async (teacherId) => {
  const response = await api.post(`/super-admin/teachers/${teacherId}/regenerate-token`, {}, {
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

// Assign Batch Admin
export const assignBatchAdmin = async (teacherId, branchId, section, year) => {
  const response = await api.post(`/super-admin/assign-batch-admin`, {
    teacher_id: teacherId,
    branch_id: branchId,
    section,
    section,
    study_year: year,
  }, {
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

// Send Notification (with file attachments)
export const sendNotification = async (notificationData) => {
  const formData = new FormData();

  // Add text fields
  formData.append('title', notificationData.title);
  formData.append('message', notificationData.message);
  formData.append('target_type', notificationData.target_type);

  if (notificationData.branch_id) {
    formData.append('branch_id', notificationData.branch_id.toString());
  }
  if (notificationData.target_year) {
    formData.append('target_year', notificationData.target_year);
  }
  if (notificationData.target_section) {
    formData.append('target_section', notificationData.target_section);
  }

  // Add file attachments if any
  if (notificationData.attachments && notificationData.attachments.length > 0) {
    notificationData.attachments.forEach((file) => {
      formData.append('attachments', {
        uri: file.uri,
        name: file.name,
        type: file.mimeType || 'application/octet-stream'
      });
    });
  }

  const response = await api.post('/admin/notifications', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
      'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY),
    },
  });
  return response.data;
};

// Get all sent notifications
export const getNotifications = async () => {
  const response = await api.get('/admin/notifications', {
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

// Delete a notification permanently
export const deleteNotification = async (notificationId) => {
  const response = await api.delete(`/admin/notifications/${notificationId}`, {
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

// Debarred Students - Enhanced Report
export const getDebarredReport = async (params) => {
  const queryParams = new URLSearchParams();
  if (params.start_date) queryParams.append('start_date', params.start_date);
  if (params.end_date) queryParams.append('end_date', params.end_date);
  if (params.branch_id) queryParams.append('branch_id', params.branch_id);
  if (params.study_year) queryParams.append('study_year', params.study_year);
  if (params.section) queryParams.append('section', params.section);
  if (params.threshold) queryParams.append('threshold', params.threshold);

  const response = await api.get(`/admin/debarred-report?${queryParams.toString()}`, {
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

export const downloadDebarredExcel = async (params) => {
  const queryParams = new URLSearchParams();
  if (params.start_date) queryParams.append('start_date', params.start_date);
  if (params.end_date) queryParams.append('end_date', params.end_date);
  if (params.branch_id) queryParams.append('branch_id', params.branch_id);
  if (params.study_year) queryParams.append('study_year', params.study_year);
  if (params.section) queryParams.append('section', params.section);
  if (params.threshold) queryParams.append('threshold', params.threshold);

  const response = await api.get(`/admin/debarred-report/export?${queryParams.toString()}`, {
    responseType: 'blob',
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response;
};

// Legacy function for backwards compatibility
export const getDebarredStudents = async (filters = {}) => {
  const params = new URLSearchParams();
  if (filters.year) params.append('year', filters.year);
  if (filters.section) params.append('section', filters.section);
  const response = await api.get(`/admin/debarred-students?${params.toString()}`, {
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

// Faculty Ratings
export const submitFacultyRating = async (ratingData) => {
  const token = await getStudentToken();
  const response = await api.post('/student/rate-faculty', ratingData, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const getPendingRatings = async (studentId) => {
  const token = await getStudentToken();
  const response = await api.get(`/student/pending-ratings/${studentId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const getFacultyRatings = async (filters = {}) => {
  const queryParams = new URLSearchParams();
  if (filters.teacher_id) queryParams.append('teacher_id', filters.teacher_id);
  if (filters.subject_id) queryParams.append('subject_id', filters.subject_id);
  if (filters.branch_id) queryParams.append('branch_id', filters.branch_id);
  if (filters.study_year) queryParams.append('study_year', filters.study_year);
  if (filters.section) queryParams.append('section', filters.section);
  if (filters.start_date) queryParams.append('start_date', filters.start_date);
  if (filters.end_date) queryParams.append('end_date', filters.end_date);

  const response = await api.get(`/super-admin/faculty-ratings?${queryParams.toString()}`, {
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

export const getFacultyRatingsStats = async (filters = {}) => {
  const queryParams = new URLSearchParams();
  if (filters.teacher_id) queryParams.append('teacher_id', filters.teacher_id);
  if (filters.subject_id) queryParams.append('subject_id', filters.subject_id);
  if (filters.branch_id) queryParams.append('branch_id', filters.branch_id);
  if (filters.study_year) queryParams.append('study_year', filters.study_year);
  if (filters.section) queryParams.append('section', filters.section);
  if (filters.start_date) queryParams.append('start_date', filters.start_date);
  if (filters.end_date) queryParams.append('end_date', filters.end_date);

  const response = await api.get(`/super-admin/faculty-ratings/stats?${queryParams.toString()}`, {
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

// Admin: Faculty Ratings (for Admin Portal)
export const getAdminFacultyRatings = async (filters = {}) => {
  const params = {};
  if (filters.branchId) params.branch_id = filters.branchId;
  if (filters.studyYear) params.study_year = filters.studyYear;
  const response = await api.get('/admin/faculty-ratings', { params });
  return response.data;
};

export const getAdminFacultyRatingsStats = async (filters = {}) => {
  const params = {};
  if (filters.branchId) params.branch_id = filters.branchId;
  if (filters.studyYear) params.study_year = filters.studyYear;
  const response = await api.get('/admin/faculty-ratings/stats', { params });
  return response.data;
};

// Super Admin: Full Analytics
export const getFullAnalytics = async () => {
  const response = await api.get('/super-admin/analytics', {
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

// Branch Update/Delete
export const updateBranch = async (branchId, name, code) => {
  const response = await api.put(`/super-admin/branches/${branchId}`, { name, code }, {
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

export const deleteBranch = async (branchId) => {
  const response = await api.delete(`/super-admin/branches/${branchId}`, {
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

// ==================== Student Registration (Admin) ====================

export const registerStudentAdmin = async (studentData) => {
  const formData = new FormData();
  formData.append('name', studentData.name);
  formData.append('college_id', studentData.collegeId);
  formData.append('branch_id', studentData.branchId);
  formData.append('study_year', studentData.year);
  formData.append('section', studentData.section);

  if (studentData.email) formData.append('email', studentData.email);
  if (studentData.phone) formData.append('phone', studentData.phone);

  // Add photo
  if (studentData.photoUri) {
    const filename = studentData.photoUri.split('/').pop();
    const match = /\.(\w+)$/.exec(filename);
    const type = match ? `image/${match[1]}` : 'image/jpeg';
    formData.append('photo', {
      uri: studentData.photoUri,
      name: filename || 'photo.jpg',
      type,
    });
  }

  const response = await api.post('/super-admin/students/register', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return response.data;
};

export const getStudents = async (filters = {}) => {
  const params = new URLSearchParams();
  if (filters.branchId) params.append('branch_id', filters.branchId);
  if (filters.year) params.append('year', filters.year);
  if (filters.section) params.append('section', filters.section);

  const response = await api.get(`/admin/students?${params.toString()}`, {
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

export const getSectionStudentCounts = async (branchId) => {
  const response = await api.get(`/admin/sections/students-count?branch_id=${branchId}`, {
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};



// Subject Management
export const getBranchSubjects = async (branchId, year = null) => {
  let url = `/admin/schedule/subjects?branch_id=${branchId}`;
  if (year) url += `&study_year=${year}`;
  const response = await api.get(url);
  return response.data;
};

export const createSubject = async (branchId, name, code, year, teacherId = null, section = null) => {
  const response = await api.post('/admin/schedule/subjects', {
    branch_id: branchId,
    name,
    code,
    study_year: year,
    section: section || 'A', // Default section if null
    teacher_id: teacherId
  });
  return response.data;
};

export const copyBranchSubjects = async (sourceBranchId, targetBranchId, sourceYear, targetYear) => {
  const response = await api.post('/admin/schedule/subjects/copy', {
    source_branch_id: sourceBranchId,
    target_branch_id: targetBranchId,
    source_year: sourceYear,
    target_year: targetYear
  });
  return response.data;
};

export const deleteSubject = async (subjectId) => {
  const response = await api.delete(`/admin/schedule/subject/${subjectId}`); // Kept singular as per schedule.py delete logic
  return response.data;
};

export const getAllSubjects = async () => {
  const response = await api.get('/admin/schedule/subjects');
  return response.data;
};

export const getSections = async (branchId, year) => {
  const response = await api.get('/super-admin/sections', {
    params: { branch_id: branchId, study_year: year }
  });
  return response.data;
};

export const getSectionAnalytics = async (branchId, year, section, period = 'all') => {
  const response = await api.get('/super-admin/section-analytics', {
    params: { branch_id: branchId, study_year: year, section, period }
  });
  return response.data;
};

export const getStudentAnalytics = async (studentId) => {
  const response = await api.get(`/super-admin/student-analytics/${studentId}`);
  return response.data;
};

export const getSectionBatchAdmin = async (branchId, year, section) => {
  const response = await api.get('/super-admin/sections/batch-admin', {
    params: { branch_id: branchId, study_year: year, section }
  });
  return response.data; // { status, admins: [...], admin: {...} | null }
};

export const removeBatchAdmin = async (branchId, year, section, teacherId) => {
  const response = await api.delete('/super-admin/sections/remove-batch-admin', {
    params: { branch_id: branchId, study_year: year, section, teacher_id: teacherId },
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

// --- LEAVE LOG ---
export const getLeaveLog = async (status) => {
  const params = {};
  if (status) params.status = status;
  const response = await api.get('/admin/leave-log', { params });
  return response.data;
};

export const getAttendanceOverview = async () => {
  const response = await api.get('/admin/attendance-overview');
  return response.data;
};

// --- TIMETABLE API ---
export const initializeTimetable = async (data) => {
  const response = await api.post('/super-admin/timetable/initialize', data);
  return response.data;
};

export const insertTimetableSlot = async (prevSlotId, name, duration, type) => {
  const response = await api.post('/super-admin/timetable/slot/insert', {
    prev_slot_id: prevSlotId,
    name,
    duration,
    type
  });
  return response.data;
};

export const getTimetableSlots = async (branchId, year, section) => {
  const response = await api.get('/super-admin/timetable/slots', {
    params: { branch_id: branchId, study_year: year, section }
  });
  return response.data;
};

export const saveTimetableEntry = async (data) => {
  const response = await api.post('/super-admin/timetable/entry', data);
  return response.data;
};

export const getTimetableEntries = async (branchId, year, section) => {
  const response = await api.get('/super-admin/timetable/entries', {
    params: { branch_id: branchId, study_year: year, section }
  });
  return response.data;
};

// Slot Management
export const updateTimetableSlot = async (slotId, data) => {
  const response = await api.put(`/super-admin/timetable/slot/${slotId}`, data);
  return response.data;
};

export const splitTimetableSlot = async (data) => {
  const response = await api.post('/super-admin/timetable/slot/split', data);
  return response.data;
};

export const addTimetableSlot = async (data) => {
  const response = await api.post('/super-admin/timetable/slot/add', data, {
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

export const deleteTimetableSlot = async (slotId) => {
  const response = await api.delete(`/super-admin/timetable/slot/${slotId}`, {
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

export const mergeTimetableSlots = async (slotId1, slotId2) => {
  const response = await api.post('/super-admin/timetable/slot/merge', {
    slot_id_1: slotId1,
    slot_id_2: slotId2
  }, {
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

// Timetable Publishing
export const publishTimetable = async (studyYear, section) => {
  const response = await api.post('/super-admin/timetable/publish', {
    study_year: studyYear,
    section: section
  }, {
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

export const unpublishTimetable = async (studyYear, section) => {
  const response = await api.post('/super-admin/timetable/unpublish', {
    study_year: studyYear,
    section: section
  }, {
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

export const updateSectionBatches = async (studyYear, section, batches) => {
  const response = await api.post('/super-admin/timetable/batches', {
    study_year: studyYear,
    section: section,
    batches: batches
  }, {
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

export const getTimetablePublishStatus = async (studyYear, section) => {
  const response = await api.get('/super-admin/timetable/publish-status', {
    params: { study_year: studyYear, section: section },
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

// --- Student Timetable ---
export const getStudentTimetable = async (collegeId) => {
  const token = await getStudentToken();
  const response = await api.get(`/student/timetable/${collegeId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

// --- Timetable Version Check (lightweight polling) ---
export const checkStudentTimetableVersion = async (collegeId) => {
  const token = await getStudentToken();
  const response = await api.get(`/student/timetable-version/${collegeId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.data;
};

export const checkTeacherTimetableVersion = async (token) => {
  let authToken = token;
  if (!authToken) {
    const session = await getTeacherSession();
    authToken = session?.token;
  }
  const response = await api.get('/teacher/timetable-version', {
    headers: { Authorization: `Bearer ${authToken}` },
  });
  return response.data;
};

// --- Teacher Timetable ---
// --- Timetable Status ---
export const getTimetableStatus = async (branchId, year) => {
  const response = await api.get('/super-admin/timetable/status', {
    params: { branch_id: branchId, study_year: year },
    headers: { 'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY) }
  });
  return response.data;
};

// Alias for TimetableScreen
export const getSubjects = getBranchSubjects;

// --- Teacher Notifications ---
export const getTeacherNotifications = async (teacherId, token) => {
  const response = await api.get(`/teacher/notifications/${teacherId}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  return response.data;
};

export const dismissTeacherNotification = async (teacherId, notificationId, token) => {
  const response = await api.delete(`/teacher/notifications/${teacherId}/${notificationId}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  return response.data;
};

export const updateTeacherPushToken = async (token, pushToken) => {
  const response = await api.put(`/teacher/push-token`, { token: pushToken }, {
    headers: { Authorization: `Bearer ${token}` }
  });
  return response.data;
};

// --- Assignments ---
export const getTeacherAssignments = async (token) => {
  const response = await api.get('/teacher/assignments', {
    headers: { Authorization: `Bearer ${token}` }
  });
  return response.data;
};

export const createAssignment = async (token, assignmentData) => {
  const formData = new FormData();
  formData.append('subject_id', assignmentData.subject_id);
  formData.append('title', assignmentData.title);
  formData.append('study_year', assignmentData.study_year);
  formData.append('section', assignmentData.section);

  if (assignmentData.description) formData.append('description', assignmentData.description);
  if (assignmentData.due_date) formData.append('due_date', assignmentData.due_date);

  if (assignmentData.image) {
    if (assignmentData.image.uri) {
      const filename = assignmentData.image.uri.split('/').pop();
      const match = /\.(\w+)$/.exec(filename);
      const type = match ? `image/${match[1]}` : 'image/jpeg';
      formData.append('image', {
        uri: assignmentData.image.uri,
        name: filename || 'image.jpg',
        type
      });
    }
  }

  const response = await api.post('/teacher/assignment', formData, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'multipart/form-data'
    }
  });
  return response.data;
};

export const deleteAssignment = async (token, assignmentId) => {
  const response = await api.delete(`/teacher/assignment/${assignmentId}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  return response.data;
};

// --- Study Materials ---
export const getTeacherMaterials = async (token) => {
  const response = await api.get('/teacher/materials', {
    headers: { Authorization: `Bearer ${token}` }
  });
  return response.data;
};

export const createMaterial = async (token, materialData) => {
  const formData = new FormData();
  formData.append('subject_id', materialData.subject_id);
  formData.append('title', materialData.title);
  formData.append('study_year', materialData.study_year);
  formData.append('section', materialData.section);

  if (materialData.description) formData.append('description', materialData.description);

  if (materialData.file) {
    const filename = materialData.file.uri.split('/').pop();
    const match = /\.(\w+)$/.exec(filename);
    const type = match ? `application/${match[1]}` : 'application/octet-stream';
    formData.append('file', {
      uri: materialData.file.uri,
      name: filename || 'file',
      type
    });
  }

  const response = await api.post('/teacher/material', formData, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'multipart/form-data'
    }
  });
  return response.data;
};

export const deleteMaterial = async (token, materialId) => {
  const response = await api.delete(`/teacher/material/${materialId}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  return response.data;
};

// --- Teacher Subjects ---
export const getMySubjects = async (token) => {
  const response = await api.get('/teacher/subjects', {
    headers: { Authorization: `Bearer ${token}` }
  });
  return response.data;
};

// --- Attendance API ---
export const getStudentsForAttendance = async (token, year, section, subjectIdOrBranchId, batch) => {
  const params = { study_year: year, section: section };
  if (subjectIdOrBranchId) params.branch_id = subjectIdOrBranchId;
  if (batch) params.batch = batch;
  const response = await api.get('/teacher/students-for-attendance', {
    params,
    headers: { Authorization: `Bearer ${token}` }
  });
  return response.data;
};

export const scanAttendance = async (token, data) => {
  const response = await api.post('/attendance/scan', data, {
    headers: { Authorization: `Bearer ${token}` },
    timeout: 120000, // 120s — image upload can be slow on poor networks
  });
  return response.data;
};

export const scanAttendanceBatch = async (token, data) => {
  const response = await api.post('/attendance/scan-batch', data, {
    headers: { Authorization: `Bearer ${token}` },
    timeout: 300000, // 5 min — multiple images may take longer to upload
  });
  return response.data;
};

export const getScanStatus = async (taskId) => {
  const response = await api.get(`/attendance/status/${taskId}`);
  return response.data;
};

export const checkExistingAttendance = async (token, { period, date, section, study_year, batch }) => {
  const params = { period, date, section, study_year };
  if (batch) params.batch = batch;
  const response = await api.get('/attendance/check-existing', {
    params,
    headers: { Authorization: `Bearer ${token}` }
  });
  return response.data;
};

export const submitAttendance = async (token, data) => {
  const response = await api.post('/attendance/submit', data, {
    headers: { Authorization: `Bearer ${token}` }
  });
  return response.data;
};

export const notifyMarkPresent = async (token, studentId, period) => {
  const response = await api.post('/attendance/notify-mark',
    { student_id: studentId, period },
    { headers: { Authorization: `Bearer ${token}` } }
  );
  return response.data;
};

export const assignStudentBatch = async (token, studentId, batch) => {
  const response = await api.post('/teacher/batch-admin/assign-batch',
    { student_id: studentId, batch },
    { headers: { Authorization: `Bearer ${token}` } }
  );
  return response.data;
};

export const getAvailableBatches = async (token) => {
  const response = await api.get('/teacher/batch-admin/available-batches', {
    headers: { Authorization: `Bearer ${token}` }
  });
  return response.data;
};

// ==================== Marks Management ====================

export const getStudentsForMarks = async (token, subjectId, year, section, examType) => {
  const params = {
    subject_id: subjectId,
    study_year: year,
    exam_type: examType
  };
  if (section) params.section = section;

  const response = await api.get('/teacher/marks/students', {
    params,
    headers: { Authorization: `Bearer ${token}` }
  });
  return response.data;
};

export const submitMarks = async (token, data) => {
  // Rename 'marks' to 'marks_entries' to match backend BulkMarksUpload schema
  const payload = {
    subject_id: data.subject_id,
    exam_type: data.exam_type,
    study_year: data.study_year,
    section: data.section,
    max_marks: data.max_marks,
    marks_entries: data.marks,
  };
  const response = await api.post('/teacher/marks/bulk', payload, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    }
  });
  return response.data;
};


// ==================== Super Admin API ====================

const saHeaders = async () => ({
  'X-Admin-Token': await Storage.getItemAsync(ADMIN_TOKEN_KEY)
});

export const getSuperAdminDashboard = async (filters = {}) => {
  const response = await api.get('/super-admin/analytics/dashboard', {
    params: filters,
    headers: await saHeaders()
  });
  return response.data;
};

export const getAttendanceCharts = async (filters = {}) => {
  const response = await api.get('/super-admin/analytics/attendance-charts', {
    params: filters,
    headers: await saHeaders()
  });
  return response.data;
};

export const getMarksCharts = async (filters = {}) => {
  const response = await api.get('/super-admin/analytics/marks-charts', {
    params: filters,
    headers: await saHeaders()
  });
  return response.data;
};

export const getLeavesOverview = async (filters = {}) => {
  const response = await api.get('/super-admin/analytics/leaves-overview', {
    params: filters,
    headers: await saHeaders()
  });
  return response.data;
};

export const getSAAttendanceLog = async (filters = {}) => {
  const response = await api.get('/super-admin/data/attendance-log', {
    params: filters,
    headers: await saHeaders()
  });
  return response.data;
};

export const getSALeaveLog = async (filters = {}) => {
  const response = await api.get('/super-admin/data/leave-log', {
    params: filters,
    headers: await saHeaders()
  });
  return response.data;
};

export const getSANotificationsLog = async (filters = {}) => {
  const response = await api.get('/super-admin/data/notifications-log', {
    params: filters,
    headers: await saHeaders()
  });
  return response.data;
};

export const getSARecentActivity = async (filters = {}) => {
  const response = await api.get('/super-admin/activity/recent', {
    params: filters,
    headers: await saHeaders()
  });
  return response.data;
};

export const getSALeaveActions = async (filters = {}) => {
  const response = await api.get('/super-admin/activity/leave-actions', {
    params: filters,
    headers: await saHeaders()
  });
  return response.data;
};

export const getSABranches = async () => {
  const response = await api.get('/super-admin/branches', {
    headers: await saHeaders()
  });
  return response.data;
};

// --- Attendance Reset API ---
export const resetAttendance = async (token, resetDate = null) => {
  const response = await api.post('/teacher/batch-admin/reset-attendance',
    { reset_date: resetDate },
    { headers: { Authorization: `Bearer ${token}` } }
  );
  return response.data;
};

export const getAttendanceResetStatus = async (token) => {
  const response = await api.get('/teacher/batch-admin/attendance-reset-status', {
    headers: { Authorization: `Bearer ${token}` }
  });
  return response.data;
};

export default api;
