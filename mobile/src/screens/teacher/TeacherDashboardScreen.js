import React, { useState, useEffect, useCallback } from 'react';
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
import { colors, spacing, borderRadius, typography, shadows, glass } from '../../styles/theme';
import { GlassCard } from '../../components/Cards';
import { getTeacherSession, clearTeacherSession, getTodayClasses, getTeacherProfile, saveTeacherSession, updateTeacherPushToken } from '../../services/api';
import { usePushNotifications } from '../../hooks/usePushNotifications';

const TeacherDashboardScreen = ({ navigation }) => {
    const [teacher, setTeacher] = useState(null);
    const [todayClasses, setTodayClasses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const fadeAnim = new Animated.Value(0);

    // Push Notifications
    const { expoPushToken } = usePushNotifications();

    // Sync Push Token
    useEffect(() => {
        if (expoPushToken && teacher) {
            const syncToken = async () => {
                try {
                    const session = await getTeacherSession();
                    if (session?.token) {
                        await updateTeacherPushToken(session.token, expoPushToken);
                        console.log("Push Token Synced");
                    }
                } catch (e) {
                    console.log("Error syncing push token", e);
                }
            };
            syncToken();
        }
    }, [expoPushToken, teacher]);

    const loadData = async () => {
        try {
            const session = await getTeacherSession();
            if (!session.token) {
                navigation.replace('TeacherLogin');
                return;
            }
            setTeacher(session.data);

            // Fetch fresh profile to sync Batch Admin status
            const profileRes = await getTeacherProfile(session.token);
            if (profileRes.status === 'success') {
                const freshTeacher = profileRes.teacher;
                // Merge fresh data
                const updatedTeacher = {
                    ...session.data,
                    isBatchAdmin: freshTeacher.is_batch_admin,
                    batchYear: freshTeacher.batch_admin_year,
                    batchSection: freshTeacher.batch_admin_section,
                    batchBranchName: freshTeacher.batch_admin_branch_name,
                };
                setTeacher(updatedTeacher);
                // Update storage
                await saveTeacherSession(session.token, updatedTeacher);
            }

            const classesRes = await getTodayClasses(session.token);
            setTodayClasses(classesRes.classes || []);

            Animated.timing(fadeAnim, {
                toValue: 1,
                duration: 600,
                useNativeDriver: true,
            }).start();
        } catch (error) {
            console.error('Error loading dashboard:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
            // Ensure content is visible even if data load fails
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
        await clearTeacherSession();
        navigation.replace('PortalSelect');
    };

    if (loading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={colors.teacher} />
                <Text style={styles.loadingText}>Loading dashboard...</Text>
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
                        tintColor={colors.teacher}
                        colors={[colors.teacher]}
                    />
                }
                showsVerticalScrollIndicator={false}
            >
                {/* Premium Header */}
                <View style={styles.headerGradient}>
                    <View style={styles.header}>
                        <View style={styles.headerContent}>
                            <Text style={styles.greeting}>Good day,</Text>
                            <Text style={styles.name}>{teacher?.name}</Text>
                            {teacher?.isBatchAdmin && (
                                <View style={styles.adminBadge}>
                                    <Text style={styles.adminBadgeIcon}>👥</Text>
                                    <Text style={styles.adminBadgeText}>
                                        Batch Admin • {teacher?.batchYear} {teacher?.batchSection}
                                    </Text>
                                </View>
                            )}
                            {/* DEBUG: Show status if not admin */}
                            {!teacher?.isBatchAdmin && (
                                <View style={[styles.adminBadge, { backgroundColor: '#333' }]}>
                                    <Text style={[styles.adminBadgeText, { color: '#FFF' }]}>
                                        Student/Teacher View
                                    </Text>
                                </View>
                            )}
                        </View>
                        <View style={{ flexDirection: 'row', gap: 10 }}>
                            <TouchableOpacity style={styles.logoutButton} onPress={loadData}>
                                <Text style={styles.logoutIcon}>🔄</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.logoutButton} onPress={() => navigation.navigate('TeacherNotifications')}>
                                <Text style={styles.logoutIcon}>🔔</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
                                <Text style={styles.logoutIcon}>⎋</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>

                <Animated.View style={{ opacity: 1 }}>
                    {/* Quick Actions Grid */}
                    <View style={styles.actionsSection}>
                        <Text style={styles.sectionTitle}>Quick Actions</Text>
                        <View style={styles.actionsGrid}>
                            <TouchableOpacity
                                style={[styles.actionCard, { backgroundColor: 'rgba(139, 92, 246, 0.1)' }]}
                                onPress={() => navigation.navigate('TeacherTimetable')}
                                activeOpacity={0.7}
                            >
                                <View style={[styles.actionIconBox, { backgroundColor: '#8B5CF6' }]}>
                                    <Text style={styles.actionIcon}>📅</Text>
                                </View>
                                <Text style={styles.actionText}>My Schedule</Text>
                                <Text style={styles.actionSubtext}>View timetable</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[styles.actionCard, { backgroundColor: colors.teacherLight }]}
                                onPress={() => navigation.navigate('MarkAttendance')}
                                activeOpacity={0.7}
                            >
                                <View style={[styles.actionIconBox, { backgroundColor: colors.teacher }]}>
                                    <Text style={styles.actionIcon}>📸</Text>
                                </View>
                                <Text style={styles.actionText}>Mark Attendance</Text>
                                <Text style={styles.actionSubtext}>Camera scan</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[styles.actionCard, { backgroundColor: colors.studentLight }]}
                                onPress={() => navigation.navigate('ManualAttendance')}
                                activeOpacity={0.7}
                            >
                                <View style={[styles.actionIconBox, { backgroundColor: colors.student }]}>
                                    <Text style={styles.actionIcon}>✍️</Text>
                                </View>
                                <Text style={styles.actionText}>Manual Entry</Text>
                                <Text style={styles.actionSubtext}>List view</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[styles.actionCard, { backgroundColor: colors.adminLight }]}
                                onPress={() => navigation.navigate('EnterMarks')}
                                activeOpacity={0.7}
                            >
                                <View style={[styles.actionIconBox, { backgroundColor: colors.admin }]}>
                                    <Text style={styles.actionIcon}>📊</Text>
                                </View>
                                <Text style={styles.actionText}>Enter Marks</Text>
                                <Text style={styles.actionSubtext}>Grade students</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[styles.actionCard, { backgroundColor: 'rgba(236, 72, 153, 0.1)' }]}
                                onPress={() => navigation.navigate('Assignments')}
                                activeOpacity={0.7}
                            >
                                <View style={[styles.actionIconBox, { backgroundColor: '#EC4899' }]}>
                                    <Text style={styles.actionIcon}>📚</Text>
                                </View>
                                <Text style={styles.actionText}>Assignments</Text>
                                <Text style={styles.actionSubtext}>Manage work</Text>
                            </TouchableOpacity>



                            {/* Batch Admin cards moved to dedicated section */}
                        </View>
                    </View>

                    {/* Batch Management Section */}
                    {teacher?.isBatchAdmin && (
                        <View style={styles.actionsSection}>
                            <View style={styles.sectionHeader}>
                                <Text style={styles.sectionTitle}>Batch Management</Text>
                                <View style={[styles.countBadge, { backgroundColor: '#FEF3C7', borderColor: '#F59E0B' }]}>
                                    <Text style={[styles.countText, { color: '#D97706' }]}>Admin</Text>
                                </View>
                            </View>
                            <View style={styles.actionsGrid}>
                                <TouchableOpacity
                                    style={[styles.actionCard, { backgroundColor: 'rgba(245, 158, 11, 0.1)' }]}
                                    onPress={() => navigation.navigate('BatchAdmin', { initialTab: 'leaves' })}
                                    activeOpacity={0.7}
                                >
                                    <View style={[styles.actionIconBox, { backgroundColor: '#F59E0B' }]}>
                                        <Text style={styles.actionIcon}>🔔</Text>
                                    </View>
                                    <Text style={styles.actionText}>Requests</Text>
                                    <Text style={styles.actionSubtext}>Approve leaves</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={[styles.actionCard, { backgroundColor: 'rgba(16, 185, 129, 0.1)' }]}
                                    onPress={() => navigation.navigate('BatchAdmin', { initialTab: 'register' })}
                                    activeOpacity={0.7}
                                >
                                    <View style={[styles.actionIconBox, { backgroundColor: '#10B981' }]}>
                                        <Text style={styles.actionIcon}>➕</Text>
                                    </View>
                                    <Text style={styles.actionText}>Register</Text>
                                    <Text style={styles.actionSubtext}>New student</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={[styles.actionCard, { backgroundColor: 'rgba(59, 130, 246, 0.1)' }]}
                                    onPress={() => navigation.navigate('BatchAdmin', { initialTab: 'students' })}
                                    activeOpacity={0.7}
                                >
                                    <View style={[styles.actionIconBox, { backgroundColor: '#3B82F6' }]}>
                                        <Text style={styles.actionIcon}>👥</Text>
                                    </View>
                                    <Text style={styles.actionText}>My Batch</Text>
                                    <Text style={styles.actionSubtext}>View students</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    )}


                    {/* Today's Classes */}
                    <View style={styles.classesSection}>
                        <View style={styles.sectionHeader}>
                            <Text style={styles.sectionTitle}>Today's Classes</Text>
                            <View style={styles.countBadge}>
                                <Text style={styles.countText}>{todayClasses.length}</Text>
                            </View>
                        </View>

                        {todayClasses?.length === 0 ? (
                            <GlassCard variant="medium" style={styles.emptyCard}>
                                <Text style={styles.emptyIcon}>🎉</Text>
                                <Text style={styles.emptyText}>No classes scheduled today</Text>
                                <Text style={styles.emptySubtext}>Enjoy your free time!</Text>
                            </GlassCard>
                        ) : (
                            todayClasses?.map((classItem, index) => (
                                <TouchableOpacity
                                    key={index}
                                    style={styles.classCard}
                                    onPress={() => navigation.navigate('MarkAttendance', { classId: classItem.id })}
                                    activeOpacity={0.8}
                                >
                                    <View style={styles.classCardContent}>
                                        <View style={styles.timelineContainer}>
                                            <View style={styles.timelineDot} />
                                            {index < todayClasses.length - 1 && <View style={styles.timelineLine} />}
                                        </View>

                                        <View style={styles.classInfo}>
                                            <View style={styles.classHeader}>
                                                <Text style={styles.className}>{classItem.subject}</Text>
                                                <View style={styles.timeBadge}>
                                                    <Text style={styles.timeText}>
                                                        {classItem.start_time} - {classItem.end_time}
                                                    </Text>
                                                </View>
                                            </View>

                                            <View style={styles.classMeta}>
                                                <View style={styles.metaItem}>
                                                    <Text style={styles.metaIcon}>📚</Text>
                                                    <Text style={styles.metaText}>
                                                        {classItem.study_year} Section {classItem.section}
                                                    </Text>
                                                </View>
                                                <View style={styles.metaItem}>
                                                    <Text style={styles.metaIcon}>🚪</Text>
                                                    <Text style={styles.metaText}>Room {classItem.room || 'TBA'}</Text>
                                                </View>
                                            </View>

                                            <TouchableOpacity style={styles.takeAttendanceButton}>
                                                <Text style={styles.takeAttendanceText}>Take Attendance →</Text>
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                </TouchableOpacity>
                            ))
                        )}
                    </View>

                    <View style={styles.footer} />
                </Animated.View>
            </ScrollView >
        </SafeAreaView >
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
    adminBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.adminLight,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.xs,
        borderRadius: borderRadius.full,
        alignSelf: 'flex-start',
        borderWidth: 1,
        borderColor: colors.admin,
        gap: spacing.xs,
    },
    adminBadgeIcon: {
        fontSize: 14,
    },
    adminBadgeText: {
        ...typography.captionBold,
        color: colors.admin,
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
    actionsSection: {
        paddingHorizontal: spacing.lg,
        marginTop: spacing.xl,
        marginBottom: spacing.xl,
    },
    sectionTitle: {
        ...typography.h3,
        marginBottom: spacing.md,
    },
    actionsGrid: {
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
    wideCard: {
        width: '100%',
        aspectRatio: 3,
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
    classesSection: {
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
        color: colors.teacher,
    },
    emptyCard: {
        alignItems: 'center',
        padding: spacing.xxl,
    },
    emptyIcon: {
        fontSize: 48,
        marginBottom: spacing.md,
    },
    emptyText: {
        ...typography.h4,
        marginBottom: spacing.xs,
    },
    emptySubtext: {
        ...typography.bodySmall,
        color: colors.textSecondary,
    },
    classCard: {
        backgroundColor: colors.card,
        borderRadius: borderRadius.xl,
        marginBottom: spacing.md,
        borderWidth: 1,
        borderColor: colors.glassBorder,
        overflow: 'hidden',
        ...shadows.md,
    },
    classCardContent: {
        flexDirection: 'row',
        padding: spacing.lg,
    },
    timelineContainer: {
        alignItems: 'center',
        marginRight: spacing.md,
    },
    timelineDot: {
        width: 12,
        height: 12,
        borderRadius: 6,
        backgroundColor: colors.teacher,
        borderWidth: 2,
        borderColor: colors.teacherLight,
    },
    timelineLine: {
        width: 2,
        flex: 1,
        backgroundColor: colors.surface,
        marginTop: spacing.xs,
    },
    classInfo: {
        flex: 1,
    },
    classHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: spacing.sm,
    },
    className: {
        ...typography.h4,
        flex: 1,
        marginRight: spacing.sm,
    },
    timeBadge: {
        backgroundColor: colors.surface,
        paddingHorizontal: spacing.sm,
        paddingVertical: spacing.xs,
        borderRadius: borderRadius.sm,
    },
    timeText: {
        ...typography.caption,
        color: colors.teacher,
        fontWeight: '600',
    },
    classMeta: {
        flexDirection: 'row',
        gap: spacing.md,
        marginBottom: spacing.md,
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
    takeAttendanceButton: {
        backgroundColor: colors.teacherLight,
        paddingVertical: spacing.sm,
        paddingHorizontal: spacing.md,
        borderRadius: borderRadius.sm,
        alignSelf: 'flex-start',
        borderWidth: 1,
        borderColor: colors.teacher,
    },
    takeAttendanceText: {
        ...typography.captionBold,
        color: colors.teacher,
    },
    footer: {
        height: 100,
    },
});

export default TeacherDashboardScreen;
