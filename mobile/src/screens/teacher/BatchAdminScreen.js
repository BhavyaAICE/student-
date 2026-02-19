import React, { useState, useEffect, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TextInput,
    TouchableOpacity,
    StatusBar,
    SafeAreaView,
    ActivityIndicator,
    Alert,
    Image,
    Animated,
    Modal,
    Dimensions,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, borderRadius, typography, shadows, glass } from '../../styles/theme';
import { getTeacherSession, registerStudent, getSectionStudents, deleteStudentBatchAdmin, getLeaveRequests, approveLeave, rejectLeave, getLeaveCertificateUrl } from '../../services/api';
import { GlassCard, GradientCard } from '../../components/Cards';

const BatchAdminScreen = ({ navigation, route }) => {
    const { initialTab } = route.params || {};
    const [activeTab, setActiveTab] = useState(initialTab || 'register');
    const [teacher, setTeacher] = useState(null);
    const [token, setToken] = useState('');
    const [loading, setLoading] = useState(false);

    // Fade animation
    const fadeAnim = useRef(new Animated.Value(0)).current;

    // Registration form
    const [name, setName] = useState('');
    const [collegeId, setCollegeId] = useState('');
    const [rollNumber, setRollNumber] = useState('');
    const [phone, setPhone] = useState('');
    const [fatherPhone, setFatherPhone] = useState('');
    const [photo, setPhoto] = useState(null);

    // Students list
    const [students, setStudents] = useState([]);
    const [studentsLoading, setStudentsLoading] = useState(true);

    // Leave requests
    const [leaveRequests, setLeaveRequests] = useState([]);
    const [leavesLoading, setLeavesLoading] = useState(true);

    // Certificate viewer
    const [certificateModal, setCertificateModal] = useState({ visible: false, uri: null, studentName: '' });

    useEffect(() => {
        loadData();
        Animated.timing(fadeAnim, {
            toValue: 1,
            duration: 600,
            useNativeDriver: true,
        }).start();
    }, []);

    const loadData = async () => {
        try {
            const session = await getTeacherSession();
            setTeacher(session.data);
            setToken(session.token);

            const [studentsRes, leavesRes] = await Promise.all([
                getSectionStudents(session.token),
                getLeaveRequests(session.token),
            ]);

            setStudents(studentsRes.students || []);
            setLeaveRequests(leavesRes.requests || []);
        } catch (error) {
            console.error('Error loading data:', error);
        } finally {
            setStudentsLoading(false);
            setLeavesLoading(false);
        }
    };

    const pickPhoto = () => {
        Alert.alert(
            'Upload Photo',
            'Choose a photo source',
            [
                { text: 'Camera', onPress: launchCamera },
                { text: 'Gallery', onPress: launchGallery },
                { text: 'Cancel', style: 'cancel' }
            ]
        );
    };

    const launchCamera = async () => {
        const result = await ImagePicker.launchCameraAsync({
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.8,
        });

        if (!result.canceled && result.assets[0]) {
            setPhoto(result.assets[0]);
        }
    };

    const launchGallery = async () => {
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.8,
        });

        if (!result.canceled && result.assets[0]) {
            setPhoto(result.assets[0]);
        }
    };

    const validateForm = () => {
        if (!name.trim()) return 'Name is required';
        if (!collegeId.trim()) return 'College ID is required';
        if (!phone.trim()) return 'Student phone is required';
        if (!fatherPhone.trim()) return 'Father\'s phone is required';
        if (phone === fatherPhone) return 'Student and father phone numbers must be different';
        if (!photo) return 'Student photo is required';
        return null;
    };

    const handleRegister = async () => {
        const error = validateForm();
        if (error) {
            Alert.alert('Validation Error', error);
            return;
        }

        setLoading(true);
        try {
            await registerStudent(token, {
                name,
                college_id: collegeId.toLowerCase(),
                roll_number: rollNumber,
                phone,
                father_phone: fatherPhone,
                section: teacher.batchSection,
                study_year: teacher.batchYear,
                photo: {
                    uri: photo.uri,
                    type: 'image/jpeg',
                    name: `${collegeId}.jpg`,
                },
            });

            Alert.alert('Success', `Student ${name} registered successfully!`);

            // Reset form
            setName('');
            setCollegeId('');
            setRollNumber('');
            setPhone('');
            setFatherPhone('');
            setPhoto(null);

            // Refresh students list
            loadData();
            setActiveTab('students'); // Switch to list view
        } catch (error) {
            console.error('Registration error:', error);
            if (error.response?.data?.detail) {
                Alert.alert('Error', error.response.data.detail);
            } else {
                Alert.alert('Error', 'Failed to register student');
            }
        } finally {
            setLoading(false);
        }
    };

    const handleApproveLeave = (leave) => {
        Alert.alert(
            'Approve Leave',
            `Approve leave for ${leave.student_name}?\n\n✅ Attendance for all subjects on these dates will be automatically marked as PRESENT.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Approve & Mark Attendance',
                    onPress: async () => {
                        try {
                            setLoading(true);
                            const response = await approveLeave(token, leave.id, 'Approved by batch admin');
                            Alert.alert('Success', `✅ ${response.message}`);
                            loadData();
                        } catch (error) {
                            Alert.alert('Error', 'Failed to approve leave');
                        } finally {
                            setLoading(false);
                        }
                    }
                }
            ]
        );
    };

    const handleRejectLeave = (leave) => {
        Alert.alert(
            'Reject Leave',
            `Reject leave application?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Reject',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            setLoading(true);
                            await rejectLeave(token, leave.id, 'Rejected by batch admin');
                            Alert.alert('Success', 'Leave rejected');
                            loadData();
                        } catch (error) {
                            Alert.alert('Error', 'Failed to reject leave');
                        } finally {
                            setLoading(false);
                        }
                    }
                }
            ]
        );
    };

    const handleDeleteStudent = (student) => {
        Alert.alert(
            'Delete Student',
            `Are you sure you want to delete ${student.name} (${student.college_id.toUpperCase()})?\n\nThis will permanently remove their attendance and marks records.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            setLoading(true);
                            const response = await deleteStudentBatchAdmin(token, student.id);
                            Alert.alert('Success', response.message || 'Student deleted successfully');
                            loadData();
                        } catch (error) {
                            console.error('Delete error:', error);
                            Alert.alert('Error', error.response?.data?.detail || 'Failed to delete student');
                        } finally {
                            setLoading(false);
                        }
                    }
                }
            ]
        );
    };

    const renderHeader = () => (
        <LinearGradient
            colors={colors.teacherGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.headerGradient}
        >
            <SafeAreaView>
                <View style={styles.headerContent}>
                    <TouchableOpacity
                        onPress={() => navigation.goBack()}
                        style={styles.backButton}
                    >
                        <Text style={styles.backText}>←</Text>
                    </TouchableOpacity>
                    <View>
                        <Text style={styles.headerTitle}>Batch Admin</Text>
                        <Text style={styles.headerSubtitle}>
                            {teacher?.batchBranchName} • {teacher?.batchYear} • Sec {teacher?.batchSection}
                        </Text>
                    </View>
                    <View style={styles.headerBadge}>
                        <Text style={styles.headerBadgeText}>ADMIN</Text>
                    </View>
                </View>
            </SafeAreaView>
        </LinearGradient>
    );

    return (
        <View style={styles.container}>
            <StatusBar barStyle="light-content" />
            {renderHeader()}

            <View style={styles.contentContainer}>
                {/* Premium Tabs */}
                <View style={styles.tabContainer}>
                    {['register', 'students', 'leaves'].map((tab) => (
                        <TouchableOpacity
                            key={tab}
                            style={[
                                styles.tabButton,
                                activeTab === tab && styles.activeTabButton
                            ]}
                            onPress={() => setActiveTab(tab)}
                        >
                            <Text style={[
                                styles.tabText,
                                activeTab === tab && styles.activeTabText
                            ]}>
                                {tab === 'register' ? 'Register' :
                                    tab === 'students' ? `Students (${students.length})` :
                                        `Requests (${leaveRequests.length})`}
                            </Text>
                        </TouchableOpacity>
                    ))}
                </View>

                <Animated.ScrollView
                    style={[styles.scrollView, { opacity: fadeAnim }]}
                    contentContainerStyle={styles.scrollContent}
                    showsVerticalScrollIndicator={false}
                >
                    {activeTab === 'register' && (
                        <View>
                            {/* Read-Only Batch Info */}
                            <View style={styles.batchInfoCard}>
                                <Text style={styles.batchInfoLabel}>Registering Student for:</Text>
                                <Text style={styles.batchInfoValue}>
                                    {teacher?.batchBranchName} | {teacher?.batchYear} | Section {teacher?.batchSection}
                                </Text>
                            </View>

                            <GlassCard variant="medium" style={styles.formCard}>
                                <TouchableOpacity style={styles.photoUpload} onPress={pickPhoto}>
                                    {photo ? (
                                        <Image source={{ uri: photo.uri }} style={styles.uploadedPhoto} />
                                    ) : (
                                        <View style={styles.photoPlaceholder}>
                                            <Text style={styles.cameraIcon}>📸 / 🖼️</Text>
                                            <Text style={styles.uploadText}>Add Photo</Text>
                                        </View>
                                    )}
                                </TouchableOpacity>

                                <View style={styles.formGroup}>
                                    <Text style={styles.label}>Full Name</Text>
                                    <TextInput
                                        style={styles.input}
                                        placeholder="Student Name"
                                        placeholderTextColor={colors.textMuted}
                                        value={name}
                                        onChangeText={setName}
                                    />
                                </View>

                                <View style={styles.row}>
                                    <View style={[styles.formGroup, { flex: 1 }]}>
                                        <Text style={styles.label}>College ID</Text>
                                        <TextInput
                                            style={styles.input}
                                            placeholder="e.g. 24cs001"
                                            placeholderTextColor={colors.textMuted}
                                            value={collegeId}
                                            onChangeText={setCollegeId}
                                            autoCapitalize="none"
                                        />
                                    </View>
                                    <View style={[styles.formGroup, { flex: 1 }]}>
                                        <Text style={styles.label}>Roll No</Text>
                                        <TextInput
                                            style={styles.input}
                                            placeholder="Optional"
                                            placeholderTextColor={colors.textMuted}
                                            value={rollNumber}
                                            onChangeText={setRollNumber}
                                        />
                                    </View>
                                </View>

                                <View style={styles.formGroup}>
                                    <Text style={styles.label}>Phone Number</Text>
                                    <TextInput
                                        style={styles.input}
                                        placeholder="Student Phone"
                                        placeholderTextColor={colors.textMuted}
                                        value={phone}
                                        onChangeText={setPhone}
                                        keyboardType="phone-pad"
                                    />
                                </View>

                                <View style={styles.formGroup}>
                                    <Text style={styles.label}>Parent Phone</Text>
                                    <TextInput
                                        style={styles.input}
                                        placeholder="Father/Guardian Phone"
                                        placeholderTextColor={colors.textMuted}
                                        value={fatherPhone}
                                        onChangeText={setFatherPhone}
                                        keyboardType="phone-pad"
                                    />
                                </View>

                                <TouchableOpacity
                                    style={styles.registerButton}
                                    onPress={handleRegister}
                                    disabled={loading}
                                >
                                    {loading ? (
                                        <ActivityIndicator color="white" />
                                    ) : (
                                        <LinearGradient
                                            colors={colors.teacherGradient}
                                            style={styles.registerGradient}
                                            start={{ x: 0, y: 0 }}
                                            end={{ x: 1, y: 0 }}
                                        >
                                            <Text style={styles.registerButtonText}>Register Student</Text>
                                        </LinearGradient>
                                    )}
                                </TouchableOpacity>
                            </GlassCard>
                        </View>
                    )}

                    {activeTab === 'students' && (
                        <View>
                            {studentsLoading ? (
                                <ActivityIndicator color={colors.teacher} size="large" style={{ marginTop: 40 }} />
                            ) : students.length === 0 ? (
                                <View style={styles.emptyState}>
                                    <Text style={styles.emptyEmoji}>👥</Text>
                                    <Text style={styles.emptyText}>No students registered yet</Text>
                                </View>
                            ) : (
                                students.map((student) => (
                                    <GlassCard key={student.id} variant="light" style={styles.studentItem}>
                                        <View style={styles.studentRow}>
                                            <Image
                                                source={{ uri: student.image_url }}
                                                style={styles.studentAvatar}
                                            />
                                            <View style={styles.studentDetails}>
                                                <Text style={styles.studentNameList}>{student.name}</Text>
                                                <Text style={styles.studentIdList}>{student.college_id.toUpperCase()}</Text>
                                            </View>
                                            <TouchableOpacity style={styles.callButton}>
                                                <Text style={styles.callIcon}>📞</Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                style={styles.deleteButton}
                                                onPress={() => handleDeleteStudent(student)}
                                            >
                                                <Text style={styles.deleteIcon}>🗑️</Text>
                                            </TouchableOpacity>
                                        </View>
                                    </GlassCard>
                                ))
                            )}
                        </View>
                    )}

                    {activeTab === 'leaves' && (
                        <View>
                            {leavesLoading ? (
                                <ActivityIndicator color={colors.teacher} size="large" style={{ marginTop: 40 }} />
                            ) : leaveRequests.length === 0 ? (
                                <View style={styles.emptyState}>
                                    <Text style={styles.emptyEmoji}>✅</Text>
                                    <Text style={styles.emptyText}>No pending leave requests</Text>
                                </View>
                            ) : (
                                leaveRequests.map((leave) => (
                                    <GradientCard key={leave.id} style={styles.leaveItem}>
                                        <View style={styles.leaveHeader}>
                                            <Text style={styles.leaveStudentName}>{leave.student_name}</Text>
                                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                                {leave.certificate_path && (
                                                    <View style={styles.certBadge}>
                                                        <Text style={styles.certBadgeText}>📎</Text>
                                                    </View>
                                                )}
                                                <View style={styles.dateBadge}>
                                                    <Text style={styles.dateText}>{leave.start_date}</Text>
                                                </View>
                                            </View>
                                        </View>

                                        <Text style={styles.leaveReasonTitle}>Reason:</Text>
                                        <Text style={styles.leaveReasonText}>{leave.reason}</Text>

                                        {leave.certificate_path && (
                                            <TouchableOpacity
                                                style={styles.viewDocBtn}
                                                onPress={() => {
                                                    const uri = getLeaveCertificateUrl(leave.id, token);
                                                    setCertificateModal({ visible: true, uri, studentName: leave.student_name });
                                                }}
                                            >
                                                <Text style={styles.viewDocBtnText}>📄 View Attached Document</Text>
                                            </TouchableOpacity>
                                        )}

                                        <View style={styles.leaveActionRow}>
                                            <TouchableOpacity
                                                style={[styles.actionBtn, styles.rejectBtn]}
                                                onPress={() => handleRejectLeave(leave)}
                                            >
                                                <Text style={styles.rejectBtnText}>Reject</Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                style={[styles.actionBtn, styles.approveBtn]}
                                                onPress={() => handleApproveLeave(leave)}
                                            >
                                                <Text style={styles.approveBtnText}>Approve</Text>
                                            </TouchableOpacity>
                                        </View>
                                    </GradientCard>
                                ))
                            )}
                        </View>
                    )}
                </Animated.ScrollView>
            </View>

            {/* Certificate Viewer Modal */}
            <Modal
                visible={certificateModal.visible}
                transparent={true}
                animationType="fade"
                onRequestClose={() => setCertificateModal({ visible: false, uri: null, studentName: '' })}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>📄 {certificateModal.studentName}'s Document</Text>
                            <TouchableOpacity
                                style={styles.modalCloseBtn}
                                onPress={() => setCertificateModal({ visible: false, uri: null, studentName: '' })}
                            >
                                <Text style={styles.modalCloseBtnText}>✕</Text>
                            </TouchableOpacity>
                        </View>
                        {certificateModal.uri && (
                            <Image
                                source={{ uri: certificateModal.uri }}
                                style={styles.certImage}
                                resizeMode="contain"
                            />
                        )}
                    </View>
                </View>
            </Modal>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    headerGradient: {
        paddingTop: StatusBar.currentHeight || 40,
        paddingBottom: spacing.xl,
        borderBottomLeftRadius: borderRadius.xxl,
        borderBottomRightRadius: borderRadius.xxl,
        ...shadows.lg,
    },
    headerContent: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: spacing.lg,
    },
    backButton: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: 'rgba(255,255,255,0.2)',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: spacing.md,
    },
    backText: {
        color: '#FFF',
        fontSize: 24,
        fontWeight: 'bold',
        marginTop: -4,
    },
    headerTitle: {
        ...typography.h2,
        color: '#FFF',
        fontSize: 24,
    },
    headerSubtitle: {
        ...typography.caption,
        color: 'rgba(255,255,255,0.8)',
        marginTop: 2,
    },
    headerBadge: {
        marginLeft: 'auto',
        backgroundColor: 'rgba(255,255,255,0.2)',
        paddingHorizontal: 12,
        paddingVertical: 4,
        borderRadius: borderRadius.full,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.3)',
    },
    headerBadgeText: {
        color: '#FFF',
        fontWeight: 'bold',
        fontSize: 10,
    },
    contentContainer: {
        flex: 1,
        marginTop: -20,
        paddingHorizontal: spacing.md,
    },
    tabContainer: {
        flexDirection: 'row',
        backgroundColor: colors.card,
        borderRadius: borderRadius.lg,
        padding: 4,
        marginBottom: spacing.lg,
        ...shadows.md,
    },
    tabButton: {
        flex: 1,
        paddingVertical: 10,
        alignItems: 'center',
        borderRadius: borderRadius.md,
    },
    activeTabButton: {
        backgroundColor: colors.teacher,
    },
    tabText: {
        color: colors.textSecondary,
        fontWeight: '600',
        fontSize: 12,
    },
    activeTabText: {
        color: '#FFF',
        fontWeight: '700',
    },
    scrollView: {
        flex: 1,
    },
    scrollContent: {
        paddingBottom: 100,
    },
    batchInfoCard: {
        backgroundColor: 'rgba(255,255,255,0.9)',
        marginHorizontal: spacing.sm,
        marginBottom: spacing.md,
        padding: spacing.md,
        borderRadius: borderRadius.md,
        borderLeftWidth: 4,
        borderLeftColor: colors.teacher,
        ...shadows.sm,
    },
    batchInfoLabel: {
        fontSize: 12,
        color: colors.textSecondary,
        marginBottom: 2,
    },
    batchInfoValue: {
        fontSize: 16,
        fontWeight: 'bold',
        color: colors.teacher,
    },
    formCard: {
        padding: spacing.lg,
    },
    photoUpload: {
        alignSelf: 'center',
        marginBottom: spacing.lg,
    },
    uploadedPhoto: {
        width: 100,
        height: 100,
        borderRadius: 50,
        borderWidth: 3,
        borderColor: colors.teacher,
    },
    photoPlaceholder: {
        width: 100,
        height: 100,
        borderRadius: 50,
        backgroundColor: colors.surface,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 2,
        borderColor: colors.border,
        borderStyle: 'dashed',
    },
    cameraIcon: {
        fontSize: 32,
        marginBottom: 4,
    },
    uploadText: {
        fontSize: 10,
        color: colors.textSecondary,
    },
    formGroup: {
        marginBottom: spacing.md,
    },
    row: {
        flexDirection: 'row',
        gap: spacing.md,
    },
    label: {
        color: colors.textSecondary,
        fontSize: 12,
        marginBottom: 6,
        marginLeft: 4,
    },
    input: {
        backgroundColor: colors.background,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        color: colors.text,
        borderWidth: 1,
        borderColor: colors.border,
    },
    registerButton: {
        marginTop: spacing.md,
        borderRadius: borderRadius.lg,
        overflow: 'hidden',
        ...shadows.md,
    },
    registerGradient: {
        paddingVertical: spacing.md,
        alignItems: 'center',
    },
    registerButtonText: {
        color: '#FFF',
        fontWeight: 'bold',
        fontSize: 16,
    },
    emptyState: {
        alignItems: 'center',
        marginTop: 60,
    },
    emptyEmoji: {
        fontSize: 48,
        marginBottom: spacing.md,
    },
    emptyText: {
        color: colors.textSecondary,
        fontSize: 16,
    },
    studentItem: {
        marginBottom: spacing.md,
        padding: spacing.md,
    },
    studentRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    studentAvatar: {
        width: 50,
        height: 50,
        borderRadius: 25,
        borderWidth: 2,
        borderColor: colors.teacher,
    },
    studentDetails: {
        flex: 1,
        marginLeft: spacing.md,
    },
    studentNameList: {
        color: colors.text,
        fontWeight: 'bold',
        fontSize: 16,
    },
    studentIdList: {
        color: colors.teacher,
        fontSize: 12,
        marginTop: 2,
    },
    callButton: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: colors.surface,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: colors.border,
    },
    callIcon: {
        fontSize: 18,
    },
    deleteButton: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: 'rgba(239, 68, 68, 0.15)',
        justifyContent: 'center',
        alignItems: 'center',
        marginLeft: 8,
        borderWidth: 1,
        borderColor: 'rgba(239, 68, 68, 0.3)',
    },
    deleteIcon: {
        fontSize: 16,
    },
    leaveItem: {
        marginBottom: spacing.lg,
    },
    leaveHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: spacing.md,
    },
    leaveStudentName: {
        color: '#FFF',
        fontWeight: 'bold',
        fontSize: 16,
    },
    dateBadge: {
        backgroundColor: 'rgba(255,255,255,0.2)',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: borderRadius.full,
    },
    dateText: {
        color: '#FFF',
        fontSize: 12,
        fontWeight: '600',
    },
    leaveReasonTitle: {
        color: 'rgba(255,255,255,0.7)',
        fontSize: 12,
        marginBottom: 4,
    },
    leaveReasonText: {
        color: '#FFF',
        fontSize: 14,
        marginBottom: spacing.lg,
        lineHeight: 20,
    },
    leaveActionRow: {
        flexDirection: 'row',
        gap: spacing.md,
    },
    actionBtn: {
        flex: 1,
        paddingVertical: 12,
        borderRadius: borderRadius.md,
        alignItems: 'center',
    },
    rejectBtn: {
        backgroundColor: 'rgba(0,0,0,0.3)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.2)',
    },
    approveBtn: {
        backgroundColor: '#FFF',
    },
    rejectBtnText: {
        color: '#FFF',
        fontWeight: '600',
    },
    approveBtnText: {
        color: colors.teacher,
        fontWeight: 'bold',
    },
    certBadge: {
        backgroundColor: 'rgba(251, 191, 36, 0.3)',
        borderRadius: 12,
        paddingHorizontal: 6,
        paddingVertical: 2,
    },
    certBadgeText: {
        fontSize: 14,
    },
    viewDocBtn: {
        backgroundColor: 'rgba(255,255,255,0.15)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.3)',
        borderRadius: borderRadius.md,
        paddingVertical: 10,
        paddingHorizontal: 16,
        alignItems: 'center',
        marginBottom: spacing.md,
    },
    viewDocBtnText: {
        color: '#FFF',
        fontWeight: '600',
        fontSize: 14,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.85)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalContent: {
        width: Dimensions.get('window').width - 40,
        maxHeight: Dimensions.get('window').height - 120,
        backgroundColor: colors.card,
        borderRadius: borderRadius.lg,
        overflow: 'hidden',
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: spacing.md,
        borderBottomWidth: 1,
        borderBottomColor: colors.surface,
    },
    modalTitle: {
        color: colors.text,
        fontWeight: 'bold',
        fontSize: 16,
        flex: 1,
    },
    modalCloseBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: 'rgba(239, 68, 68, 0.2)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalCloseBtnText: {
        color: '#ef4444',
        fontSize: 16,
        fontWeight: 'bold',
    },
    certImage: {
        width: '100%',
        height: Dimensions.get('window').height - 220,
    },
});

export default BatchAdminScreen;
