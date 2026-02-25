import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    RefreshControl,
    StatusBar,
    ActivityIndicator,
    Animated,
    Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons, FontAwesome5 } from '@expo/vector-icons';
import {
    getStudentSession,
    saveStudentSession,
    getStudentSubjects,
    getAttendanceSummary,
    getPendingRatings,
    clearStudentSession,
    updateStudentPushToken,
    getStudentTimetable,
} from '../../services/api';
import { usePushNotifications } from '../../hooks/usePushNotifications';

const { width } = Dimensions.get('window');

// ─── Color Palette (Matching Admin/Portal Theme & New UI) ───
const C = {
    navyDeep: '#060e1a',
    navyPrimary: '#0b1628',
    navyCard: '#121b2b',       // Slightly lighter for the cards to stand out
    navyLighter: '#101f36',
    navyBorder: '#1e2b40',
    steelBlue: '#3d6a9e',
    steelLight: '#5a8ec4',
    white: '#ffffff',
    whiteMuted: '#c8d6e5',
    whiteSubtle: '#8a9bb5',
    green: '#34d399',          // Optimal Neon Green
    amber: '#fbbf24',          // Low Yellow/Amber
    red: '#f87171',            // Critical Red
};

// Helper function for top stats bar colors
const getHeaderColor = (percentage) => {
    if (percentage >= 75) return C.green;
    if (percentage >= 60) return C.amber;
    return C.red;
};

// ─── New Stylized Animated Subject Card Component ───
const AnimatedSubjectCard = ({ subject, index, navigation, student }) => {
    const fillAnim = useRef(new Animated.Value(0)).current;

    // Determine Status Colors and Labels based on percentage
    let statusColor = C.red;
    let statusText = 'CRITICAL';
    let statusBg = 'rgba(248, 113, 113, 0.12)'; 

    if (subject.percentage >= 75) {
        statusColor = C.green;
        statusText = 'OPTIMAL';
        statusBg = 'rgba(52, 211, 153, 0.12)'; 
    } else if (subject.percentage >= 60) {
        statusColor = C.amber;
        statusText = 'LOW';
        statusBg = 'rgba(251, 191, 36, 0.12)'; 
    }

    useEffect(() => {
        fillAnim.setValue(0);
        
        // The background fill animation
        Animated.timing(fillAnim, {
            toValue: subject.percentage,
            duration: 1200, 
            delay: index * 150, // Staggered waterfall effect
            useNativeDriver: false, 
        }).start();
    }, [subject.percentage]);

    const widthInterpolation = fillAnim.interpolate({
        inputRange: [0, 100],
        outputRange: ['0%', '100%'],
        extrapolate: 'clamp',
    });

    return (
        <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => navigation.navigate('SubjectDetail', {
                subjectId: subject.subject_id,
                subjectName: subject.subject_name,
                collegeId: student.collegeId,
            })}
            style={styles.cardContainer}
        >
            {/* 1. Animated Background Fill */}
            <Animated.View style={[styles.cardBgFill, { width: widthInterpolation, backgroundColor: statusBg }]} />

            {/* 2. Left Edge Neon Glow Line */}
            <View style={[styles.leftGlowLine, { backgroundColor: statusColor, shadowColor: statusColor }]} />

            {/* 3. Card Content (Positioned ABOVE the background fill) */}
            <View style={styles.cardContent}>
                
                {/* Circular Status Ring */}
                <View style={[styles.circularBadge, { borderColor: statusColor }]}>
                    <Text style={styles.badgeCodeText} numberOfLines={1}>{subject.subject_code}</Text>
                    <Text style={[styles.badgePercentText, { color: statusColor }]}>{subject.percentage}%</Text>
                </View>

                {/* Text and Meta Details */}
                <View style={styles.infoContainer}>
                    <Text style={styles.subjectNameText} numberOfLines={1}>{subject.subject_name}</Text>
                    
                    <View style={styles.metaRow}>
                        <Text style={styles.metaClassesText}>{subject.attended_classes} of {subject.total_classes} CLASSES</Text>
                        <Text style={styles.metaDot}> • </Text>
                        
                        {/* Status Pill */}
                        <View style={[styles.statusPill, { backgroundColor: statusBg }]}>
                            <Text style={[styles.statusPillText, { color: statusColor }]}>{statusText}</Text>
                        </View>
                    </View>
                </View>
            </View>
        </TouchableOpacity>
    );
};


const StudentDashboardScreen = ({ navigation }) => {
    const [student, setStudent] = useState(null);
    const [subjects, setSubjects] = useState([]);
    const [summary, setSummary] = useState(null);
    const [pendingRatings, setPendingRatings] = useState([]);
    const [todayClasses, setTodayClasses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(30)).current;

    // Push Notifications
    const { expoPushToken } = usePushNotifications();

    // Sync Push Token
    useEffect(() => {
        if (expoPushToken && student) {
            const syncToken = async () => {
                try {
                    await updateStudentPushToken(student.collegeId, expoPushToken);
                } catch (e) {
                    console.log("Error syncing push token (Student)", e);
                }
            };
            syncToken();
        }
    }, [expoPushToken, student]);

    const loadData = async () => {
        try {
            const session = await getStudentSession();
            if (!session) {
                navigation.replace('StudentLogin');
                return;
            }
            setStudent(session);

            // Load essential data first
            const [subjectsRes, summaryRes, ratingsRes] = await Promise.all([
                getStudentSubjects(session.collegeId),
                getAttendanceSummary(session.collegeId),
                getPendingRatings(session.studentId)
            ]);

            setSubjects(subjectsRes.subjects || []);
            setSummary(summaryRes);
            setPendingRatings(ratingsRes.pending_ratings || []);

            // Sync session with fresh backend data
            if (subjectsRes.study_year && subjectsRes.section) {
                if (session.studyYear !== subjectsRes.study_year || session.section !== subjectsRes.section) {
                    const updatedSession = {
                        ...session,
                        studyYear: subjectsRes.study_year,
                        section: subjectsRes.section,
                    };
                    setStudent(updatedSession);
                    await saveStudentSession(updatedSession);
                }
            }

            // Load timetable separately
            try {
                const timetableRes = await getStudentTimetable(session.collegeId);
                const dayIndex = new Date().getDay() - 1;
                const slots = timetableRes?.slots || [];
                const entries = timetableRes?.entries || [];

                const todayList = [];
                if (dayIndex >= 0 && dayIndex <= 5) {
                    slots.forEach(slot => {
                        if (slot.type === 'break' || slot.type === 'lunch') return;

                        const entry = entries.find(e => e.day === dayIndex && e.slot_id === slot.id);
                        if (entry) {
                            todayList.push({
                                time: `${slot.start} - ${slot.end}`,
                                subject: entry.subject_name,
                                teacher: entry.teacher_name,
                                room: entry.room,
                                type: slot.type
                            });
                        }
                    });
                }
                setTodayClasses(todayList);
            } catch (ignored) {
                // Timetable load is non-critical, ignore errors
            }

        } catch (error) {
            console.error('Error loading dashboard:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useFocusEffect(
        useCallback(() => {
            loadData();
            Animated.parallel([
                Animated.timing(fadeAnim, {
                    toValue: 1,
                    duration: 700,
                    useNativeDriver: true,
                }),
                Animated.spring(slideAnim, {
                    toValue: 0,
                    friction: 8,
                    useNativeDriver: true,
                }),
            ]).start();
        }, [])
    );

    const onRefresh = () => {
        setRefreshing(true);
        loadData();
    };

    const handleLogout = async () => {
        await clearStudentSession();
        navigation.replace('PortalSelect');
    };

    const quickActions = [
        { id: 'marks', iconName: 'chart-pie', title: 'Marks', subtitle: 'View scores', screen: 'Marks' },
        { id: 'leave', iconName: 'file-signature', title: 'Apply Leave', subtitle: 'Request absence', screen: 'LeaveApply' },
        { id: 'notices', iconName: 'bullhorn', title: 'Notices', subtitle: 'Latest updates', screen: 'Notifications' },
        { id: 'timetable', iconName: 'calendar-alt', title: 'Timetable', subtitle: 'Weekly schedule', screen: 'StudentTimetable' },
        { id: 'assignments', iconName: 'book', title: 'Tasks', subtitle: 'Assignments', screen: 'StudentAssignments' },
    ];

    if (loading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={C.steelBlue} />
            </View>
        );
    }

    return (
        <View style={styles.root}>
            <StatusBar barStyle="light-content" backgroundColor={C.navyDeep} />

            <SafeAreaView style={styles.container}>
                {/* Top accent */}
                <View style={styles.topAccent} />

                {/* Header */}
                <View style={styles.header}>
                    <View style={styles.headerLeft}>
                        <View>
                            <Text style={styles.greeting}>Welcome back,</Text>
                            <Text style={styles.headerTitle}>{student?.name}</Text>
                            <Text style={styles.headerSubtitle}>
                                Year {student?.studyYear} • Section {student?.section}
                            </Text>
                        </View>
                    </View>
                    <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
                        <Ionicons name="power" size={16} color={C.whiteMuted} />
                    </TouchableOpacity>
                </View>

                {/* Quick Stats Bar */}
                <View style={styles.statsBar}>
                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.statsBarContent}
                    >
                        <View style={styles.statItem}>
                            <Text style={[styles.statValue, { color: getHeaderColor(summary?.overall_percentage || 0) }]}>
                                {summary?.overall_percentage || 0}%
                            </Text>
                            <Text style={styles.statLabel}>Overall Attendance</Text>
                        </View>
                        <View style={styles.statDivider} />
                        
                        <View style={styles.statItem}>
                            <Text style={styles.statValue}>{summary?.attended_classes || 0} / {summary?.total_classes || 0}</Text>
                            <Text style={styles.statLabel}>Classes Attended</Text>
                        </View>
                        <View style={styles.statDivider} />
                        
                        <View style={styles.statItem}>
                            <Text style={styles.statValue}>{subjects.length}</Text>
                            <Text style={styles.statLabel}>Enrolled Subjects</Text>
                        </View>
                    </ScrollView>
                </View>

                <Animated.ScrollView
                    style={[styles.scrollView, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}
                    contentContainerStyle={styles.scrollContent}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={onRefresh}
                            tintColor={C.steelBlue}
                            colors={[C.steelBlue]}
                        />
                    }
                    showsVerticalScrollIndicator={false}
                >
                    {/* Attention Needed (Pending Ratings) */}
                    {pendingRatings.length > 0 && (
                        <View style={styles.section}>
                            <SectionLabel text="Attention Needed" />
                            {pendingRatings.map((rating, index) => (
                                <TouchableOpacity
                                    key={index}
                                    activeOpacity={0.8}
                                    onPress={() => navigation.navigate('FacultyRating', {
                                        classId: rating.class_id,
                                        subjectName: rating.subject_name,
                                        teacherName: rating.teacher_name,
                                        teacherId: rating.teacher_id
                                    })}
                                >
                                    <View style={styles.alertCard}>
                                        <View style={[styles.alertIcon, { backgroundColor: 'rgba(212, 160, 84, 0.12)' }]}>
                                            <FontAwesome5 name="star-half-alt" size={14} color={C.amber} />
                                        </View>
                                        <View style={{ flex: 1 }}>
                                            <Text style={[styles.alertTitle, { color: C.amber }]}>Pending Feedback</Text>
                                            <Text style={styles.alertDesc}>Rate {rating.teacher_name} for {rating.subject_name}</Text>
                                        </View>
                                        <Ionicons name="arrow-forward" size={14} color={C.whiteSubtle} />
                                    </View>
                                </TouchableOpacity>
                            ))}
                        </View>
                    )}

                    {/* Today's Schedule */}
                    <View style={styles.section}>
                        <SectionLabel text="Today's Schedule" />
                        {todayClasses.length > 0 ? (
                            todayClasses.map((cls, index) => (
                                <View key={index} style={[styles.scheduleCard, index === todayClasses.length - 1 && { marginBottom: 0 }]}>
                                    <View style={styles.scheduleTimeBox}>
                                        <Text style={styles.scheduleTimeText}>{cls.time.split(' - ')[0]}</Text>
                                        <Text style={styles.scheduleTimeTextSub}>to {cls.time.split(' - ')[1]}</Text>
                                    </View>
                                    <View style={styles.scheduleDivider} />
                                    <View style={styles.scheduleInfo}>
                                        <Text style={styles.scheduleSubject} numberOfLines={1}>{cls.subject}</Text>
                                        <Text style={styles.scheduleTeacher} numberOfLines={1}>{cls.teacher}</Text>
                                        <View style={styles.scheduleFooter}>
                                            <Text style={styles.scheduleMeta}>Room: {cls.room || 'N/A'}</Text>
                                            <View style={styles.typeBadge}>
                                                <Text style={styles.typeBadgeText}>{cls.type === 'theory' ? 'Theory' : 'Lab'}</Text>
                                            </View>
                                        </View>
                                    </View>
                                </View>
                            ))
                        ) : (
                            <View style={styles.emptyCard}>
                                <FontAwesome5 name="bed" size={20} color={C.whiteSubtle} style={{ marginBottom: 8 }} />
                                <Text style={styles.emptyText}>No classes scheduled for today.</Text>
                            </View>
                        )}
                    </View>

                    {/* Control Center */}
                    <View style={styles.section}>
                        <SectionLabel text="Control Center" />
                        <View style={styles.gridContainer}>
                            {quickActions.map((item) => (
                                <TouchableOpacity
                                    key={item.id}
                                    style={styles.gridItem}
                                    onPress={() => navigation.navigate(item.screen)}
                                    activeOpacity={0.7}
                                >
                                    <View style={styles.menuCard}>
                                        <View style={styles.menuIconBox}>
                                            <FontAwesome5 name={item.iconName} size={16} color={C.whiteMuted} />
                                        </View>
                                        <Text style={styles.menuTitle}>{item.title}</Text>
                                        <Text style={styles.menuSubtitle}>{item.subtitle}</Text>
                                    </View>
                                </TouchableOpacity>
                            ))}
                        </View>
                    </View>

                    {/* New Animated Subject Overview */}
                    <View style={styles.section}>
                        <SectionLabel text="Subject Overview" />
                        {subjects.map((subject, index) => (
                            <AnimatedSubjectCard 
                                key={subject.subject_id}
                                subject={subject}
                                index={index}
                                navigation={navigation}
                                student={student}
                            />
                        ))}
                    </View>

                    <View style={{ height: 80 }} />
                </Animated.ScrollView>
            </SafeAreaView>
        </View>
    );
};

// ─── Shared Sub-components ───

const SectionLabel = ({ text }) => (
    <View style={styles.sectionLabel}>
        <View style={styles.sectionLabelLine} />
        <Text style={styles.sectionLabelText}>{text.toUpperCase()}</Text>
        <View style={styles.sectionLabelLine} />
    </View>
);

// ─── Styles ───
const styles = StyleSheet.create({
    root: {
        flex: 1,
        backgroundColor: C.navyDeep,
    },
    container: {
        flex: 1,
    },
    loadingContainer: {
        flex: 1,
        backgroundColor: C.navyDeep,
        justifyContent: 'center',
        alignItems: 'center',
    },

    // Top accent
    topAccent: {
        height: 2.5,
        backgroundColor: C.steelBlue,
        opacity: 0.6,
    },

    // Header
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingVertical: 16,
        borderBottomWidth: 1,
        borderBottomColor: C.navyBorder,
        backgroundColor: 'rgba(6, 14, 26, 0.92)',
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    greeting: {
        color: C.whiteSubtle,
        fontSize: 12,
        fontWeight: '400',
        letterSpacing: 0.3,
    },
    headerTitle: {
        color: C.white,
        fontSize: 22,
        fontWeight: '700',
        letterSpacing: -0.3,
        marginTop: 2,
    },
    headerSubtitle: {
        color: C.steelLight,
        fontSize: 11,
        fontWeight: '600',
        marginTop: 4,
        letterSpacing: 0.5,
    },
    logoutBtn: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: C.navyCard,
        borderWidth: 1,
        borderColor: C.navyBorder,
        justifyContent: 'center',
        alignItems: 'center',
    },

    // Stats Bar
    statsBar: {
        borderBottomWidth: 1,
        borderBottomColor: C.navyBorder,
        backgroundColor: C.navyPrimary,
    },
    statsBarContent: {
        paddingHorizontal: 16,
        paddingVertical: 14,
    },
    statItem: {
        alignItems: 'center',
        paddingHorizontal: 14,
    },
    statValue: {
        color: C.white,
        fontSize: 20,
        fontWeight: '700',
    },
    statLabel: {
        color: C.whiteSubtle,
        fontSize: 10,
        marginTop: 2,
        letterSpacing: 0.3,
    },
    statDivider: {
        width: 1,
        height: 28,
        backgroundColor: C.navyBorder,
    },

    // Scroll
    scrollView: {
        flex: 1,
    },
    scrollContent: {
        paddingTop: 8,
    },

    // Section
    section: {
        paddingHorizontal: 20,
        marginBottom: 8,
    },
    sectionLabel: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 16,
        marginBottom: 14,
    },
    sectionLabelLine: {
        flex: 1,
        height: 1,
        backgroundColor: C.navyBorder,
    },
    sectionLabelText: {
        fontSize: 9,
        color: C.whiteSubtle,
        fontWeight: '600',
        letterSpacing: 3,
        marginHorizontal: 14,
    },

    // Alert Cards (Pending Ratings)
    alertCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: C.navyCard,
        borderWidth: 1,
        borderColor: C.navyBorder,
        borderRadius: 12,
        padding: 14,
        marginBottom: 8,
    },
    alertIcon: {
        width: 36,
        height: 36,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    alertTitle: {
        fontWeight: '700',
        fontSize: 14,
    },
    alertDesc: {
        color: C.whiteSubtle,
        fontSize: 11,
        marginTop: 2,
    },

    // Today's Schedule Cards
    scheduleCard: {
        flexDirection: 'row',
        backgroundColor: C.navyCard,
        borderWidth: 1,
        borderColor: C.navyBorder,
        borderRadius: 12,
        marginBottom: 8,
        overflow: 'hidden',
    },
    scheduleTimeBox: {
        width: 80,
        backgroundColor: C.navyLighter,
        justifyContent: 'center',
        alignItems: 'center',
        paddingVertical: 12,
    },
    scheduleTimeText: {
        color: C.white,
        fontSize: 13,
        fontWeight: '700',
    },
    scheduleTimeTextSub: {
        color: C.whiteSubtle,
        fontSize: 9,
        marginTop: 2,
    },
    scheduleDivider: {
        width: 1,
        backgroundColor: C.navyBorder,
    },
    scheduleInfo: {
        flex: 1,
        padding: 12,
        justifyContent: 'center',
    },
    scheduleSubject: {
        color: C.white,
        fontWeight: '700',
        fontSize: 14,
        marginBottom: 2,
    },
    scheduleTeacher: {
        color: C.whiteMuted,
        fontSize: 11,
        marginBottom: 8,
    },
    scheduleFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    scheduleMeta: {
        color: C.whiteSubtle,
        fontSize: 10,
    },
    typeBadge: {
        backgroundColor: 'rgba(61, 106, 158, 0.15)',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 4,
    },
    typeBadgeText: {
        color: C.steelLight,
        fontSize: 9,
        fontWeight: '700',
        textTransform: 'uppercase',
    },

    // Empty State
    emptyCard: {
        backgroundColor: C.navyCard,
        borderWidth: 1,
        borderColor: C.navyBorder,
        borderRadius: 12,
        padding: 24,
        alignItems: 'center',
        justifyContent: 'center',
        borderStyle: 'dashed',
    },
    emptyText: {
        color: C.whiteSubtle,
        fontSize: 12,
        fontStyle: 'italic',
    },

    // Control Center Grid
    gridContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    gridItem: {
        width: (width - 40 - 20) / 3,
    },
    menuCard: {
        backgroundColor: C.navyCard,
        borderWidth: 1,
        borderColor: C.navyBorder,
        borderRadius: 12,
        padding: 14,
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: 105,
    },
    menuIconBox: {
        width: 38,
        height: 38,
        borderRadius: 10,
        backgroundColor: C.navyLighter,
        borderWidth: 1,
        borderColor: C.navyBorder,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 10,
    },
    menuTitle: {
        color: C.white,
        fontWeight: '600',
        fontSize: 12,
        textAlign: 'center',
    },
    menuSubtitle: {
        color: C.whiteSubtle,
        fontSize: 9,
        textAlign: 'center',
        marginTop: 2,
        letterSpacing: 0.2,
    },

    // ─── Stylized Subject Card CSS (Matching Screenshot) ───
    cardContainer: {
        backgroundColor: C.navyCard,
        borderRadius: 16,
        marginBottom: 12,
        overflow: 'hidden', // Crucial to keep the animated fill inside the rounded borders
        position: 'relative',
        borderWidth: 1,
        borderColor: C.navyBorder,
    },
    cardBgFill: {
        position: 'absolute',
        top: 0,
        bottom: 0,
        left: 0,
        // width and color handled dynamically
    },
    leftGlowLine: {
        position: 'absolute',
        left: 0,
        top: 16,
        bottom: 16,
        width: 4,
        borderTopRightRadius: 4,
        borderBottomRightRadius: 4,
        zIndex: 5, // Above everything
        // Glow effect
        shadowOffset: { width: 2, height: 0 },
        shadowOpacity: 0.8,
        shadowRadius: 6,
        elevation: 5,
    },
    cardContent: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
        zIndex: 2, // Keeps text above the animated background
    },
    circularBadge: {
        width: 52,
        height: 52,
        borderRadius: 26,
        borderWidth: 3,
        backgroundColor: C.navyDeep, // Deep inner contrast
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 16,
    },
    badgeCodeText: {
        color: C.white,
        fontSize: 10,
        fontWeight: '800',
        marginBottom: 2,
    },
    badgePercentText: {
        fontSize: 12,
        fontWeight: '900',
    },
    infoContainer: {
        flex: 1,
        justifyContent: 'center',
    },
    subjectNameText: {
        color: C.white,
        fontSize: 16,
        fontWeight: 'bold',
        marginBottom: 6,
    },
    metaRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    metaClassesText: {
        color: C.whiteSubtle,
        fontSize: 11,
        fontWeight: '600',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    metaDot: {
        color: C.steelBlue,
        fontSize: 12,
        marginHorizontal: 6,
    },
    statusPill: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    statusPillText: {
        fontSize: 9,
        fontWeight: '900',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
});

export default StudentDashboardScreen;