
import React, { useState, useEffect, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    StatusBar,
    SafeAreaView,
    ActivityIndicator,
    Alert,
    Animated,
    Dimensions,
    TextInput,
    RefreshControl,
    Switch,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import { GlassCard } from '../../components/Cards';
import {
    scanAttendance, getScanStatus, submitAttendance,
    getTeacherSession, getTodayClasses, getStudentsForAttendance
} from '../../services/api';

const { width } = Dimensions.get('window');

const MarkAttendanceScreen = ({ navigation, route }) => {
    const [permission, requestPermission] = useCameraPermissions();
    const [camera, setCamera] = useState(null);
    const [processing, setProcessing] = useState(false);

    // Today's classes
    const [todayClasses, setTodayClasses] = useState([]);
    const [loadingClasses, setLoadingClasses] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    // Selected class
    const [selectedClass, setSelectedClass] = useState(null);

    // Phase: 'selectClass' | 'camera' | 'roster'
    const [phase, setPhase] = useState('selectClass');

    // AI results
    const [aiDetectedIds, setAiDetectedIds] = useState(new Set());

    // Multi-capture tracking
    const [captureCount, setCaptureCount] = useState(0);
    const [lastScanFaces, setLastScanFaces] = useState(0);

    // Full student roster for the section
    const [allStudents, setAllStudents] = useState([]);
    const [presentIds, setPresentIds] = useState(new Set());
    const [loadingStudents, setLoadingStudents] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [submitting, setSubmitting] = useState(false);

    // Animations
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const scanLineAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        requestPermission();
        loadTodayClasses();
        Animated.timing(fadeAnim, {
            toValue: 1,
            duration: 600,
            useNativeDriver: true,
        }).start();
        startScanAnimation();
    }, []);

    const loadTodayClasses = async () => {
        try {
            const session = await getTeacherSession();
            if (!session?.token) return;
            const data = await getTodayClasses(session.token);
            setTodayClasses(data.classes || []);
        } catch (e) {
            console.error('Error loading today classes:', e);
        } finally {
            setLoadingClasses(false);
            setRefreshing(false);
        }
    };

    const onRefresh = () => {
        setRefreshing(true);
        loadTodayClasses();
    };

    const startScanAnimation = () => {
        Animated.loop(
            Animated.sequence([
                Animated.timing(scanLineAnim, {
                    toValue: 200,
                    duration: 2000,
                    useNativeDriver: true,
                }),
                Animated.timing(scanLineAnim, {
                    toValue: 0,
                    duration: 2000,
                    useNativeDriver: true,
                })
            ])
        ).start();
    };

    const handleClassSelect = (classItem) => {
        if (!permission?.granted) {
            requestPermission();
            return;
        }
        setSelectedClass(classItem);
        setPhase('camera');
        setAiDetectedIds(new Set());
        setPresentIds(new Set());
        setAllStudents([]);
        setSearchQuery('');
        setCaptureCount(0);
        setLastScanFaces(0);
    };

    const handleCapture = async () => {
        if (!camera || !selectedClass) return;

        setProcessing(true);
        try {
            const photo = await camera.takePictureAsync({
                quality: 0.8,
                base64: true,
            });

            const session = await getTeacherSession();
            if (!session || !session.token) {
                alert("Session expired");
                setProcessing(false);
                return;
            }

            const response = await scanAttendance(session.token, {
                image: photo.base64,
                period: selectedClass.subject,
                date: new Date().toISOString().split('T')[0],
                section: selectedClass.section_letter,
                year: selectedClass.study_year,
                branch_id: selectedClass.branch_id,
            });

            if (response.status === 'processing') {
                pollStatus(response.task_id);
            } else {
                setProcessing(false);
                alert("Failed to start scan");
            }
        } catch (error) {
            console.error('Capture error:', error);
            setProcessing(false);
            alert("Error capturing image");
        }
    };

    const pollStatus = async (taskId) => {
        let attempts = 0;
        const maxAttempts = 30;
        const interval = setInterval(async () => {
            attempts++;
            if (attempts > maxAttempts) {
                clearInterval(interval);
                setProcessing(false);
                Alert.alert("Timeout", "Face recognition is taking too long. Please try again with a clearer photo.");
                return;
            }
            try {
                const status = await getScanStatus(taskId);
                if (status.status === 'completed') {
                    clearInterval(interval);
                    const foundStudents = status.result.found_students || [];
                    const newIds = foundStudents.map(s => s.id);
                    setLastScanFaces(newIds.length);
                    // Merge with existing detections (deduplication via Set)
                    setAiDetectedIds(prev => {
                        const merged = new Set(prev);
                        newIds.forEach(id => merged.add(id));
                        return merged;
                    });
                    setPresentIds(prev => {
                        const merged = new Set(prev);
                        newIds.forEach(id => merged.add(id));
                        return merged;
                    });
                    setCaptureCount(prev => prev + 1);
                    setProcessing(false);
                    // Stay on camera — teacher decides when to proceed
                } else if (status.status === 'failed') {
                    clearInterval(interval);
                    setProcessing(false);
                    alert("Scan failed: " + status.error);
                }
            } catch (e) {
                clearInterval(interval);
                setProcessing(false);
            }
        }, 2000);
    };

    const proceedToRoster = () => {
        setPhase('roster');
        loadAllStudentsForSection();
    };

    const loadAllStudentsForSection = async () => {
        setLoadingStudents(true);
        try {
            const session = await getTeacherSession();
            if (!session?.token || !selectedClass) return;
            const data = await getStudentsForAttendance(
                session.token,
                selectedClass.study_year,
                selectedClass.section_letter,
                selectedClass.subject_id
            );
            if (data.status === 'success') {
                setAllStudents(data.students || []);
            }
        } catch (e) {
            console.error('Error loading students:', e);
        } finally {
            setLoadingStudents(false);
        }
    };

    const toggleStudent = (studentId) => {
        setPresentIds(prev => {
            const next = new Set(prev);
            if (next.has(studentId)) {
                next.delete(studentId);
            } else {
                next.add(studentId);
            }
            return next;
        });
    };

    const selectAll = () => {
        setPresentIds(new Set(allStudents.map(s => s.id)));
    };

    const deselectAll = () => {
        setPresentIds(new Set());
    };

    const confirmAttendance = () => {
        const presentCount = presentIds.size;
        const absentCount = allStudents.length - presentCount;
        const aiCount = [...presentIds].filter(id => aiDetectedIds.has(id)).length;
        const manualCount = presentCount - aiCount;

        let message = `Mark ${presentCount} student(s) as present`;
        if (manualCount > 0) {
            message += ` (${aiCount} AI-detected + ${manualCount} manually added)`;
        }
        message += `?\n\n${absentCount} student(s) will be marked absent and notified.`;

        Alert.alert(
            '✅ Confirm Attendance',
            message,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Submit',
                    onPress: async () => {
                        setSubmitting(true);
                        try {
                            const session = await getTeacherSession();
                            const studentIds = [...presentIds];
                            const absentStudentIds = allStudents
                                .filter(s => !presentIds.has(s.id))
                                .map(s => s.id);

                            await submitAttendance(session.token, {
                                period: selectedClass.subject,
                                date: new Date().toISOString().split('T')[0],
                                study_year: selectedClass.study_year,
                                section: selectedClass.section_letter,
                                student_ids: studentIds,
                                absent_student_ids: absentStudentIds,
                            });

                            Alert.alert(
                                '🎉 Success',
                                `Attendance submitted!\n✅ ${presentCount} present — notified\n❌ ${absentCount} absent — notified`,
                            );
                            goBackToClassList();
                        } catch (e) {
                            console.error(e);
                            Alert.alert('Error', 'Failed to submit attendance');
                        } finally {
                            setSubmitting(false);
                        }
                    },
                },
            ]
        );
    };

    const goBackToClassList = () => {
        setPhase('selectClass');
        setSelectedClass(null);
        setAiDetectedIds(new Set());
        setPresentIds(new Set());
        setAllStudents([]);
        setSearchQuery('');
        setCaptureCount(0);
        setLastScanFaces(0);
    };

    // Filter students by search
    const filteredStudents = allStudents.filter(s =>
        s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.college_id.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const presentCount = presentIds.size;
    const absentCount = allStudents.length - presentCount;

    if (!permission) return <View style={styles.loadingContainer}><ActivityIndicator color={colors.teacher} /></View>;
    if (!permission.granted && phase === 'camera') {
        return (
            <View style={styles.loadingContainer}>
                <Text style={{ color: colors.text, marginBottom: 16 }}>Camera permission required</Text>
                <TouchableOpacity onPress={requestPermission} style={{ padding: 12, backgroundColor: colors.teacher, borderRadius: 8 }}>
                    <Text style={{ color: '#FFF', fontWeight: 'bold' }}>Grant Permission</Text>
                </TouchableOpacity>
            </View>
        );
    }

    // ==================== PHASE: CAMERA ====================
    if (phase === 'camera') {
        return (
            <View style={styles.container}>
                <StatusBar barStyle="light-content" />
                <View style={styles.cameraContainer}>
                    <CameraView
                        style={styles.camera}
                        facing="back"
                        ref={setCamera}
                    >
                        <View style={styles.cameraOverlay}>
                            <View style={styles.classBanner}>
                                <Text style={styles.classBannerSubject}>{selectedClass?.subject}</Text>
                                <Text style={styles.classBannerMeta}>
                                    {selectedClass?.study_year} • Section {selectedClass?.section_letter} • {selectedClass?.start_time}
                                </Text>
                                {captureCount > 0 && (
                                    <View style={styles.captureStats}>
                                        <Text style={styles.captureStatsText}>
                                            📸 {captureCount} photo{captureCount > 1 ? 's' : ''} • 🤖 {aiDetectedIds.size} unique face{aiDetectedIds.size !== 1 ? 's' : ''} detected
                                        </Text>
                                        {lastScanFaces > 0 && (
                                            <Text style={styles.lastScanText}>
                                                Last scan: +{lastScanFaces} face{lastScanFaces !== 1 ? 's' : ''}
                                            </Text>
                                        )}
                                    </View>
                                )}
                            </View>

                            <View style={styles.scanArea}>
                                <View style={styles.cornerTL} />
                                <View style={styles.cornerTR} />
                                <View style={styles.cornerBL} />
                                <View style={styles.cornerBR} />
                            </View>

                            <View style={styles.bottomHint}>
                                {processing ? (
                                    <>
                                        <Text style={styles.scanInstruction}>⏳ Processing faces...</Text>
                                        <Text style={styles.scanSubInstruction}>AI is identifying students</Text>
                                    </>
                                ) : captureCount > 0 ? (
                                    <>
                                        <Text style={styles.scanInstruction}>✅ Scan complete!</Text>
                                        <Text style={styles.scanSubInstruction}>
                                            Tap capture for more angles or continue to roster
                                        </Text>
                                    </>
                                ) : (
                                    <>
                                        <Text style={styles.scanInstruction}>📸 Point at the entire class and tap capture</Text>
                                        <Text style={styles.scanSubInstruction}>Ensure all students are visible</Text>
                                    </>
                                )}
                            </View>
                        </View>
                    </CameraView>

                    {/* Multi-capture controls */}
                    <View style={styles.cameraControls}>
                        <TouchableOpacity style={styles.controlBtn} onPress={goBackToClassList}>
                            <Text style={styles.controlText}>Cancel</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.captureBtn}
                            onPress={handleCapture}
                            disabled={processing}
                        >
                            <View style={styles.captureInner}>
                                {processing ? (
                                    <ActivityIndicator color={colors.teacher} />
                                ) : captureCount > 0 ? (
                                    <Text style={{ color: colors.teacher, fontSize: 12, fontWeight: '700' }}>+📸</Text>
                                ) : null}
                            </View>
                        </TouchableOpacity>
                        {captureCount > 0 ? (
                            <TouchableOpacity style={styles.continueBtn} onPress={proceedToRoster}>
                                <Text style={styles.continueBtnText}>Continue →</Text>
                            </TouchableOpacity>
                        ) : (
                            <View style={styles.placeholderBtn} />
                        )}
                    </View>
                </View>
            </View>
        );
    }

    // ==================== PHASE: ROSTER (Full Student Toggle List) ====================
    if (phase === 'roster') {
        return (
            <View style={styles.container}>
                <StatusBar barStyle="light-content" />
                <LinearGradient
                    colors={colors.teacherGradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.headerGradient}
                >
                    <SafeAreaView>
                        <View style={styles.headerContent}>
                            <TouchableOpacity onPress={goBackToClassList} style={styles.backButton}>
                                <Text style={styles.backText}>←</Text>
                            </TouchableOpacity>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.headerTitle}>Attendance Roster</Text>
                                <Text style={styles.headerSubtitle}>
                                    {selectedClass?.subject} • {selectedClass?.study_year} Sec {selectedClass?.section_letter}
                                </Text>
                            </View>
                        </View>
                    </SafeAreaView>
                </LinearGradient>

                {/* Summary Bar */}
                <View style={styles.summaryBar}>
                    <View style={styles.summaryChip}>
                        <Text style={styles.summaryChipIcon}>🤖</Text>
                        <Text style={styles.summaryChipValue}>{aiDetectedIds.size}</Text>
                        <Text style={styles.summaryChipLabel}>AI Detected</Text>
                    </View>
                    <View style={[styles.summaryChip, { backgroundColor: `${colors.success}15` }]}>
                        <Text style={styles.summaryChipIcon}>✅</Text>
                        <Text style={[styles.summaryChipValue, { color: colors.success }]}>{presentCount}</Text>
                        <Text style={styles.summaryChipLabel}>Present</Text>
                    </View>
                    <View style={[styles.summaryChip, { backgroundColor: `${colors.error}15` }]}>
                        <Text style={styles.summaryChipIcon}>❌</Text>
                        <Text style={[styles.summaryChipValue, { color: colors.error }]}>{absentCount}</Text>
                        <Text style={styles.summaryChipLabel}>Absent</Text>
                    </View>
                </View>

                {/* Actions Row */}
                <View style={styles.actionsRow}>
                    <TouchableOpacity style={styles.rescanBtn} onPress={() => setPhase('camera')}>
                        <Text style={styles.rescanBtnText}>📸 Re-scan</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.actionBtn} onPress={selectAll}>
                        <Text style={styles.actionBtnText}>Select All</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.actionBtn} onPress={deselectAll}>
                        <Text style={styles.actionBtnText}>Clear All</Text>
                    </TouchableOpacity>
                </View>

                {/* Search */}
                <View style={styles.searchContainer}>
                    <TextInput
                        style={styles.searchInput}
                        placeholder="🔍 Search by name or ID..."
                        placeholderTextColor={colors.textMuted}
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                    />
                </View>

                {/* Student List */}
                <ScrollView style={styles.rosterScroll} showsVerticalScrollIndicator={false}>
                    {loadingStudents ? (
                        <ActivityIndicator color={colors.teacher} size="large" style={{ marginTop: 40 }} />
                    ) : filteredStudents.length === 0 ? (
                        <View style={styles.emptyContainer}>
                            <Text style={styles.emptyIcon}>🔍</Text>
                            <Text style={styles.emptyText}>No students found</Text>
                        </View>
                    ) : (
                        filteredStudents.map((student) => {
                            const isPresent = presentIds.has(student.id);
                            const isAiDetected = aiDetectedIds.has(student.id);

                            return (
                                <TouchableOpacity
                                    key={student.id}
                                    style={[
                                        styles.rosterCard,
                                        isPresent && styles.rosterCardPresent,
                                        !isPresent && styles.rosterCardAbsent,
                                    ]}
                                    onPress={() => toggleStudent(student.id)}
                                    activeOpacity={0.7}
                                >
                                    <View style={[
                                        styles.rosterAvatar,
                                        { backgroundColor: isPresent ? colors.success : colors.error }
                                    ]}>
                                        <Text style={styles.rosterAvatarText}>{student.name?.[0] || '?'}</Text>
                                    </View>
                                    <View style={styles.rosterInfo}>
                                        <View style={styles.rosterNameRow}>
                                            <Text style={styles.rosterName}>{student.name}</Text>
                                            {isAiDetected && (
                                                <View style={styles.aiBadge}>
                                                    <Text style={styles.aiBadgeText}>🤖 AI</Text>
                                                </View>
                                            )}
                                        </View>
                                        <Text style={styles.rosterId}>{student.college_id?.toUpperCase()}</Text>
                                    </View>
                                    <View style={[
                                        styles.toggleCircle,
                                        isPresent ? styles.togglePresent : styles.toggleAbsent,
                                    ]}>
                                        <Text style={styles.toggleIcon}>
                                            {isPresent ? '✓' : '✕'}
                                        </Text>
                                    </View>
                                </TouchableOpacity>
                            );
                        })
                    )}
                    <View style={{ height: 120 }} />
                </ScrollView>

                {/* Submit Button - Fixed at bottom */}
                <View style={styles.submitContainer}>
                    <TouchableOpacity
                        style={styles.submitButton}
                        onPress={confirmAttendance}
                        disabled={submitting}
                        activeOpacity={0.8}
                    >
                        <LinearGradient
                            colors={colors.teacherGradient}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={styles.submitGradient}
                        >
                            {submitting ? (
                                <ActivityIndicator color="#FFF" />
                            ) : (
                                <Text style={styles.submitText}>
                                    Submit Attendance ({presentCount} Present / {absentCount} Absent)
                                </Text>
                            )}
                        </LinearGradient>
                    </TouchableOpacity>
                </View>
            </View>
        );
    }

    // ==================== PHASE: SELECT CLASS (default) ====================
    return (
        <View style={styles.container}>
            <StatusBar barStyle="light-content" />

            <LinearGradient
                colors={colors.teacherGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.headerGradient}
            >
                <SafeAreaView>
                    <View style={styles.headerContent}>
                        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                            <Text style={styles.backText}>←</Text>
                        </TouchableOpacity>
                        <View>
                            <Text style={styles.headerTitle}>Mark Attendance</Text>
                            <Text style={styles.headerSubtitle}>Tap a class to open camera</Text>
                        </View>
                    </View>
                </SafeAreaView>
            </LinearGradient>

            <Animated.ScrollView
                style={[styles.scrollView, { opacity: fadeAnim }]}
                contentContainerStyle={styles.scrollContent}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.teacher} />
                }
            >
                {loadingClasses ? (
                    <ActivityIndicator color={colors.teacher} size="large" style={{ marginTop: 60 }} />
                ) : todayClasses.length === 0 ? (
                    <View style={styles.emptyContainer}>
                        <Text style={styles.emptyIcon}>📅</Text>
                        <Text style={styles.emptyText}>No Classes Today</Text>
                        <Text style={styles.emptySubtext}>You don't have any scheduled classes today</Text>
                    </View>
                ) : (
                    <>
                        <Text style={styles.sectionLabel}>Today's Classes</Text>
                        {todayClasses.map((classItem, index) => (
                            <TouchableOpacity
                                key={index}
                                activeOpacity={0.8}
                                onPress={() => handleClassSelect(classItem)}
                            >
                                <GlassCard variant="medium" style={styles.classCard}>
                                    <View style={styles.classCardRow}>
                                        <View style={styles.timeColumn}>
                                            <Text style={styles.timeStart}>{classItem.start_time}</Text>
                                            <View style={styles.timeDot} />
                                            <Text style={styles.timeEnd}>{classItem.end_time}</Text>
                                        </View>
                                        <View style={styles.classDetailsColumn}>
                                            <Text style={styles.classSubject}>{classItem.subject}</Text>
                                            <View style={styles.classMetaRow}>
                                                <View style={styles.metaChip}>
                                                    <Text style={styles.metaChipText}>
                                                        📚 {classItem.study_year}
                                                    </Text>
                                                </View>
                                                <View style={styles.metaChip}>
                                                    <Text style={styles.metaChipText}>
                                                        🏫 Section {classItem.section_letter}
                                                    </Text>
                                                </View>
                                                <View style={styles.metaChip}>
                                                    <Text style={styles.metaChipText}>
                                                        🚪 {classItem.room}
                                                    </Text>
                                                </View>
                                            </View>
                                        </View>
                                        <View style={styles.scanArrow}>
                                            <Text style={styles.scanArrowText}>📸</Text>
                                        </View>
                                    </View>
                                </GlassCard>
                            </TouchableOpacity>
                        ))}

                        {/* How it works hint */}
                        <View style={styles.hintCard}>
                            <Text style={styles.hintTitle}>📋 How it works</Text>
                            <Text style={styles.hintStep}>1️⃣ Tap a class → Camera opens</Text>
                            <Text style={styles.hintStep}>2️⃣ Take photo(s) → AI detects students from each</Text>
                            <Text style={styles.hintStep}>3️⃣ Capture more angles or continue to roster</Text>
                            <Text style={styles.hintStep}>4️⃣ Review roster → Toggle anyone missed</Text>
                            <Text style={styles.hintStep}>5️⃣ Submit → Everyone gets notified</Text>
                        </View>
                    </>
                )}

                <View style={{ height: 100 }} />
            </Animated.ScrollView>
        </View>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background },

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
        width: 40, height: 40, borderRadius: 20,
        backgroundColor: 'rgba(255,255,255,0.2)',
        justifyContent: 'center', alignItems: 'center',
        marginRight: spacing.md,
    },
    backText: { color: '#FFF', fontSize: 24, fontWeight: 'bold', marginTop: -4 },
    headerTitle: { ...typography.h2, color: '#FFF', fontSize: 24 },
    headerSubtitle: { ...typography.caption, color: 'rgba(255,255,255,0.8)', marginTop: 2 },

    scrollView: { flex: 1 },
    scrollContent: { padding: spacing.lg },

    // ========== CLASS SELECTION ==========
    sectionLabel: {
        ...typography.h3,
        marginBottom: spacing.md,
        color: colors.text,
    },
    classCard: { padding: spacing.md, marginBottom: spacing.md },
    classCardRow: { flexDirection: 'row', alignItems: 'center' },
    timeColumn: { alignItems: 'center', width: 56, marginRight: spacing.md },
    timeStart: { ...typography.captionBold, color: colors.teacher, fontSize: 13 },
    timeDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.teacher, marginVertical: 4 },
    timeEnd: { ...typography.caption, color: colors.textMuted, fontSize: 12 },
    classDetailsColumn: { flex: 1 },
    classSubject: { ...typography.h4, color: colors.text, marginBottom: 6 },
    classMetaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    metaChip: { backgroundColor: colors.surface, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
    metaChipText: { ...typography.caption, color: colors.textSecondary, fontSize: 11 },
    scanArrow: {
        width: 44, height: 44, borderRadius: 22,
        backgroundColor: colors.teacherLight, justifyContent: 'center', alignItems: 'center',
        borderWidth: 1, borderColor: colors.teacher,
    },
    scanArrowText: { fontSize: 20 },

    hintCard: {
        backgroundColor: colors.surface,
        borderRadius: borderRadius.lg,
        padding: spacing.lg,
        marginTop: spacing.xl,
        borderWidth: 1, borderColor: colors.glassBorder,
    },
    hintTitle: { ...typography.h4, color: colors.text, marginBottom: spacing.sm },
    hintStep: { ...typography.bodySmall, color: colors.textSecondary, marginBottom: 4, paddingLeft: 4 },

    emptyContainer: { alignItems: 'center', marginTop: 60 },
    emptyIcon: { fontSize: 48, marginBottom: spacing.md },
    emptyText: { ...typography.h3, color: colors.textSecondary },
    emptySubtext: { ...typography.caption, color: colors.textMuted, marginTop: 4 },

    // ========== CAMERA ==========
    cameraContainer: { flex: 1 },
    camera: { flex: 1 },
    cameraOverlay: {
        flex: 1, backgroundColor: 'rgba(0,0,0,0.3)',
        justifyContent: 'center', alignItems: 'center',
    },
    classBanner: {
        position: 'absolute', top: 50, left: 20, right: 20,
        backgroundColor: 'rgba(0,0,0,0.7)', borderRadius: borderRadius.lg,
        padding: spacing.md, alignItems: 'center',
    },
    classBannerSubject: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
    classBannerMeta: { color: 'rgba(255,255,255,0.7)', fontSize: 12, marginTop: 2 },
    scanArea: { position: 'absolute', top: 100, left: 16, right: 16, bottom: 100 },
    cornerTL: { position: 'absolute', top: 0, left: 0, width: 40, height: 40, borderTopWidth: 3, borderLeftWidth: 3, borderColor: 'rgba(255,255,255,0.6)', borderTopLeftRadius: 12 },
    cornerTR: { position: 'absolute', top: 0, right: 0, width: 40, height: 40, borderTopWidth: 3, borderRightWidth: 3, borderColor: 'rgba(255,255,255,0.6)', borderTopRightRadius: 12 },
    cornerBL: { position: 'absolute', bottom: 0, left: 0, width: 40, height: 40, borderBottomWidth: 3, borderLeftWidth: 3, borderColor: 'rgba(255,255,255,0.6)', borderBottomLeftRadius: 12 },
    cornerBR: { position: 'absolute', bottom: 0, right: 0, width: 40, height: 40, borderBottomWidth: 3, borderRightWidth: 3, borderColor: 'rgba(255,255,255,0.6)', borderBottomRightRadius: 12 },
    bottomHint: { position: 'absolute', bottom: 20, left: 20, right: 20, alignItems: 'center' },
    scanInstruction: { color: '#FFF', fontSize: 15, fontWeight: '600', textAlign: 'center', textShadowColor: 'rgba(0,0,0,0.8)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 },
    scanSubInstruction: { color: 'rgba(255,255,255,0.7)', fontSize: 12, marginTop: 4, textShadowColor: 'rgba(0,0,0,0.8)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 },
    cameraControls: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        backgroundColor: colors.background, padding: spacing.xl, paddingBottom: 40,
    },
    controlBtn: { padding: spacing.md },
    controlText: { color: colors.error, fontSize: 16, fontWeight: '600' },
    captureBtn: {
        width: 72, height: 72, borderRadius: 36,
        backgroundColor: colors.teacher, justifyContent: 'center', alignItems: 'center', ...shadows.lg,
    },
    captureStats: {
        marginTop: 8,
        backgroundColor: 'rgba(0,200,80,0.25)',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 8,
    },
    captureStatsText: {
        color: '#FFF',
        fontSize: 13,
        fontWeight: '700',
        textAlign: 'center',
    },
    lastScanText: {
        color: 'rgba(255,255,255,0.7)',
        fontSize: 11,
        textAlign: 'center',
        marginTop: 2,
    },
    continueBtn: {
        paddingVertical: 10,
        paddingHorizontal: 16,
        backgroundColor: colors.success,
        borderRadius: 12,
    },
    continueBtnText: {
        color: '#FFF',
        fontSize: 14,
        fontWeight: '700',
    },
    captureInner: {
        width: 60, height: 60, borderRadius: 30,
        borderWidth: 3, borderColor: '#FFF',
        justifyContent: 'center', alignItems: 'center',
    },
    placeholderBtn: { width: 70 },

    // ========== ROSTER (Full Student Toggle) ==========
    summaryBar: {
        flexDirection: 'row',
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        gap: spacing.sm,
    },
    summaryChip: {
        flex: 1, alignItems: 'center',
        backgroundColor: `${colors.primary}10`,
        borderRadius: borderRadius.md,
        paddingVertical: spacing.sm,
    },
    summaryChipIcon: { fontSize: 16 },
    summaryChipValue: { fontSize: 22, fontWeight: '800', color: colors.primary },
    summaryChipLabel: { fontSize: 10, color: colors.textMuted, marginTop: 1 },

    actionsRow: {
        flexDirection: 'row',
        paddingHorizontal: spacing.md,
        paddingBottom: spacing.xs,
        gap: spacing.sm,
    },
    rescanBtn: {
        flex: 1, paddingVertical: spacing.sm, alignItems: 'center',
        backgroundColor: colors.surface, borderRadius: borderRadius.md,
        borderWidth: 1, borderColor: colors.teacher,
    },
    rescanBtnText: { color: colors.teacher, fontSize: 13, fontWeight: '600' },
    actionBtn: {
        flex: 1, paddingVertical: spacing.sm, alignItems: 'center',
        backgroundColor: colors.surface, borderRadius: borderRadius.md,
        borderWidth: 1, borderColor: colors.glassBorder,
    },
    actionBtnText: { color: colors.textSecondary, fontSize: 13, fontWeight: '600' },

    searchContainer: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
    searchInput: {
        backgroundColor: colors.card, borderRadius: borderRadius.md,
        padding: spacing.md, color: colors.text, fontSize: 14,
        borderWidth: 1, borderColor: colors.glassBorder,
    },

    rosterScroll: { flex: 1, paddingHorizontal: spacing.md },
    rosterCard: {
        flexDirection: 'row', alignItems: 'center',
        backgroundColor: colors.card, borderRadius: borderRadius.lg,
        padding: spacing.md, marginBottom: spacing.sm,
        borderWidth: 1.5, borderColor: colors.glassBorder,
    },
    rosterCardPresent: { borderColor: `${colors.success}40`, backgroundColor: `${colors.success}08` },
    rosterCardAbsent: { borderColor: `${colors.error}30`, backgroundColor: `${colors.error}05` },
    rosterAvatar: {
        width: 40, height: 40, borderRadius: 20,
        justifyContent: 'center', alignItems: 'center', marginRight: spacing.md,
    },
    rosterAvatarText: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
    rosterInfo: { flex: 1 },
    rosterNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    rosterName: { ...typography.bodyBold, color: colors.text, fontSize: 15 },
    rosterId: { ...typography.caption, color: colors.textMuted, marginTop: 1 },
    aiBadge: {
        backgroundColor: `${colors.primary}20`, paddingHorizontal: 6, paddingVertical: 1,
        borderRadius: 4,
    },
    aiBadgeText: { fontSize: 10, color: colors.primary, fontWeight: '700' },
    toggleCircle: {
        width: 36, height: 36, borderRadius: 18,
        justifyContent: 'center', alignItems: 'center',
    },
    togglePresent: { backgroundColor: colors.success },
    toggleAbsent: { backgroundColor: `${colors.error}30` },
    toggleIcon: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },

    submitContainer: {
        position: 'absolute', bottom: 0, left: 0, right: 0,
        padding: spacing.md, paddingBottom: 30,
        backgroundColor: colors.background,
        borderTopWidth: 1, borderTopColor: colors.glassBorder,
    },
    submitButton: { borderRadius: borderRadius.lg, overflow: 'hidden', ...shadows.lg },
    submitGradient: { paddingVertical: spacing.lg, alignItems: 'center', borderRadius: borderRadius.lg },
    submitText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
});

export default MarkAttendanceScreen;
