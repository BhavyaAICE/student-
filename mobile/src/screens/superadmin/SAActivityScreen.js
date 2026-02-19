import React, { useState, useCallback } from 'react';
import {
    View, Text, StyleSheet, ScrollView, TouchableOpacity,
    RefreshControl, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing } from '../../styles/theme';
import { getSARecentActivity, getSALeaveActions } from '../../services/api';
import { GlassCard } from '../../components/Cards';

const SA = { accent: '#EB3349', gradient: ['#EB3349', '#F45C43'] };
const TABS = ['All', 'Attendance', 'Leaves', 'Tokens', 'Notifications'];

const typeConfig = {
    attendance: { icon: '📋', color: '#667EEA', label: 'Attendance' },
    leave: { icon: '✉️', color: '#F2994A', label: 'Leave' },
    leave_approved: { icon: '✅', color: '#38EF7D', label: 'Approved' },
    leave_rejected: { icon: '❌', color: '#EB3349', label: 'Rejected' },
    token: { icon: '🔑', color: '#764BA2', label: 'Token' },
    notification: { icon: '🔔', color: '#F2C94C', label: 'Notification' },
};

const SAActivityScreen = () => {
    const [activeTab, setActiveTab] = useState(0);
    const [activities, setActivities] = useState([]);
    const [leaveActions, setLeaveActions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const loadData = async () => {
        try {
            const filterTypes = ['', 'attendance', 'leave', 'token', 'notification'];
            const typeFilter = filterTypes[activeTab] || '';
            const params = typeFilter ? { type: typeFilter } : {};

            const [actRes, laRes] = await Promise.all([
                getSARecentActivity(params),
                activeTab <= 2 ? getSALeaveActions({}) : Promise.resolve(null),
            ]);

            const actArr = actRes?.activities || actRes?.data || (Array.isArray(actRes) ? actRes : []);
            setActivities(actArr);

            if (laRes) {
                const laArr = laRes?.actions || laRes?.data || (Array.isArray(laRes) ? laRes : []);
                setLeaveActions(laArr);
            }
        } catch (err) {
            console.error('Activity load error:', err);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useFocusEffect(useCallback(() => { loadData(); }, [activeTab]));
    const onRefresh = () => { setRefreshing(true); loadData(); };

    const getConfig = (type) => {
        if (!type) return typeConfig.attendance;
        const t = type.toLowerCase();
        return typeConfig[t] || typeConfig.attendance;
    };

    const safeStr = (v) => {
        if (v === null || v === undefined) return '';
        if (typeof v === 'string') return v;
        if (typeof v === 'number' || typeof v === 'boolean') return String(v);
        return JSON.stringify(v);
    };

    const formatTime = (dt) => {
        if (!dt) return '';
        try {
            const d = new Date(dt);
            const now = new Date();
            const diffMs = now - d;
            const diffMins = Math.floor(diffMs / 60000);
            if (diffMins < 1) return 'Just now';
            if (diffMins < 60) return `${diffMins}m ago`;
            const diffHrs = Math.floor(diffMins / 60);
            if (diffHrs < 24) return `${diffHrs}h ago`;
            const diffDays = Math.floor(diffHrs / 24);
            if (diffDays < 7) return `${diffDays}d ago`;
            return dt.slice(0, 10);
        } catch {
            return dt;
        }
    };

    const renderActivityItem = (item, i) => {
        const cfg = getConfig(item.type);
        return (
            <View key={i} style={styles.timelineItem}>
                {/* Timeline line */}
                <View style={styles.timelineLine}>
                    <View style={[styles.timelineDot, { backgroundColor: cfg.color }]}>
                        <Text style={styles.timelineDotIcon}>{cfg.icon}</Text>
                    </View>
                    {i < activities.length - 1 && <View style={styles.timelineConnector} />}
                </View>

                {/* Content */}
                <View style={styles.timelineContent}>
                    <View style={styles.timelineHeader}>
                        <Text style={[styles.typeBadge, { backgroundColor: cfg.color + '20', color: cfg.color }]}>
                            {cfg.label}
                        </Text>
                        <Text style={styles.timeText}>{formatTime(item.created_at || item.date || item.timestamp)}</Text>
                    </View>
                    <Text style={styles.actTitle}>{safeStr(item.title || item.description || item.message || 'Activity')}</Text>
                    {item.details && <Text style={styles.actDetails} numberOfLines={2}>{safeStr(item.details)}</Text>}
                    {item.student_name && <Text style={styles.actMeta}>🎓 {safeStr(item.student_name)}</Text>}
                    {item.teacher_name && <Text style={styles.actMeta}>👨‍🏫 {safeStr(item.teacher_name)}</Text>}
                </View>
            </View>
        );
    };

    if (loading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={SA.accent} />
            </View>
        );
    }

    return (
        <View style={styles.root}>
            <LinearGradient colors={['#060B18', '#0D1B2A']} style={StyleSheet.absoluteFillObject} />

            <LinearGradient colors={SA.gradient} style={styles.headerGrad}>
                <SafeAreaView>
                    <Text style={styles.headerTitle}>⚡ Activity Feed</Text>
                </SafeAreaView>
            </LinearGradient>

            {/* Filter Tabs */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false}
                style={styles.tabScroll} contentContainerStyle={styles.tabBar}>
                {TABS.map((t, i) => (
                    <TouchableOpacity
                        key={i}
                        style={[styles.tab, activeTab === i && styles.tabActive]}
                        onPress={() => { setActiveTab(i); setLoading(true); }}
                    >
                        <Text style={[styles.tabText, activeTab === i && styles.tabTextActive]}>{t}</Text>
                    </TouchableOpacity>
                ))}
            </ScrollView>

            <ScrollView
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={SA.accent} colors={[SA.accent]} />}
            >
                {/* Activity Timeline */}
                {activities.length === 0 ? (
                    <Text style={styles.empty}>No activity found</Text>
                ) : (
                    <View style={styles.timeline}>
                        {activities.map((item, i) => renderActivityItem(item, i))}
                    </View>
                )}

                {/* Leave Actions Section */}
                {activeTab <= 2 && leaveActions.length > 0 && (
                    <View style={styles.leaveActSection}>
                        <Text style={styles.sectionTitle}>👨‍💼 Leave Actions by Batch Admins</Text>
                        {leaveActions.slice(0, 10).map((action, i) => (
                            <GlassCard key={i} style={styles.actionRow}>
                                <View style={styles.actionHeader}>
                                    <Text style={styles.actionAdmin}>{action.admin_name || action.teacher || 'Admin'}</Text>
                                    <Text style={[styles.actionBadge, {
                                        backgroundColor: (action.action === 'approved' ? '#38EF7D' : '#EB3349') + '20',
                                        color: action.action === 'approved' ? '#38EF7D' : '#EB3349',
                                    }]}>
                                        {action.action === 'approved' ? '✓' : '✕'} {action.action}
                                    </Text>
                                </View>
                                <Text style={styles.actionStudent}>
                                    Student: {action.student_name || action.student || '—'}
                                </Text>
                                {action.date && <Text style={styles.actionDate}>{action.date}</Text>}
                            </GlassCard>
                        ))}
                    </View>
                )}
                <View style={{ height: 30 }} />
            </ScrollView>
        </View>
    );
};

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: '#060B18' },
    loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#060B18' },

    headerGrad: { paddingBottom: 16, paddingHorizontal: spacing.lg },
    headerTitle: { fontSize: 22, fontWeight: '800', color: '#FFF' },

    tabScroll: { maxHeight: 52, backgroundColor: 'rgba(6, 11, 24, 0.95)' },
    tabBar: { paddingHorizontal: spacing.lg, paddingVertical: 8 },
    tab: {
        paddingHorizontal: 16, paddingVertical: 8, borderRadius: 12,
        backgroundColor: 'rgba(255,255,255,0.04)', marginRight: 8,
    },
    tabActive: { backgroundColor: SA.accent + '20', borderWidth: 1, borderColor: SA.accent + '40' },
    tabText: { fontSize: 12, fontWeight: '600', color: '#5A6B85' },
    tabTextActive: { color: SA.accent },

    scrollContent: { paddingHorizontal: spacing.lg, paddingTop: 12 },
    empty: { color: '#5A6B85', textAlign: 'center', marginTop: 40, fontSize: 14 },

    // Timeline
    timeline: { paddingTop: 8 },
    timelineItem: { flexDirection: 'row', minHeight: 80 },
    timelineLine: { width: 40, alignItems: 'center' },
    timelineDot: {
        width: 32, height: 32, borderRadius: 16,
        justifyContent: 'center', alignItems: 'center', zIndex: 1,
    },
    timelineDotIcon: { fontSize: 14 },
    timelineConnector: {
        width: 2, flex: 1, backgroundColor: 'rgba(255,255,255,0.06)',
        marginTop: -2,
    },
    timelineContent: {
        flex: 1, marginLeft: 8, paddingBottom: 20,
        borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.03)',
        marginBottom: 8,
    },
    timelineHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
    typeBadge: {
        fontSize: 10, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 3,
        borderRadius: 8, overflow: 'hidden', marginRight: 8,
    },
    timeText: { fontSize: 11, color: '#5A6B85', fontWeight: '500' },
    actTitle: { fontSize: 14, fontWeight: '600', color: '#EAEEF6', marginBottom: 3 },
    actDetails: { fontSize: 12, color: '#8B9DC3', lineHeight: 17 },
    actMeta: { fontSize: 11, color: '#5A6B85', marginTop: 4 },

    // Leave Actions
    leaveActSection: { marginTop: 24 },
    sectionTitle: { fontSize: 16, fontWeight: '700', color: '#EAEEF6', marginBottom: 12 },
    actionRow: { marginBottom: 8, paddingVertical: 12, paddingHorizontal: 12 },
    actionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
    actionAdmin: { fontSize: 13, fontWeight: '600', color: '#EAEEF6' },
    actionBadge: { fontSize: 11, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, overflow: 'hidden' },
    actionStudent: { fontSize: 12, color: '#8B9DC3' },
    actionDate: { fontSize: 10, color: '#5A6B85', marginTop: 3 },
});

export default SAActivityScreen;
