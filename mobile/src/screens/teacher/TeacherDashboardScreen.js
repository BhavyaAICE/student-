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
    Dimensions,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons, FontAwesome5 } from '@expo/vector-icons';

// Retaining your original imports safely
import { colors, spacing, borderRadius, typography, shadows, glass } from '../../styles/theme';
import { GlassCard } from '../../components/Cards';
import { 
    getTeacherSession, 
    clearTeacherSession, 
    getTodayClasses, 
    getTeacherProfile, 
    saveTeacherSession, 
    updateTeacherPushToken 
} from '../../services/api';
import { usePushNotifications } from '../../hooks/usePushNotifications';

const { width } = Dimensions.get('window');

// ─── Premium Dark Theme Palette (Matched to Student UI) ───
const C = {
    navyDeep: '#060e1a',
    navyPrimary: '#0b1628',
    navyCard: '#121b2b',       
    navyLighter: '#101f36',
    navyBorder: '#1e2b40',
    steelBlue: '#3d6a9e',
    steelLight: '#5a8ec4',
    white: '#ffffff',
    whiteMuted: '#c8d6e5',
    whiteSubtle: '#8a9bb5',
    green: '#34d399',          
    amber: '#fbbf24',          
    red: '#f87171',            
    purple: '#8b5cf6',
    pink: '#ec4899',
    blue: '#3b82f6',
};

// ─── Shared Section Label ───
const SectionLabel = ({ text, color = C.whiteSubtle }) => (
    <View style={styles.sectionLabel}>
        <View style={styles.sectionLabelLine} />
        <Text style={[styles.sectionLabelText, { color }]}>{text.toUpperCase()}</Text>
        <View style={styles.sectionLabelLine} />
    </View>
);

const TeacherDashboardScreen = ({ navigation }) => {
    const [teacher, setTeacher] = useState(null);
    const [todayClasses, setTodayClasses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    
    // UI Animations
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(30)).current;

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

        } catch (error) {
            console.error('Error loading dashboard:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
            // Ensure content is visible even if data load fails
            Animated.parallel([
                Animated.timing(fadeAnim, {
                    toValue: 1,
                    duration: 600,
                    useNativeDriver: true,
                }),
                Animated.spring(slideAnim, {
                    toValue: 0,
                    friction: 8,
                    useNativeDriver: true,
                }),
            ]).start();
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

    // Arrays for Grid Menus
    const facultyActions = [
        { id: 'TeacherTimetable', iconName: 'calendar-alt', title: 'Schedule', subtitle: 'View timetable', color: C.purple },
        { id: 'MarkAttendance', iconName: 'camera', title: 'Scan Mark', subtitle: 'Camera scan', color: C.green },
        { id: 'ManualAttendance', iconName: 'edit', title: 'Manual Entry', subtitle: 'List view', color: C.blue },
        { id: 'EnterMarks', iconName: 'chart-bar', title: 'Enter Marks', subtitle: 'Grade students', color: C.amber },
        { id: 'Assignments', iconName: 'book', title: 'Assignments', subtitle: 'Manage work', color: C.pink },
    ];

    const batchActions = [
        { id: 'leaves', param: 'leaves', iconName: 'bell', title: 'Requests', subtitle: 'Approve leaves', color: C.amber },
        { id: 'register', param: 'register', iconName: 'user-plus', title: 'Register', subtitle: 'New student', color: C.green },
        { id: 'students', param: 'students', iconName: 'users', title: 'My Batch', subtitle: 'View students', color: C.blue },
    ];

    if (loading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={C.steelLight} />
                <Text style={styles.loadingText}>Loading dashboard...</Text>
            </View>
        );
    }

    return (
        <View style={styles.root}>
            <StatusBar barStyle="light-content" backgroundColor={C.navyDeep} />

            <SafeAreaView style={styles.container}>
                {/* Top accent */}
                <View style={styles.topAccent} />

                {/* Sleek Profile Header */}
                <View style={styles.header}>
                    <View style={styles.headerProfile}>
                        <View style={styles.avatar}>
                            <Text style={styles.avatarText}>{teacher?.name?.charAt(0) || 'T'}</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.greeting}>Good Day,</Text>
                            <Text style={styles.headerTitle} numberOfLines={1}>{teacher?.name}</Text>
                            {teacher?.isBatchAdmin ? (
                                <View style={styles.badgeRow}>
                                    <View style={styles.adminDot} />
                                    <Text style={styles.badgeText}>Batch Admin • {teacher?.batchYear} {teacher?.batchSection}</Text>
                                </View>
                            ) : (
                                <View style={styles.badgeRow}>
                                    <Text style={[styles.badgeText, { color: C.whiteSubtle }]}>Faculty Dashboard</Text>
                                </View>
                            )}
                        </View>
                    </View>
                    
                    <View style={styles.headerActions}>
                        <TouchableOpacity style={styles.iconButton} onPress={loadData}>
                            <Ionicons name="refresh" size={18} color={C.whiteMuted} />
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.iconButton} onPress={() => navigation.navigate('TeacherNotifications')}>
                            <Ionicons name="notifications-outline" size={18} color={C.whiteMuted} />
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.iconButton} onPress={handleLogout}>
                            <Ionicons name="log-out-outline" size={18} color={C.whiteMuted} />
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Quick Stats Bar */}
                <View style={styles.statsBar}>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.statsBarContent}>
                        <View style={styles.statItem}>
                            <Text style={[styles.statValue, { color: C.steelLight }]}>{todayClasses.length}</Text>
                            <Text style={styles.statLabel}>Classes Today</Text>
                        </View>
                        <View style={styles.statDivider} />
                        <View style={styles.statItem}>
                            <Text style={[styles.statValue, { color: teacher?.isBatchAdmin ? C.amber : C.white }]}>
                                {teacher?.isBatchAdmin ? 'Admin' : 'Faculty'}
                            </Text>
                            <Text style={styles.statLabel}>Role Privileges</Text>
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
                            tintColor={C.steelLight} 
                            colors={[C.steelLight]}
                        />
                    }
                    showsVerticalScrollIndicator={false}
                >
                    {/* Faculty Tools Grid */}
                    <View style={styles.section}>
                        <SectionLabel text="Faculty Tools" />
                        <View style={styles.gridContainer}>
                            {facultyActions.map((item, index) => (
                                <TouchableOpacity 
                                    key={index} 
                                    style={styles.gridItem} 
                                    activeOpacity={0.7} 
                                    onPress={() => navigation.navigate(item.id)}
                                >
                                    <View style={[styles.menuCard, { borderColor: `${item.color}30` }]}>
                                        <View style={[styles.menuIconBox, { backgroundColor: `${item.color}15` }]}>
                                            <FontAwesome5 name={item.iconName} size={16} color={item.color} />
                                        </View>
                                        <Text style={styles.menuTitle}>{item.title}</Text>
                                        <Text style={styles.menuSubtitle}>{item.subtitle}</Text>
                                    </View>
                                </TouchableOpacity>
                            ))}
                        </View>
                    </View>

                    {/* Batch Admin Grid (Conditional) */}
                    {teacher?.isBatchAdmin && (
                        <View style={styles.section}>
                            <SectionLabel text={`Batch Admin (${teacher?.batchYear} ${teacher?.batchSection})`} color={C.amber} />
                            <View style={styles.gridContainer}>
                                {batchActions.map((item, index) => (
                                    <TouchableOpacity 
                                        key={index} 
                                        style={styles.gridItem} 
                                        activeOpacity={0.7} 
                                        onPress={() => navigation.navigate('BatchAdmin', { initialTab: item.param })}
                                    >
                                        <View style={[styles.menuCard, { borderColor: `${item.color}40`, backgroundColor: `${item.color}08` }]}>
                                            <View style={[styles.menuIconBox, { backgroundColor: `${item.color}20` }]}>
                                                <FontAwesome5 name={item.iconName} size={16} color={item.color} />
                                            </View>
                                            <Text style={[styles.menuTitle, { color: C.white }]}>{item.title}</Text>
                                            <Text style={styles.menuSubtitle}>{item.subtitle}</Text>
                                        </View>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        </View>
                    )}

                    {/* Timeline Schedule */}
                    <View style={styles.section}>
                        <SectionLabel text="Today's Classes" />
                        <View style={styles.timelineBox}>
                            {todayClasses.length > 0 ? (
                                todayClasses.map((cls, index) => {
                                    const isLast = index === todayClasses.length - 1;
                                    return (
                                        <View key={index} style={styles.timelineRow}>
                                            {/* Time Column */}
                                            <View style={styles.timelineLeft}>
                                                <Text style={styles.timeStart}>{cls.start_time}</Text>
                                                <Text style={styles.timeEnd}>{cls.end_time}</Text>
                                            </View>
                                            
                                            {/* Connecting Line */}
                                            <View style={styles.timelineCenter}>
                                                <View style={styles.timelineDot} />
                                                {!isLast && <View style={styles.timelineLine} />}
                                            </View>

                                            {/* Interactive Card */}
                                            <TouchableOpacity 
                                                style={[styles.timelineCard, isLast && { marginBottom: 0 }]}
                                                onPress={() => navigation.navigate('MarkAttendance', { classId: cls.id })}
                                                activeOpacity={0.7}
                                            >
                                                <View style={styles.timelineCardContent}>
                                                    <View style={{ flex: 1 }}>
                                                        <Text style={styles.timelineSubject} numberOfLines={1}>{cls.subject}</Text>
                                                        <Text style={styles.timelineSubText}>
                                                            Yr {cls.study_year} • Sec {cls.section}
                                                        </Text>
                                                    </View>
                                                    <View style={styles.timelineRoomBox}>
                                                        <Text style={styles.timelineRoom}>{cls.room || 'TBA'}</Text>
                                                    </View>
                                                </View>
                                                
                                                <View style={styles.timelineFooter}>
                                                    <View style={styles.takeAttBtn}>
                                                        <Text style={styles.takeAttBtnText}>MARK ATTENDANCE</Text>
                                                        <Ionicons name="arrow-forward" size={12} color={C.green} style={{ marginLeft: 4 }} />
                                                    </View>
                                                </View>
                                            </TouchableOpacity>
                                        </View>
                                    );
                                })
                            ) : (
                                <View style={styles.emptyCard}>
                                    <FontAwesome5 name="glass-cheers" size={24} color={C.navyBorder} style={{ marginBottom: 12 }} />
                                    <Text style={styles.emptyText}>No classes scheduled today.</Text>
                                    <Text style={styles.emptySubtext}>Enjoy your free time!</Text>
                                </View>
                            )}
                        </View>
                    </View>

                    <View style={styles.footer} />
                </Animated.ScrollView>
            </SafeAreaView>
        </View>
    );
};

// ─── Styles ───
const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: C.navyDeep },
    container: { flex: 1 },
    loadingContainer: { flex: 1, backgroundColor: C.navyDeep, justifyContent: 'center', alignItems: 'center' },
    loadingText: { color: C.whiteSubtle, marginTop: 16, fontSize: 12 },
    topAccent: { height: 2.5, backgroundColor: C.steelBlue, opacity: 0.6 },
    
    // Header Profile
    header: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start',
        paddingHorizontal: 20, paddingTop: 16, paddingBottom: 20, backgroundColor: 'rgba(6, 14, 26, 0.95)',
        borderBottomWidth: 1, borderBottomColor: C.navyBorder,
    },
    headerProfile: { flexDirection: 'row', alignItems: 'center', flex: 1, paddingRight: 10 },
    avatar: {
        width: 48, height: 48, borderRadius: 14,
        backgroundColor: C.navyLighter, borderWidth: 1, borderColor: C.steelBlue,
        justifyContent: 'center', alignItems: 'center', marginRight: 14,
    },
    avatarText: { color: C.steelLight, fontSize: 18, fontWeight: '800' },
    greeting: { color: C.whiteSubtle, fontSize: 11, fontWeight: '500', marginBottom: 2, letterSpacing: 0.5 },
    headerTitle: { color: C.white, fontSize: 20, fontWeight: '700', letterSpacing: -0.2 },
    badgeRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
    adminDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.amber, marginRight: 6, shadowColor: C.amber, shadowOpacity: 0.8, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
    badgeText: { color: C.amber, fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
    headerActions: { flexDirection: 'row', gap: 8, marginTop: 4 },
    iconButton: {
        width: 38, height: 38, borderRadius: 12,
        backgroundColor: C.navyCard, borderWidth: 1, borderColor: C.navyBorder,
        justifyContent: 'center', alignItems: 'center',
    },

    // Stats Bar
    statsBar: { borderBottomWidth: 1, borderBottomColor: C.navyBorder, backgroundColor: C.navyPrimary },
    statsBarContent: { paddingHorizontal: 16, paddingVertical: 14 },
    statItem: { alignItems: 'center', paddingHorizontal: 16 },
    statValue: { fontSize: 20, fontWeight: '800' },
    statLabel: { color: C.whiteSubtle, fontSize: 10, marginTop: 2, letterSpacing: 0.3 },
    statDivider: { width: 1, height: 28, backgroundColor: C.navyBorder },

    // Scroll & Sections
    scrollView: { flex: 1 },
    scrollContent: { paddingTop: 10 },
    section: { paddingHorizontal: 20, marginBottom: 16 },
    sectionLabel: { flexDirection: 'row', alignItems: 'center', marginTop: 16, marginBottom: 16 },
    sectionLabelLine: { flex: 1, height: 1, backgroundColor: C.navyBorder },
    sectionLabelText: { fontSize: 9, fontWeight: '700', letterSpacing: 3, marginHorizontal: 14 },

    // Grid System
    gridContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    gridItem: { width: (width - 40 - 24) / 3 },
    menuCard: {
        backgroundColor: C.navyCard, borderWidth: 1, borderRadius: 16,
        padding: 14, alignItems: 'center', justifyContent: 'center', height: 110,
    },
    menuIconBox: {
        width: 40, height: 40, borderRadius: 12,
        justifyContent: 'center', alignItems: 'center', marginBottom: 10,
    },
    menuTitle: { color: C.whiteMuted, fontSize: 11, fontWeight: '700', textAlign: 'center' },
    menuSubtitle: { color: C.whiteSubtle, fontSize: 9, textAlign: 'center', marginTop: 4 },

    // Timeline Schedule
    timelineBox: { paddingLeft: 0, marginTop: 8 },
    timelineRow: { flexDirection: 'row', marginBottom: 0 },
    timelineLeft: { width: 55, alignItems: 'flex-end', paddingRight: 12, paddingTop: 16 },
    timeStart: { color: C.white, fontSize: 12, fontWeight: '800' },
    timeEnd: { color: C.whiteSubtle, fontSize: 10, marginTop: 2, fontWeight: '600' },
    timelineCenter: { alignItems: 'center', width: 20 },
    timelineDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: C.navyCard, borderWidth: 3, borderColor: C.steelLight, marginTop: 18, zIndex: 2 },
    timelineLine: { width: 2, flex: 1, backgroundColor: C.navyBorder, marginTop: -4, marginBottom: -18 },
    timelineCard: {
        flex: 1, backgroundColor: C.navyCard, borderRadius: 16, borderWidth: 1, borderColor: C.navyBorder,
        marginLeft: 12, marginBottom: 16, overflow: 'hidden',
    },
    timelineCardContent: { flexDirection: 'row', padding: 16, paddingBottom: 12 },
    timelineSubject: { color: C.white, fontSize: 15, fontWeight: '800', marginBottom: 4 },
    timelineSubText: { color: C.whiteSubtle, fontSize: 11, fontWeight: '600' },
    timelineRoomBox: { backgroundColor: C.navyPrimary, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, borderWidth: 1, borderColor: C.navyBorder, alignSelf: 'flex-start' },
    timelineRoom: { color: C.steelLight, fontSize: 10, fontWeight: '800' },
    timelineFooter: { backgroundColor: C.navyLighter, paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.navyBorder, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' },
    takeAttBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(52, 211, 153, 0.15)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6, borderWidth: 1, borderColor: 'rgba(52, 211, 153, 0.4)' },
    takeAttBtnText: { color: C.green, fontSize: 10, fontWeight: '900', letterSpacing: 0.5 },

    // Empty State
    emptyCard: { alignItems: 'center', justifyContent: 'center', padding: 30, backgroundColor: C.navyCard, borderRadius: 16, borderWidth: 1, borderColor: C.navyBorder, borderStyle: 'dashed' },
    emptyText: { color: C.whiteSubtle, fontSize: 13, fontWeight: '600', marginBottom: 4 },
    emptySubtext: { color: C.whiteSubtle, fontSize: 11, fontStyle: 'italic' },
    
    footer: { height: 100 },
});

export default TeacherDashboardScreen;