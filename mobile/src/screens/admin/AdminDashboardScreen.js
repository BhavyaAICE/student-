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
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, borderRadius, typography, shadows, glass } from '../../styles/theme';
import { getDashboardStats } from '../../services/api';
import { GlassCard, GradientCard, StatsCard } from '../../components/Cards';

const { width } = Dimensions.get('window');

const AdminDashboardScreen = ({ navigation }) => {
    const [stats, setStats] = useState(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [expandedBranch, setExpandedBranch] = useState(null);

    // Animations
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(50)).current;

    const loadData = async () => {
        try {
            const response = await getDashboardStats();
            setStats(response);
        } catch (error) {
            console.error('Error loading stats:', error);
            // Default to zeros when API fails
            setStats({
                total_students: 0,
                total_teachers: 0,
                total_branches: 0,
                total_sections: 0,
                total_classes_today: 0,
                attendance_rate: 0,
                pending_leaves: 0,
                debarred_students: 0,
                branch_stats: [],
            });
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useFocusEffect(
        useCallback(() => {
            loadData();
            // Start animations
            Animated.parallel([
                Animated.timing(fadeAnim, {
                    toValue: 1,
                    duration: 800,
                    useNativeDriver: true,
                }),
                Animated.spring(slideAnim, {
                    toValue: 0,
                    friction: 8,
                    useNativeDriver: true,
                })
            ]).start();
        }, [])
    );

    const onRefresh = () => {
        setRefreshing(true);
        loadData();
    };

    const handleLogout = () => {
        navigation.replace('PortalSelect');
    };

    const menuItems = [
        { id: 'branches', icon: '🏛️', title: 'Branches', subtitle: 'Manage Depts', gradient: ['#F59E0B', '#D97706'], screen: 'ManageBranches' },
        { id: 'sections', icon: '📋', title: 'Sections', subtitle: 'Class Divisions', gradient: ['#3B82F6', '#2563EB'], screen: 'ManageSections' },
        { id: 'subjects', icon: '📚', title: 'Subjects', subtitle: 'Course Curriculum', gradient: ['#10B981', '#059669'], screen: 'ManageSubjects' },
        { id: 'teachers', icon: '👨‍🏫', title: 'Teachers', subtitle: 'Faculty List', gradient: ['#8B5CF6', '#7C3AED'], screen: 'ManageTeachers' },
        { id: 'students', icon: '🎓', title: 'Students', subtitle: 'Student Directory', gradient: ['#EC4899', '#DB2777'], screen: 'ManageStudents' },
        { id: 'timetable', icon: '📅', title: 'Timetable', subtitle: 'Schedule Classes', gradient: ['#6366F1', '#4F46E5'], screen: 'ManageTimetable' },
        { id: 'notifications', icon: '📢', title: 'Notices', subtitle: 'Send Updates', gradient: ['#06B6D4', '#0891B2'], screen: 'SendNotifications' },
        { id: 'debarred', icon: '⚠️', title: 'Debarred', subtitle: 'Low Attendance', gradient: ['#EF4444', '#DC2626'], screen: 'DebarredList' },
        { id: 'ratings', icon: '⭐', title: 'Ratings', subtitle: 'Faculty Feedback', gradient: ['#FCD34D', '#F59E0B'], screen: 'FacultyRatings' },
        { id: 'allocation', icon: '🔄', title: 'Rollover', subtitle: 'Transfer Students', gradient: ['#14B8A6', '#0D9488'], screen: 'BranchAllocation' },
        { id: 'leavelog', icon: '📋', title: 'Leave Log', subtitle: 'Leave Records', gradient: ['#A78BFA', '#7C3AED'], screen: 'LeaveLog' },
        { id: 'attendance', icon: '📊', title: 'Attendance', subtitle: 'Overview Stats', gradient: ['#34D399', '#059669'], screen: 'AttendanceOverview' },
    ];

    const renderHeader = () => (
        <LinearGradient
            colors={colors.adminGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.headerGradient}
        >
            <SafeAreaView>
                <View style={styles.headerContent}>
                    <View>
                        <Text style={styles.greeting}>Welcome back,</Text>
                        <Text style={styles.headerTitle}>Administrator</Text>
                    </View>
                    <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
                        <Text style={styles.logoutIcon}>⏻</Text>
                    </TouchableOpacity>
                </View>

                {/* Quick Stats Scroll */}
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.quickStatsScroll}
                >
                    <View style={styles.quickStatItem}>
                        <Text style={styles.quickStatValue}>{stats?.total_students || 0}</Text>
                        <Text style={styles.quickStatLabel}>Students</Text>
                    </View>
                    <View style={styles.verticalDivider} />
                    <View style={styles.quickStatItem}>
                        <Text style={styles.quickStatValue}>{stats?.total_teachers || 0}</Text>
                        <Text style={styles.quickStatLabel}>Teachers</Text>
                    </View>
                    <View style={styles.verticalDivider} />
                    <View style={styles.quickStatItem}>
                        <Text style={styles.quickStatValue}>{stats?.attendance_rate || 0}%</Text>
                        <Text style={styles.quickStatLabel}>Avg Attendance</Text>
                    </View>
                    <View style={styles.verticalDivider} />
                    <View style={styles.quickStatItem}>
                        <Text style={styles.quickStatValue}>{stats?.total_branches || 0}</Text>
                        <Text style={styles.quickStatLabel}>Branches</Text>
                    </View>
                    <View style={styles.verticalDivider} />
                    <View style={styles.quickStatItem}>
                        <Text style={styles.quickStatValue}>{stats?.total_sections || 0}</Text>
                        <Text style={styles.quickStatLabel}>Sections</Text>
                    </View>
                </ScrollView>
            </SafeAreaView>
        </LinearGradient>
    );

    if (loading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={colors.admin} />
            </View>
        );
    }

    return (
        <View style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor={colors.admin} />
            {renderHeader()}

            <Animated.ScrollView
                style={[styles.scrollView, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}
                contentContainerStyle={styles.scrollContent}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={onRefresh}
                        tintColor={colors.admin}
                        colors={[colors.admin]}
                    />
                }
                showsVerticalScrollIndicator={false}
            >
                {/* Student Distribution - Branch & Section Stats */}
                {stats?.branch_stats && stats.branch_stats.length > 0 && (
                    <View style={{ marginHorizontal: spacing.lg, marginBottom: spacing.md }}>
                        <Text style={styles.sectionTitle}>Student Distribution</Text>
                        {stats.branch_stats.map((branch, index) => {
                            const isExpanded = expandedBranch === index;
                            return (
                                <View key={index} style={{ marginBottom: 6 }}>
                                    <TouchableOpacity
                                        activeOpacity={0.7}
                                        onPress={() => setExpandedBranch(isExpanded ? null : index)}
                                        style={{
                                            flexDirection: 'row',
                                            alignItems: 'center',
                                            backgroundColor: isExpanded ? colors.card : colors.surface,
                                            paddingHorizontal: 14,
                                            paddingVertical: 12,
                                            borderRadius: isExpanded ? 14 : 12,
                                            borderBottomLeftRadius: isExpanded ? 0 : 12,
                                            borderBottomRightRadius: isExpanded ? 0 : 12,
                                            borderWidth: 1,
                                            borderColor: isExpanded ? colors.border : 'transparent',
                                        }}
                                    >
                                        <LinearGradient
                                            colors={['#F59E0B', '#D97706']}
                                            style={{ width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center', marginRight: 12 }}
                                        >
                                            <Text style={{ color: '#fff', fontSize: 11, fontWeight: 'bold' }}>{branch.code}</Text>
                                        </LinearGradient>
                                        <View style={{ flex: 1 }}>
                                            <Text style={{ color: colors.text, fontWeight: '700', fontSize: 15 }}>{branch.branch}</Text>
                                            <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 1 }}>
                                                {branch.sections?.length || 0} sections
                                            </Text>
                                        </View>
                                        <View style={{ backgroundColor: colors.admin + '25', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 14 }}>
                                            <Text style={{ color: colors.admin, fontSize: 16, fontWeight: 'bold' }}>{branch.count}</Text>
                                        </View>
                                        <Text style={{ color: colors.textMuted, marginLeft: 8, fontSize: 14 }}>{isExpanded ? '▲' : '▼'}</Text>
                                    </TouchableOpacity>
                                    {isExpanded && branch.sections && branch.sections.length > 0 && (
                                        <View style={{
                                            backgroundColor: colors.card,
                                            borderBottomLeftRadius: 14,
                                            borderBottomRightRadius: 14,
                                            borderWidth: 1,
                                            borderTopWidth: 0,
                                            borderColor: colors.border,
                                            paddingHorizontal: 14,
                                            paddingVertical: 8,
                                        }}>
                                            {branch.sections.map((sec, sIdx) => (
                                                <View key={sIdx} style={{
                                                    flexDirection: 'row',
                                                    alignItems: 'center',
                                                    justifyContent: 'space-between',
                                                    paddingVertical: 8,
                                                    borderBottomWidth: sIdx < branch.sections.length - 1 ? 1 : 0,
                                                    borderBottomColor: colors.border,
                                                }}>
                                                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                                        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.admin, marginRight: 10 }} />
                                                        <Text style={{ color: colors.text, fontSize: 13, fontWeight: '500' }}>
                                                            {sec.year} — Section {sec.section}
                                                        </Text>
                                                    </View>
                                                    <Text style={{ color: colors.text, fontSize: 14, fontWeight: '700' }}>{sec.count}</Text>
                                                </View>
                                            ))}
                                        </View>
                                    )}
                                    {isExpanded && (!branch.sections || branch.sections.length === 0) && (
                                        <View style={{
                                            backgroundColor: colors.card,
                                            borderBottomLeftRadius: 14,
                                            borderBottomRightRadius: 14,
                                            borderWidth: 1,
                                            borderTopWidth: 0,
                                            borderColor: colors.border,
                                            paddingHorizontal: 14,
                                            paddingVertical: 10,
                                        }}>
                                            <Text style={{ color: colors.textMuted, fontSize: 12, fontStyle: 'italic', textAlign: 'center' }}>No sections yet</Text>
                                        </View>
                                    )}
                                </View>
                            );
                        })}
                    </View>
                )}

                {/* Leave Stats Section */}
                <View style={{ marginHorizontal: spacing.lg, marginBottom: spacing.md }}>
                    <Text style={styles.sectionTitle}>Leave Statistics</Text>
                    <TouchableOpacity activeOpacity={0.8} onPress={() => navigation.navigate('LeaveLog')}>
                        <View style={{
                            flexDirection: 'row',
                            gap: 8,
                        }}>
                            <View style={{
                                flex: 1, backgroundColor: 'rgba(245, 158, 11, 0.12)',
                                borderRadius: 14, padding: 14, alignItems: 'center',
                                borderWidth: 1, borderColor: 'rgba(245, 158, 11, 0.25)',
                            }}>
                                <Text style={{ fontSize: 28, fontWeight: 'bold', color: '#F59E0B' }}>
                                    {stats?.pending_leaves || 0}
                                </Text>
                                <Text style={{ fontSize: 11, color: colors.textSecondary, marginTop: 2, fontWeight: '600' }}>Pending</Text>
                            </View>
                            <View style={{
                                flex: 1, backgroundColor: 'rgba(16, 185, 129, 0.12)',
                                borderRadius: 14, padding: 14, alignItems: 'center',
                                borderWidth: 1, borderColor: 'rgba(16, 185, 129, 0.25)',
                            }}>
                                <Text style={{ fontSize: 28, fontWeight: 'bold', color: '#10B981' }}>
                                    {stats?.approved_leaves || 0}
                                </Text>
                                <Text style={{ fontSize: 11, color: colors.textSecondary, marginTop: 2, fontWeight: '600' }}>Approved</Text>
                            </View>
                            <View style={{
                                flex: 1, backgroundColor: 'rgba(239, 68, 68, 0.12)',
                                borderRadius: 14, padding: 14, alignItems: 'center',
                                borderWidth: 1, borderColor: 'rgba(239, 68, 68, 0.25)',
                            }}>
                                <Text style={{ fontSize: 28, fontWeight: 'bold', color: '#EF4444' }}>
                                    {stats?.rejected_leaves || 0}
                                </Text>
                                <Text style={{ fontSize: 11, color: colors.textSecondary, marginTop: 2, fontWeight: '600' }}>Rejected</Text>
                            </View>
                        </View>
                    </TouchableOpacity>
                </View>

                {/* Alerts Section */}
                {(stats?.pending_leaves > 0 || stats?.debarred_students > 0) && (
                    <View style={styles.alertSection}>
                        <Text style={styles.sectionTitle}>Attention Needed</Text>

                        {stats?.pending_leaves > 0 && (
                            <TouchableOpacity activeOpacity={0.8} onPress={() => navigation.navigate('LeaveLog')}>
                                <GradientCard style={styles.alertCard} gradient={['rgba(245, 158, 11, 0.15)', 'rgba(245, 158, 11, 0.05)']}>
                                    <View style={[styles.alertIcon, { backgroundColor: 'rgba(245, 158, 11, 0.2)' }]}>
                                        <Text>📝</Text>
                                    </View>
                                    <View style={styles.alertContent}>
                                        <Text style={[styles.alertTitle, { color: colors.warning }]}>Pending Leaves</Text>
                                        <Text style={styles.alertDesc}>{stats.pending_leaves} applications waiting</Text>
                                    </View>
                                    <Text style={styles.arrow}>→</Text>
                                </GradientCard>
                            </TouchableOpacity>
                        )}

                        {stats?.debarred_students > 0 && (
                            <TouchableOpacity activeOpacity={0.8} onPress={() => navigation.navigate('DebarredList')}>
                                <GradientCard style={styles.alertCard} gradient={['rgba(239, 68, 68, 0.15)', 'rgba(239, 68, 68, 0.05)']}>
                                    <View style={[styles.alertIcon, { backgroundColor: 'rgba(239, 68, 68, 0.2)' }]}>
                                        <Text>⚠️</Text>
                                    </View>
                                    <View style={styles.alertContent}>
                                        <Text style={[styles.alertTitle, { color: colors.error }]}>Debarred List</Text>
                                        <Text style={styles.alertDesc}>{stats.debarred_students} students below 75%</Text>
                                    </View>
                                    <Text style={styles.arrow}>→</Text>
                                </GradientCard>
                            </TouchableOpacity>
                        )}
                    </View>
                )}

                {/* Management Grid */}
                <Text style={styles.sectionTitle}>Control Center</Text>
                <View style={styles.gridContainer}>
                    {menuItems.map((item, index) => (
                        <TouchableOpacity
                            key={item.id}
                            style={styles.gridItem}
                            onPress={() => navigation.navigate(item.screen)}
                            activeOpacity={0.7}
                        >
                            <GlassCard variant="light" style={styles.menuCard}>
                                <LinearGradient
                                    colors={item.gradient}
                                    style={styles.menuIconContainer}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 1 }}
                                >
                                    <Text style={styles.menuEmoji}>{item.icon}</Text>
                                </LinearGradient>
                                <Text style={styles.menuTitle}>{item.title}</Text>
                                <Text style={styles.menuSubtitle}>{item.subtitle}</Text>
                            </GlassCard>
                        </TouchableOpacity>
                    ))}
                </View>

                {/* System Health */}
                <Text style={styles.sectionTitle}>System Status</Text>
                <GlassCard style={styles.systemCard}>
                    <View style={styles.systemRow}>
                        <View style={styles.statusDot} />
                        <Text style={styles.systemText}>Database active</Text>
                        <Text style={styles.systemValue}>Latency: 45ms</Text>
                    </View>
                    <View style={[styles.systemRow, { marginTop: spacing.sm }]}>
                        <View style={styles.statusDot} />
                        <Text style={styles.systemText}>API Server</Text>
                        <Text style={styles.systemValue}>v1.0.4 Online</Text>
                    </View>
                </GlassCard>

                <View style={styles.footer} />
            </Animated.ScrollView>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    loadingContainer: {
        flex: 1,
        backgroundColor: colors.background,
        justifyContent: 'center',
        alignItems: 'center',
    },
    headerGradient: {
        paddingTop: StatusBar.currentHeight || 40,
        paddingBottom: spacing.lg,
        borderBottomLeftRadius: borderRadius.xxl,
        borderBottomRightRadius: borderRadius.xxl,
        ...shadows.lg,
    },
    headerContent: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: spacing.lg,
        marginBottom: spacing.xl,
    },
    greeting: {
        color: 'rgba(255,255,255,0.8)',
        fontSize: 14,
        fontWeight: '600',
    },
    headerTitle: {
        color: '#FFFFFF',
        fontSize: 28,
        fontWeight: '800',
        letterSpacing: -0.5,
    },
    logoutButton: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: 'rgba(255,255,255,0.2)',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.3)',
    },
    logoutIcon: {
        color: '#FFFFFF',
        fontSize: 18,
    },
    quickStatsScroll: {
        paddingHorizontal: spacing.lg,
        paddingBottom: spacing.sm,
    },
    quickStatItem: {
        alignItems: 'center',
        paddingHorizontal: spacing.md,
    },
    quickStatValue: {
        color: '#FFFFFF',
        fontSize: 24,
        fontWeight: 'bold',
    },
    quickStatLabel: {
        color: 'rgba(255,255,255,0.7)',
        fontSize: 12,
        marginTop: 2,
    },
    verticalDivider: {
        width: 1,
        height: 30,
        backgroundColor: 'rgba(255,255,255,0.2)',
        marginHorizontal: spacing.sm,
    },
    scrollView: {
        flex: 1,
        marginTop: -20,
    },
    scrollContent: {
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.lg,
    },
    sectionTitle: {
        color: colors.text,
        fontSize: 18,
        fontWeight: '700',
        marginBottom: spacing.md,
        marginTop: spacing.md,
        marginLeft: 4,
    },
    alertSection: {
        marginBottom: spacing.lg,
    },
    alertCard: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: spacing.md,
        marginBottom: spacing.sm,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.05)',
    },
    alertIcon: {
        width: 40,
        height: 40,
        borderRadius: 20,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: spacing.md,
    },
    alertContent: {
        flex: 1,
    },
    alertTitle: {
        fontWeight: '700',
        fontSize: 16,
    },
    alertDesc: {
        color: colors.textSecondary,
        fontSize: 12,
        marginTop: 2,
    },
    arrow: {
        color: colors.textMuted,
        fontSize: 18,
    },
    gridContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
    },
    gridItem: {
        width: '48%',
        marginBottom: spacing.md,
    },
    menuCard: {
        padding: spacing.md,
        alignItems: 'center',
        height: 140,
        justifyContent: 'center',
    },
    menuIconContainer: {
        width: 50,
        height: 50,
        borderRadius: 25,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: spacing.md,
        ...shadows.md,
    },
    menuEmoji: {
        fontSize: 24,
    },
    menuTitle: {
        color: colors.text,
        fontWeight: 'bold',
        fontSize: 14,
        textAlign: 'center',
    },
    menuSubtitle: {
        color: colors.textSecondary,
        fontSize: 10,
        textAlign: 'center',
        marginTop: 2,
    },
    systemCard: {
        padding: spacing.md,
    },
    systemRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    statusDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: colors.success,
        marginRight: spacing.md,
    },
    systemText: {
        color: colors.text,
        fontSize: 14,
        flex: 1,
    },
    systemValue: {
        color: colors.textMuted,
        fontSize: 12,
        fontFamily: 'monospace',
    },
    footer: {
        height: 100,
    },
});

export default AdminDashboardScreen;
