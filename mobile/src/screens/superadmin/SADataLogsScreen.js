import React, { useState, useCallback } from 'react';
import {
    View, Text, StyleSheet, ScrollView, TouchableOpacity,
    RefreshControl, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, shadows } from '../../styles/theme';
import { getSAAttendanceLog, getSALeaveLog, getSANotificationsLog } from '../../services/api';
import { GlassCard } from '../../components/Cards';

const SA = { accent: '#EB3349', gradient: ['#EB3349', '#F45C43'] };
const TABS = ['📋 Attendance', '✉️ Leaves', '🔔 Notifications'];

const SADataLogsScreen = () => {
    const [activeTab, setActiveTab] = useState(0);
    const [attLogs, setAttLogs] = useState([]);
    const [leaveLogs, setLeaveLogs] = useState([]);
    const [notifLogs, setNotifLogs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [page, setPage] = useState({ att: 1, leave: 1, notif: 1 });
    const [hasMore, setHasMore] = useState({ att: true, leave: true, notif: true });
    const [loadingMore, setLoadingMore] = useState(false);

    const loadData = async (reset = true) => {
        try {
            const p = reset ? 1 : page;
            const [att, leave, notif] = await Promise.all([
                getSAAttendanceLog({ page: reset ? 1 : p.att, per_page: 20 }),
                getSALeaveLog({ page: reset ? 1 : p.leave, per_page: 20 }),
                getSANotificationsLog({ page: reset ? 1 : p.notif, per_page: 20 }),
            ]);

            const attArr = att?.records || att?.data || (Array.isArray(att) ? att : []);
            const leaveArr = leave?.records || leave?.data || (Array.isArray(leave) ? leave : []);
            const notifArr = notif?.records || notif?.data || (Array.isArray(notif) ? notif : []);

            setAttLogs(attArr);
            setLeaveLogs(leaveArr);
            setNotifLogs(notifArr);
            if (reset) setPage({ att: 1, leave: 1, notif: 1 });
            setHasMore({ att: attArr.length >= 20, leave: leaveArr.length >= 20, notif: notifArr.length >= 20 });
        } catch (err) {
            console.error('Data logs load error:', err);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    const loadMore = async (tab) => {
        if (loadingMore) return;
        setLoadingMore(true);
        try {
            const nextPage = (tab === 0 ? page.att : tab === 1 ? page.leave : page.notif) + 1;
            const fetcher = tab === 0 ? getSAAttendanceLog : tab === 1 ? getSALeaveLog : getSANotificationsLog;
            const res = await fetcher({ page: nextPage, per_page: 20 });
            const arr = res?.records || res?.data || (Array.isArray(res) ? res : []);

            if (tab === 0) { setAttLogs(prev => [...prev, ...arr]); setPage(p => ({ ...p, att: nextPage })); setHasMore(h => ({ ...h, att: arr.length >= 20 })); }
            else if (tab === 1) { setLeaveLogs(prev => [...prev, ...arr]); setPage(p => ({ ...p, leave: nextPage })); setHasMore(h => ({ ...h, leave: arr.length >= 20 })); }
            else { setNotifLogs(prev => [...prev, ...arr]); setPage(p => ({ ...p, notif: nextPage })); setHasMore(h => ({ ...h, notif: arr.length >= 20 })); }
        } catch (err) {
            console.error('Load more error:', err);
        } finally {
            setLoadingMore(false);
        }
    };

    useFocusEffect(useCallback(() => { loadData(); }, []));
    const onRefresh = () => { setRefreshing(true); loadData(true); };

    const statusColor = (status) => {
        if (!status) return '#5A6B85';
        const s = status.toLowerCase();
        if (s === 'approved') return '#38EF7D';
        if (s === 'rejected') return '#EB3349';
        if (s === 'pending') return '#F2994A';
        return '#667EEA';
    };

    const renderAttRow = (item, i) => (
        <GlassCard key={i} style={styles.logRow}>
            <View style={styles.logHeader}>
                <Text style={styles.logName}>{item.student_name || item.student || 'Student'}</Text>
                <Text style={styles.logDate}>{item.date || ''}</Text>
            </View>
            <View style={styles.logMeta}>
                {item.subject && <Text style={styles.metaPill}>📚 {item.subject}</Text>}
                {item.teacher && <Text style={styles.metaPill}>👨‍🏫 {item.teacher}</Text>}
                {item.section && <Text style={styles.metaPill}>📍 Sec {item.section}</Text>}
                {item.status && <Text style={[styles.metaPill, { color: item.status === 'present' ? '#38EF7D' : '#EB3349' }]}>{item.status}</Text>}
            </View>
        </GlassCard>
    );

    const renderLeaveRow = (item, i) => (
        <GlassCard key={i} style={styles.logRow}>
            <View style={styles.logHeader}>
                <Text style={styles.logName}>{item.student_name || item.student || 'Student'}</Text>
                <View style={[styles.statusBadge, { backgroundColor: statusColor(item.status) + '20' }]}>
                    <Text style={[styles.statusText, { color: statusColor(item.status) }]}>
                        {item.status || 'Unknown'}
                    </Text>
                </View>
            </View>
            <View style={styles.logMeta}>
                {item.from_date && <Text style={styles.metaPill}>📅 {item.from_date} → {item.to_date}</Text>}
                {item.reason && <Text style={styles.metaPill} numberOfLines={1}>💬 {item.reason}</Text>}
            </View>
            {item.batch_admin && <Text style={styles.adminNote}>Processed by: {item.batch_admin}</Text>}
        </GlassCard>
    );

    const renderNotifRow = (item, i) => (
        <GlassCard key={i} style={styles.logRow}>
            <View style={styles.logHeader}>
                <Text style={styles.logName} numberOfLines={1}>{item.title || 'Notification'}</Text>
                <Text style={styles.logDate}>{item.date || item.created_at || ''}</Text>
            </View>
            <Text style={styles.notifMsg} numberOfLines={2}>{item.message || item.body || ''}</Text>
            {item.target_type && <Text style={styles.metaPill}>🎯 {item.target_type}</Text>}
        </GlassCard>
    );

    const currentLogs = activeTab === 0 ? attLogs : activeTab === 1 ? leaveLogs : notifLogs;
    const currentHasMore = activeTab === 0 ? hasMore.att : activeTab === 1 ? hasMore.leave : hasMore.notif;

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
                    <Text style={styles.headerTitle}>📋 Data Logs</Text>
                </SafeAreaView>
            </LinearGradient>

            <View style={styles.tabBar}>
                {TABS.map((t, i) => (
                    <TouchableOpacity
                        key={i}
                        style={[styles.tab, activeTab === i && styles.tabActive]}
                        onPress={() => setActiveTab(i)}
                    >
                        <Text style={[styles.tabText, activeTab === i && styles.tabTextActive]}>{t}</Text>
                    </TouchableOpacity>
                ))}
            </View>

            <ScrollView
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={SA.accent} colors={[SA.accent]} />}
            >
                {/* Count badge */}
                <View style={styles.countBadge}>
                    <Text style={styles.countText}>
                        {currentLogs.length} record{currentLogs.length !== 1 ? 's' : ''} loaded
                    </Text>
                </View>

                {currentLogs.length === 0 ? (
                    <Text style={styles.empty}>No records found</Text>
                ) : (
                    <>
                        {currentLogs.map((item, i) =>
                            activeTab === 0 ? renderAttRow(item, i) :
                                activeTab === 1 ? renderLeaveRow(item, i) :
                                    renderNotifRow(item, i)
                        )}
                        {currentHasMore && (
                            <TouchableOpacity style={styles.loadMoreBtn} onPress={() => loadMore(activeTab)} disabled={loadingMore}>
                                {loadingMore ? (
                                    <ActivityIndicator size="small" color={SA.accent} />
                                ) : (
                                    <Text style={styles.loadMoreText}>Load More</Text>
                                )}
                            </TouchableOpacity>
                        )}
                    </>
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

    tabBar: {
        flexDirection: 'row', paddingHorizontal: spacing.lg,
        paddingVertical: 12, backgroundColor: 'rgba(6, 11, 24, 0.95)',
    },
    tab: {
        flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 12,
        backgroundColor: 'rgba(255,255,255,0.04)', marginHorizontal: 4,
    },
    tabActive: { backgroundColor: SA.accent + '20', borderWidth: 1, borderColor: SA.accent + '40' },
    tabText: { fontSize: 12, fontWeight: '600', color: '#5A6B85' },
    tabTextActive: { color: SA.accent },

    scrollContent: { paddingHorizontal: spacing.lg, paddingTop: 8 },
    empty: { color: '#5A6B85', textAlign: 'center', marginTop: 40, fontSize: 14 },

    countBadge: { alignItems: 'center', paddingVertical: 6, marginBottom: 8 },
    countText: { fontSize: 11, color: '#5A6B85', fontWeight: '600' },

    logRow: { marginBottom: 10, paddingVertical: 14, paddingHorizontal: 14 },
    logHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
    logName: { fontSize: 14, fontWeight: '700', color: '#EAEEF6', flex: 1, marginRight: 8 },
    logDate: { fontSize: 11, color: '#5A6B85', fontWeight: '500' },

    logMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
    metaPill: { fontSize: 11, color: '#8B9DC3', fontWeight: '500', backgroundColor: 'rgba(255,255,255,0.04)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, overflow: 'hidden' },

    statusBadge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10 },
    statusText: { fontSize: 11, fontWeight: '700' },
    adminNote: { fontSize: 11, color: '#5A6B85', marginTop: 6, fontStyle: 'italic' },
    notifMsg: { fontSize: 12, color: '#8B9DC3', lineHeight: 17, marginBottom: 6 },

    loadMoreBtn: {
        alignItems: 'center', paddingVertical: 14, borderRadius: 14,
        backgroundColor: SA.accent + '12', borderWidth: 1, borderColor: SA.accent + '30',
        marginTop: 8,
    },
    loadMoreText: { fontSize: 13, fontWeight: '600', color: SA.accent },
});

export default SADataLogsScreen;
