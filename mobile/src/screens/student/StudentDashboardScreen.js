import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    RefreshControl,
    StatusBar,
    SafeAreaView,
    ActivityIndicator,
    Animated,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { colors, spacing, borderRadius, typography, shadows, glass, gradients } from '../../styles/theme';
import { GlassCard, GradientCard } from '../../components/Cards';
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

const StudentDashboardScreen = ({ navigation }) => {
    const [student, setStudent] = useState(null);
    const [subjects, setSubjects] = useState([]);
    const [summary, setSummary] = useState(null);
    const [pendingRatings, setPendingRatings] = useState([]);
    const [todayClasses, setTodayClasses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const fadeAnim = useRef(new Animated.Value(0)).current;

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

            // Sync session with fresh backend data (fixes stale display after promotion/rollover)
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

            // Fade in animation (Moved to finally to ensure visibility)
            Animated.timing(fadeAnim, {
                toValue: 1,
                duration: 600,
                useNativeDriver: true,
            }).start();
        }
    };

    useFocusEffect(
        useCallback(() => {
            loadData();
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

    const getAttendanceColor = (percentage) => {
        if (percentage >= 75) return colors.success;
        if (percentage >= 60) return colors.warning;
        return colors.error;
    };

    const getAttendanceGradient = (percentage) => {
        if (percentage >= 75) return gradients.success.colors;
        if (percentage >= 60) return gradients.warning.colors;
        return gradients.error.colors;
    };

    if (loading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={colors.student} />
                <Text style={styles.loadingText}>Loading your dashboard...</Text>
            </View>
        );
    }

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor={colors.background} />

            <ScrollView
                style={styles.scrollView}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={onRefresh}
                        tintColor={colors.student}
                        colors={[colors.student]}
                    />
                }
                showsVerticalScrollIndicator={false}
            >
                {/* Premium Header with Gradient Background */}
                <View style={styles.headerGradient}>
                    <View style={styles.header}>
                        <View style={styles.headerContent}>
                            <Text style={styles.greeting}>Welcome back,</Text>
                            <Text style={styles.name}>{student?.name}</Text>
                            <View style={styles.badge}>
                                <Text style={styles.badgeText}>
                                    {student?.studyYear} • Section {student?.section}
                                </Text>
                            </View>
                        </View>
                        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
                            <Text style={styles.logoutIcon}>⎋</Text>
                        </TouchableOpacity>
                    </View>
                </View>

                <Animated.View style={{ opacity: fadeAnim }}>
                    {/* Premium Overall Stats Card */}
                    <View style={styles.statsSection}>
                        <GlassCard variant="medium" shadow="xl" style={styles.statsCard}>
                            <View style={styles.statsHeader}>
                                <Text style={styles.statsTitle}>Attendance Overview</Text>
                                <View style={[styles.statusDot, {
                                    backgroundColor: getAttendanceColor(summary?.overall_percentage || 0)
                                }]} />
                            </View>

                            <View style={styles.statsRow}>
                                <View style={styles.statItem}>
                                    <View style={styles.statIconContainer}>
                                        <Text style={styles.statIcon}>📚</Text>
                                    </View>
                                    <Text style={styles.statValue}>{summary?.total_classes || 0}</Text>
                                    <Text style={styles.statLabel}>Total Classes</Text>
                                </View>

                                <View style={styles.statDivider} />

                                <View style={styles.statItem}>
                                    <View style={styles.statIconContainer}>
                                        <Text style={styles.statIcon}>✓</Text>
                                    </View>
                                    <Text style={styles.statValue}>{summary?.attended_classes || 0}</Text>
                                    <Text style={styles.statLabel}>Attended</Text>
                                </View>

                                <View style={styles.statDivider} />

                                <View style={styles.statItem}>
                                    <View style={[styles.percentageCircle, {
                                        borderColor: getAttendanceColor(summary?.overall_percentage || 0)
                                    }]}>
                                        <Text style={[styles.percentageValue, {
                                            color: getAttendanceColor(summary?.overall_percentage || 0)
                                        }]}>
                                            {summary?.overall_percentage || 0}%
                                        </Text>
                                    </View>
                                    <Text style={styles.statLabel}>Overall</Text>
                                </View>
                            </View>
                        </GlassCard>
                    </View>

                    {/* Today's Schedule Section */}
                    <View style={styles.sectionContainer}>
                        <View style={styles.sectionHeader}>
                            <Text style={styles.sectionTitle}>Today's Schedule</Text>
                            <TouchableOpacity onPress={() => navigation.navigate('StudentTimetable')}>
                                <Text style={{ color: colors.primary, fontWeight: '600' }}>View Week</Text>
                            </TouchableOpacity>
                        </View>

                        {todayClasses.length > 0 ? (
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontalScroll}>
                                {todayClasses.map((cls, index) => (
                                    <View key={index} style={styles.todayClassCard}>
                                        <View style={styles.todayClassTime}>
                                            <Text style={styles.timeText}>{cls.time}</Text>
                                            <View style={styles.timeLine} />
                                        </View>
                                        <View style={styles.todayClassInfo}>
                                            <Text style={styles.todaySubject} numberOfLines={1}>{cls.subject}</Text>
                                            <Text style={styles.todayTeacher} numberOfLines={1}>{cls.teacher}</Text>
                                            <View style={styles.roomContainer}>
                                                <Text style={styles.roomText}>Room: {cls.room || 'N/A'}</Text>
                                                <Text style={styles.slotType}>{cls.type === 'theory' ? 'Theory' : 'Lab'}</Text>
                                            </View>
                                        </View>
                                    </View>
                                ))}
                            </ScrollView>
                        ) : (
                            <View style={styles.emptySchedule}>
                                <Text style={styles.emptyScheduleText}>No classes scheduled for today 😴</Text>
                            </View>
                        )}
                    </View>

                    {/* Pending Ratings Section */}
                    {pendingRatings.length > 0 && (
                        <View style={styles.sectionContainer}>
                            <View style={styles.sectionHeader}>
                                <Text style={styles.sectionTitle}>Pending Ratings</Text>
                            </View>
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontalScroll}>
                                {pendingRatings.map(rating => (
                                    <TouchableOpacity
                                        key={rating.class_id}
                                        style={styles.ratingCard}
                                        onPress={() => navigation.navigate('FacultyRating', {
                                            classId: rating.class_id,
                                            subjectName: rating.subject_name,
                                            teacherName: rating.teacher_name,
                                            teacherId: rating.teacher_id
                                        })}
                                    >
                                        <View style={styles.ratingIconBox}>
                                            <Text style={styles.ratingIcon}>⭐</Text>
                                        </View>
                                        <Text numberOfLines={1} style={styles.ratingSubject}>{rating.subject_name}</Text>
                                        <Text numberOfLines={1} style={styles.ratingTeacher}>{rating.teacher_name}</Text>
                                        <Text style={styles.ratingDate}>{new Date(rating.date).toLocaleDateString()}</Text>
                                    </TouchableOpacity>
                                ))}
                            </ScrollView>
                        </View>
                    )}

                    {/* Premium Quick Actions Grid */}
                    <View style={styles.actionsSection}>
                        <Text style={styles.sectionTitle}>Quick Actions</Text>
                        <View style={styles.quickActions}>
                            <TouchableOpacity
                                style={[styles.actionCard, { backgroundColor: colors.studentLight }]}
                                onPress={() => navigation.navigate('Marks')}
                                activeOpacity={0.7}
                            >
                                <View style={[styles.actionIconBox, { backgroundColor: colors.student }]}>
                                    <Text style={styles.actionIcon}>📊</Text>
                                </View>
                                <Text style={styles.actionText}>View Marks</Text>
                                <Text style={styles.actionSubtext}>Check scores</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[styles.actionCard, { backgroundColor: colors.teacherLight }]}
                                onPress={() => navigation.navigate('LeaveApply')}
                                activeOpacity={0.7}
                            >
                                <View style={[styles.actionIconBox, { backgroundColor: colors.teacher }]}>
                                    <Text style={styles.actionIcon}>📝</Text>
                                </View>
                                <Text style={styles.actionText}>Apply Leave</Text>
                                <Text style={styles.actionSubtext}>Request absence</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[styles.actionCard, { backgroundColor: colors.adminLight }]}
                                onPress={() => navigation.navigate('Notifications')}
                                activeOpacity={0.7}
                            >
                                <View style={[styles.actionIconBox, { backgroundColor: colors.admin }]}>
                                    <Text style={styles.actionIcon}>🔔</Text>
                                </View>
                                <Text style={styles.actionText}>Notices</Text>
                                <Text style={styles.actionSubtext}>View updates</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[styles.actionCard, { backgroundColor: 'rgba(99, 102, 241, 0.1)' }]}
                                onPress={() => navigation.navigate('StudentTimetable')}
                                activeOpacity={0.7}
                            >
                                <View style={[styles.actionIconBox, { backgroundColor: '#6366F1' }]}>
                                    <Text style={styles.actionIcon}>📅</Text>
                                </View>
                                <Text style={styles.actionText}>Timetable</Text>
                                <Text style={styles.actionSubtext}>Class schedule</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[styles.actionCard, { backgroundColor: 'rgba(245, 158, 11, 0.1)' }]}
                                onPress={() => navigation.navigate('StudentAssignments')}
                                activeOpacity={0.7}
                            >
                                <View style={[styles.actionIconBox, { backgroundColor: '#F59E0B' }]}>
                                    <Text style={styles.actionIcon}>📚</Text>
                                </View>
                                <Text style={styles.actionText}>Assignments</Text>
                                <Text style={styles.actionSubtext}>View tasks</Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* Premium Subjects Section */}
                    <View style={styles.subjectsSection}>
                        <View style={styles.sectionHeader}>
                            <Text style={styles.sectionTitle}>Your Subjects</Text>
                            <View style={styles.countBadge}>
                                <Text style={styles.countText}>{subjects.length}</Text>
                            </View>
                        </View>

                        {subjects?.map((subject, index) => (
                            <TouchableOpacity
                                key={subject.subject_id}
                                style={styles.subjectCard}
                                onPress={() =>
                                    navigation.navigate('SubjectDetail', {
                                        subjectId: subject.subject_id,
                                        subjectName: subject.subject_name,
                                        collegeId: student.collegeId,
                                    })
                                }
                                activeOpacity={0.8}
                            >
                                <View style={styles.subjectGradient}>
                                    <View style={styles.subjectHeader}>
                                        <View style={styles.subjectInfo}>
                                            <Text style={styles.subjectName}>{subject.subject_name}</Text>
                                            <Text style={styles.subjectCode}>{subject.subject_code}</Text>
                                            <View style={styles.subjectMeta}>
                                                <View style={styles.metaItem}>
                                                    <Text style={styles.metaIcon}>📚</Text>
                                                    <Text style={styles.metaText}>{subject.assignments_count}</Text>
                                                </View>
                                                <View style={styles.metaItem}>
                                                    <Text style={styles.metaIcon}>📄</Text>
                                                    <Text style={styles.metaText}>{subject.materials_count}</Text>
                                                </View>
                                            </View>
                                        </View>

                                        <View style={styles.attendanceSection}>
                                            <View style={[styles.attendanceRing, {
                                                borderColor: getAttendanceColor(subject.percentage)
                                            }]}>
                                                <Text style={[styles.attendancePercent, {
                                                    color: getAttendanceColor(subject.percentage)
                                                }]}>
                                                    {subject.percentage}%
                                                </Text>
                                            </View>
                                            <Text style={styles.attendanceLabel}>
                                                {subject.attended_classes}/{subject.total_classes} classes
                                            </Text>
                                        </View>
                                    </View>

                                    {/* Progress Bar */}
                                    <View style={styles.progressBarContainer}>
                                        <View style={styles.progressBarBackground}>
                                            <View
                                                style={[styles.progressBarFill, {
                                                    width: `${subject.percentage}%`,
                                                    backgroundColor: getAttendanceColor(subject.percentage)
                                                }]}
                                            />
                                        </View>
                                    </View>
                                </View>
                            </TouchableOpacity>
                        ))}
                    </View>

                    <View style={styles.footer} />
                </Animated.View>
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: colors.background,
    },
    loadingText: {
        ...typography.bodySmall,
        marginTop: spacing.md,
        color: colors.textSecondary,
    },
    scrollView: {
        flex: 1,
    },
    headerGradient: {
        backgroundColor: colors.backgroundLight,
        borderBottomLeftRadius: borderRadius.xxl,
        borderBottomRightRadius: borderRadius.xxl,
        ...shadows.lg,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        padding: spacing.xl,
        paddingTop: spacing.xxl,
    },
    headerContent: {
        flex: 1,
    },
    greeting: {
        ...typography.bodySmall,
        color: colors.textSecondary,
        marginBottom: 4,
    },
    name: {
        ...typography.h1,
        marginBottom: spacing.sm,
    },
    badge: {
        backgroundColor: colors.studentLight,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.xs,
        borderRadius: borderRadius.full,
        alignSelf: 'flex-start',
        borderWidth: 1,
        borderColor: colors.student,
    },
    badgeText: {
        ...typography.captionBold,
        color: colors.student,
    },
    logoutButton: {
        width: 44,
        height: 44,
        backgroundColor: colors.surface,
        borderRadius: borderRadius.md,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: colors.glassBorder,
    },
    logoutIcon: {
        fontSize: 20,
    },
    statsSection: {
        paddingHorizontal: spacing.md,
        marginTop: -10, // Moved down (was -40)
        marginBottom: spacing.xl,
    },
    statsCard: {
        padding: spacing.sm, // Very compact padding
        paddingVertical: spacing.md,
    },
    statsHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: spacing.sm,
        paddingHorizontal: spacing.sm,
    },
    statsTitle: {
        ...typography.bodyBold, // Smaller title
        fontSize: 14,
    },
    statusDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    statsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-around', // Distribute evenly
    },
    statItem: {
        alignItems: 'center',
    },
    statIconContainer: {
        width: 32, // Tiny icon box
        height: 32,
        backgroundColor: colors.surface,
        borderRadius: borderRadius.md,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 2,
    },
    statIcon: {
        fontSize: 16,
    },
    statValue: {
        ...typography.h4,
        fontSize: 16,
        marginBottom: 0,
    },
    statLabel: {
        ...typography.caption,
        color: colors.textMuted,
        fontSize: 9,
    },
    statDivider: {
        width: 1,
        height: 30, // Tiny divider
        backgroundColor: colors.glassBorder,
        marginHorizontal: spacing.xs,
    },
    percentageCircle: {
        width: 40, // Tiny circle
        height: 40,
        borderRadius: 20,
        borderWidth: 3,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: colors.backgroundLight,
    },
    percentageValue: {
        fontSize: 10,
        fontWeight: 'bold',
    },
    actionsSection: {
        paddingHorizontal: spacing.lg,
        marginBottom: spacing.xl,
    },
    sectionTitle: {
        ...typography.h3,
        marginBottom: spacing.md,
    },
    quickActions: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: spacing.md,
    },
    actionCard: {
        width: '47%',
        aspectRatio: 1.2,
        borderRadius: borderRadius.xl,
        padding: spacing.lg,
        justifyContent: 'space-between',
        borderWidth: 1,
        borderColor: colors.glassBorder,
        ...shadows.md,
    },
    actionIconBox: {
        width: 52,
        height: 52,
        borderRadius: borderRadius.md,
        justifyContent: 'center',
        alignItems: 'center',
        ...shadows.sm,
    },
    actionIcon: {
        fontSize: 26,
    },
    actionText: {
        ...typography.bodyMedium,
        color: colors.text,
        marginTop: spacing.xs,
    },
    actionSubtext: {
        ...typography.caption,
        color: colors.textSecondary,
    },
    subjectsSection: {
        paddingHorizontal: spacing.lg,
        marginBottom: spacing.xl,
    },
    sectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: spacing.md,
    },
    countBadge: {
        backgroundColor: colors.surface,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.xs,
        borderRadius: borderRadius.full,
        borderWidth: 1,
        borderColor: colors.glassBorder,
    },
    countText: {
        ...typography.captionBold,
        color: colors.student,
    },
    subjectCard: {
        marginBottom: spacing.md,
        borderRadius: borderRadius.xl,
        overflow: 'hidden',
        ...shadows.md,
    },
    subjectGradient: {
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.glassBorder,
        padding: spacing.lg,
    },
    subjectHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    subjectInfo: {
        flex: 1,
        marginRight: spacing.md,
    },
    subjectName: {
        ...typography.h4,
        marginBottom: 4,
    },
    subjectCode: {
        ...typography.caption,
        color: colors.student,
        marginBottom: spacing.sm,
    },
    subjectMeta: {
        flexDirection: 'row',
        gap: spacing.md,
    },
    metaItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    metaIcon: {
        fontSize: 14,
    },
    metaText: {
        ...typography.caption,
        color: colors.textSecondary,
    },
    attendanceSection: {
        alignItems: 'center',
    },
    attendanceRing: {
        width: 72,
        height: 72,
        borderRadius: 36,
        borderWidth: 4,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: colors.backgroundLight,
        marginBottom: spacing.xs,
    },
    attendancePercent: {
        ...typography.h3,
        fontWeight: '800',
    },
    attendanceLabel: {
        ...typography.caption,
        color: colors.textMuted,
        textAlign: 'center',
    },
    progressBarContainer: {
        marginTop: spacing.md,
    },
    progressBarBackground: {
        height: 6,
        backgroundColor: colors.surface,
        borderRadius: 3,
        overflow: 'hidden',
    },
    progressBarFill: {
        height: '100%',
        borderRadius: 3,
    },
    footer: {
        height: 100,
    },
    sectionContainer: {
        marginBottom: spacing.xl,
    },
    horizontalScroll: {
        paddingHorizontal: spacing.lg,
        paddingBottom: spacing.sm
    },
    ratingCard: {
        width: 140,
        backgroundColor: colors.card,
        borderRadius: borderRadius.lg,
        padding: spacing.md,
        marginRight: spacing.md,
        borderWidth: 1,
        borderColor: colors.glassBorder,
        ...shadows.sm,
    },
    ratingIconBox: {
        width: 36, height: 36, borderRadius: 18,
        backgroundColor: colors.warning + '20',
        justifyContent: 'center', alignItems: 'center', marginBottom: spacing.sm
    },
    ratingIcon: { fontSize: 18 },
    ratingTeacher: { ...typography.caption, color: colors.textMuted },
    ratingSubject: { ...typography.bodyBold, color: colors.text, marginBottom: 2 },
    ratingDate: { ...typography.caption, color: colors.textSecondary, marginTop: 4 },

    todayClassCard: {
        width: 220,
        backgroundColor: colors.card,
        borderRadius: borderRadius.lg,
        padding: spacing.md,
        marginRight: spacing.md,
        borderWidth: 1,
        borderColor: colors.glassBorder,
        flexDirection: 'row',
        ...shadows.sm,
    },
    todayClassTime: {
        alignItems: 'center',
        paddingRight: spacing.md,
        borderRightWidth: 1,
        borderRightColor: colors.glassBorder,
        marginRight: spacing.md,
        justifyContent: 'center',
        width: 70
    },
    timeText: {
        ...typography.captionBold,
        color: colors.primary,
        textAlign: 'center'
    },
    todayClassInfo: {
        flex: 1,
        justifyContent: 'center',
    },
    todaySubject: {
        ...typography.bodyBold,
        color: colors.text,
        marginBottom: 2,
    },
    todayTeacher: {
        ...typography.caption,
        color: colors.textSecondary,
        marginBottom: 4,
    },
    roomContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    roomText: {
        fontSize: 10,
        color: colors.textMuted,
        backgroundColor: colors.surface,
        paddingHorizontal: 4,
        paddingVertical: 2,
        borderRadius: 4
    },
    slotType: {
        fontSize: 10,
        color: colors.student,
        fontWeight: 'bold',
    },
    emptySchedule: {
        padding: spacing.lg,
        alignItems: 'center',
        backgroundColor: colors.card,
        borderRadius: borderRadius.lg,
        borderWidth: 1,
        borderColor: colors.glassBorder,
        borderStyle: 'dashed'
    },
    emptyScheduleText: {
        color: colors.textSecondary,
        fontStyle: 'italic'
    },
});

export default StudentDashboardScreen;
