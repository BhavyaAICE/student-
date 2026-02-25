import React, { useState, useCallback, useRef } from 'react';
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
import { spacing } from '../../styles/theme';
import { getDashboardStats } from '../../services/api';

const { width } = Dimensions.get('window');

// ─── Color Palette (matching PortalSelectScreen) ───
const C = {
    navyDeep: '#060e1a',
    navyPrimary: '#0b1628',
    navyCard: '#0d1a2d',
    navyLighter: '#101f36',
    navyBorder: '#162844',
    steelBlue: '#3d6a9e',
    steelLight: '#5a8ec4',
    white: '#ffffff',
    whiteMuted: '#c8d6e5',
    whiteSubtle: '#8a9bb5',
    accentLine: '#1e3a5f',
    green: '#4ade80',
    amber: '#d4a054',
    red: '#c0504d',
};

const AdminDashboardScreen = ({ navigation }) => {
    const [stats, setStats] = useState(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [expandedBranch, setExpandedBranch] = useState(null);

    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(30)).current;

    const loadData = async () => {
        try {
            const response = await getDashboardStats();
            setStats(response);
        } catch (error) {
            console.error('Error loading stats:', error);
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

    const handleLogout = () => {
        navigation.replace('PortalSelect');
    };

    const menuItems = [
        { id: 'branches', iconName: 'university', title: 'Branches', subtitle: 'Manage Depts', screen: 'ManageBranches' },
        { id: 'sections', iconName: 'clipboard-list', title: 'Sections', subtitle: 'Class Divisions', screen: 'ManageSections' },
        { id: 'subjects', iconName: 'book', title: 'Subjects', subtitle: 'Course Curriculum', screen: 'ManageSubjects' },
        { id: 'teachers', iconName: 'chalkboard-teacher', title: 'Teachers', subtitle: 'Faculty List', screen: 'ManageTeachers' },
        { id: 'students', iconName: 'user-graduate', title: 'Students', subtitle: 'Student Directory', screen: 'ManageStudents' },
        { id: 'timetable', iconName: 'calendar-alt', title: 'Timetable', subtitle: 'Schedule Classes', screen: 'ManageTimetable' },
        { id: 'notifications', iconName: 'bullhorn', title: 'Notices', subtitle: 'Send Updates', screen: 'SendNotifications' },
        { id: 'debarred', iconName: 'exclamation-triangle', title: 'Debarred', subtitle: 'Low Attendance', screen: 'DebarredList' },
        { id: 'ratings', iconName: 'star', title: 'Ratings', subtitle: 'Faculty Feedback', screen: 'FacultyRatings' },
        { id: 'allocation', iconName: 'sync-alt', title: 'Rollover', subtitle: 'Transfer Students', screen: 'BranchAllocation' },
        { id: 'leavelog', iconName: 'file-alt', title: 'Leave Log', subtitle: 'Leave Records', screen: 'LeaveLog' },
        { id: 'attendance', iconName: 'chart-bar', title: 'Attendance', subtitle: 'Overview Stats', screen: 'AttendanceOverview' },
    ];

    const quickStats = [
        { label: 'Students', value: stats?.total_students || 0 },
        { label: 'Teachers', value: stats?.total_teachers || 0 },
        { label: 'Avg Attendance', value: `${stats?.attendance_rate || 0}%` },
        { label: 'Branches', value: stats?.total_branches || 0 },
        { label: 'Sections', value: stats?.total_sections || 0 },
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
                            <Text style={styles.headerTitle}>Administrator</Text>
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
                        {quickStats.map((stat, index) => (
                            <React.Fragment key={stat.label}>
                                {index > 0 && <View style={styles.statDivider} />}
                                <View style={styles.statItem}>
                                    <Text style={styles.statValue}>{stat.value}</Text>
                                    <Text style={styles.statLabel}>{stat.label}</Text>
                                </View>
                            </React.Fragment>
                        ))}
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
                    {/* Student Distribution */}
                    {stats?.branch_stats && stats.branch_stats.length > 0 && (
                        <View style={styles.section}>
                            <SectionLabel text="Student Distribution" />
                            {stats.branch_stats.map((branch, index) => {
                                const isExpanded = expandedBranch === index;
                                return (
                                    <View key={index} style={{ marginBottom: 6 }}>
                                        <TouchableOpacity
                                            activeOpacity={0.7}
                                            onPress={() => setExpandedBranch(isExpanded ? null : index)}
                                            style={[
                                                styles.branchRow,
                                                isExpanded && styles.branchRowExpanded,
                                            ]}
                                        >
                                            <View style={styles.branchBadge}>
                                                <Text style={styles.branchCode}>{branch.code}</Text>
                                            </View>
                                            <View style={{ flex: 1 }}>
                                                <Text style={styles.branchName}>{branch.branch}</Text>
                                                <Text style={styles.branchMeta}>
                                                    {branch.sections?.length || 0} sections
                                                </Text>
                                            </View>
                                            <View style={styles.branchCount}>
                                                <Text style={styles.branchCountText}>{branch.count}</Text>
                                            </View>
                                            <Ionicons
                                                name={isExpanded ? 'chevron-up' : 'chevron-down'}
                                                size={14}
                                                color={C.whiteSubtle}
                                                style={{ marginLeft: 8 }}
                                            />
                                        </TouchableOpacity>
                                        {isExpanded && branch.sections && branch.sections.length > 0 && (
                                            <View style={styles.branchExpanded}>
                                                {branch.sections.map((sec, sIdx) => (
                                                    <View
                                                        key={sIdx}
                                                        style={[
                                                            styles.sectionRow,
                                                            sIdx < branch.sections.length - 1 && styles.sectionRowBorder,
                                                        ]}
                                                    >
                                                        <View style={styles.sectionDot} />
                                                        <Text style={styles.sectionText}>
                                                            {sec.year} — Section {sec.section}
                                                        </Text>
                                                        <Text style={styles.sectionCount}>{sec.count}</Text>
                                                    </View>
                                                ))}
                                            </View>
                                        )}
                                        {isExpanded && (!branch.sections || branch.sections.length === 0) && (
                                            <View style={styles.branchExpanded}>
                                                <Text style={styles.emptyText}>No sections yet</Text>
                                            </View>
                                        )}
                                    </View>
                                );
                            })}
                        </View>
                    )}

                    {/* Leave Statistics */}
                    <View style={styles.section}>
                        <SectionLabel text="Leave Statistics" />
                        <TouchableOpacity activeOpacity={0.8} onPress={() => navigation.navigate('LeaveLog')}>
                            <View style={styles.leaveRow}>
                                <LeaveStatCard
                                    value={stats?.pending_leaves || 0}
                                    label="Pending"
                                    color={C.amber}
                                />
                                <LeaveStatCard
                                    value={stats?.approved_leaves || 0}
                                    label="Approved"
                                    color={C.green}
                                />
                                <LeaveStatCard
                                    value={stats?.rejected_leaves || 0}
                                    label="Rejected"
                                    color={C.red}
                                />
                            </View>
                        </TouchableOpacity>
                    </View>

                    {/* Attention Needed */}
                    {(stats?.pending_leaves > 0 || stats?.debarred_students > 0) && (
                        <View style={styles.section}>
                            <SectionLabel text="Attention Needed" />

                            {stats?.pending_leaves > 0 && (
                                <TouchableOpacity
                                    activeOpacity={0.8}
                                    onPress={() => navigation.navigate('LeaveLog')}
                                >
                                    <View style={styles.alertCard}>
                                        <View style={[styles.alertIcon, { backgroundColor: 'rgba(212, 160, 84, 0.12)' }]}>
                                            <FontAwesome5 name="file-signature" size={14} color={C.amber} />
                                        </View>
                                        <View style={{ flex: 1 }}>
                                            <Text style={[styles.alertTitle, { color: C.amber }]}>Pending Leaves</Text>
                                            <Text style={styles.alertDesc}>{stats.pending_leaves} applications waiting</Text>
                                        </View>
                                        <Ionicons name="arrow-forward" size={14} color={C.whiteSubtle} />
                                    </View>
                                </TouchableOpacity>
                            )}

                            {stats?.debarred_students > 0 && (
                                <TouchableOpacity
                                    activeOpacity={0.8}
                                    onPress={() => navigation.navigate('DebarredList')}
                                >
                                    <View style={styles.alertCard}>
                                        <View style={[styles.alertIcon, { backgroundColor: 'rgba(192, 80, 77, 0.12)' }]}>
                                            <FontAwesome5 name="exclamation-triangle" size={14} color={C.red} />
                                        </View>
                                        <View style={{ flex: 1 }}>
                                            <Text style={[styles.alertTitle, { color: C.red }]}>Debarred List</Text>
                                            <Text style={styles.alertDesc}>{stats.debarred_students} students below 75%</Text>
                                        </View>
                                        <Ionicons name="arrow-forward" size={14} color={C.whiteSubtle} />
                                    </View>
                                </TouchableOpacity>
                            )}
                        </View>
                    )}

                    {/* Control Center */}
                    <View style={styles.section}>
                        <SectionLabel text="Control Center" />
                        <View style={styles.gridContainer}>
                            {menuItems.map((item) => (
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

                    {/* System Status */}
                    <View style={styles.section}>
                        <SectionLabel text="System Status" />
                        <View style={styles.systemCard}>
                            <View style={styles.systemRow}>
                                <View style={styles.statusDot} />
                                <Text style={styles.systemText}>Database active</Text>
                                <Text style={styles.systemValue}>Latency: 45ms</Text>
                            </View>
                            <View style={styles.systemDivider} />
                            <View style={styles.systemRow}>
                                <View style={styles.statusDot} />
                                <Text style={styles.systemText}>API Server</Text>
                                <Text style={styles.systemValue}>v1.0.4 Online</Text>
                            </View>
                        </View>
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

const LeaveStatCard = ({ value, label, color }) => (
    <View style={[styles.leaveCard, { borderColor: `${color}20` }]}>
        <Text style={[styles.leaveValue, { color }]}>{value}</Text>
        <Text style={styles.leaveLabel}>{label}</Text>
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

    // Section Label (matching portal screen divider style)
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

    // Branch Distribution
    branchRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: C.navyCard,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: C.navyBorder,
    },
    branchRowExpanded: {
        borderBottomLeftRadius: 0,
        borderBottomRightRadius: 0,
        borderColor: C.accentLine,
    },
    branchBadge: {
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: C.navyLighter,
        borderWidth: 1,
        borderColor: C.navyBorder,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    branchCode: {
        color: C.whiteMuted,
        fontSize: 10,
        fontWeight: '700',
        letterSpacing: 0.5,
    },
    branchName: {
        color: C.white,
        fontWeight: '700',
        fontSize: 14,
    },
    branchMeta: {
        color: C.whiteSubtle,
        fontSize: 11,
        marginTop: 1,
    },
    branchCount: {
        backgroundColor: 'rgba(61, 106, 158, 0.12)',
        paddingHorizontal: 12,
        paddingVertical: 4,
        borderRadius: 12,
    },
    branchCountText: {
        color: C.steelLight,
        fontSize: 15,
        fontWeight: '700',
    },
    branchExpanded: {
        backgroundColor: C.navyCard,
        borderBottomLeftRadius: 12,
        borderBottomRightRadius: 12,
        borderWidth: 1,
        borderTopWidth: 0,
        borderColor: C.accentLine,
        paddingHorizontal: 14,
        paddingVertical: 8,
    },
    sectionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 8,
    },
    sectionRowBorder: {
        borderBottomWidth: 1,
        borderBottomColor: C.navyBorder,
    },
    sectionDot: {
        width: 5,
        height: 5,
        borderRadius: 2.5,
        backgroundColor: C.steelBlue,
        marginRight: 10,
    },
    sectionText: {
        color: C.whiteMuted,
        fontSize: 13,
        fontWeight: '500',
        flex: 1,
    },
    sectionCount: {
        color: C.white,
        fontSize: 14,
        fontWeight: '700',
    },
    emptyText: {
        color: C.whiteSubtle,
        fontSize: 12,
        fontStyle: 'italic',
        textAlign: 'center',
        paddingVertical: 4,
    },

    // Leave Statistics
    leaveRow: {
        flexDirection: 'row',
        gap: 8,
    },
    leaveCard: {
        flex: 1,
        backgroundColor: C.navyCard,
        borderRadius: 12,
        padding: 14,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: C.navyBorder,
    },
    leaveValue: {
        fontSize: 26,
        fontWeight: '700',
    },
    leaveLabel: {
        fontSize: 10,
        color: C.whiteSubtle,
        marginTop: 3,
        fontWeight: '500',
        letterSpacing: 0.3,
    },

    // Alert Cards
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

    // System Status
    systemCard: {
        backgroundColor: C.navyCard,
        borderWidth: 1,
        borderColor: C.navyBorder,
        borderRadius: 12,
        padding: 14,
    },
    systemRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    systemDivider: {
        height: 1,
        backgroundColor: C.navyBorder,
        marginVertical: 10,
    },
    statusDot: {
        width: 7,
        height: 7,
        borderRadius: 3.5,
        backgroundColor: C.green,
        marginRight: 10,
    },
    systemText: {
        color: C.whiteMuted,
        fontSize: 13,
        flex: 1,
    },
    systemValue: {
        color: C.whiteSubtle,
        fontSize: 11,
        fontFamily: 'monospace',
    },
});

export default AdminDashboardScreen;
