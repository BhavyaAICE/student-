import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    StatusBar,
    ActivityIndicator,
    TextInput,
    Linking,
    RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import { getLeaveLog, BASE_URL } from '../../services/api';

const TABS = [
    { key: null, label: 'All' },
    { key: 'approved', label: 'Approved' },
    { key: 'rejected', label: 'Rejected' },
    { key: 'pending', label: 'Pending' },
];

const LeaveLogScreen = ({ navigation }) => {
    const [leaves, setLeaves] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [activeTab, setActiveTab] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [expandedCards, setExpandedCards] = useState({});

    const loadData = async (tab) => {
        try {
            const response = await getLeaveLog(tab);
            setLeaves(response.leaves || []);
        } catch (error) {
            console.error('Error loading leave log:', error);
            setLeaves([]);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useFocusEffect(
        useCallback(() => {
            setLoading(true);
            loadData(activeTab);
        }, [activeTab])
    );

    const onRefresh = () => {
        setRefreshing(true);
        loadData(activeTab);
    };

    const handleTabChange = (tab) => {
        setActiveTab(tab);
        setLoading(true);
        setExpandedCards({});
    };

    const toggleCard = (id) => {
        setExpandedCards(prev => ({ ...prev, [id]: !prev[id] }));
    };

    const filteredLeaves = leaves.filter(leave => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
            leave.student_name?.toLowerCase().includes(q) ||
            leave.college_id?.toLowerCase().includes(q) ||
            leave.branch?.toLowerCase().includes(q)
        );
    });

    const getStatusColor = (status) => {
        switch (status) {
            case 'approved': return '#10B981';
            case 'rejected': return '#EF4444';
            case 'pending': return '#F59E0B';
            default: return colors.textMuted;
        }
    };

    const getStatusIcon = (status) => {
        switch (status) {
            case 'approved': return '✅';
            case 'rejected': return '❌';
            case 'pending': return '⏳';
            default: return '📋';
        }
    };

    const formatDate = (dateStr) => {
        if (!dateStr) return '';
        try {
            const d = new Date(dateStr);
            return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
        } catch {
            return dateStr;
        }
    };

    const stats = {
        total: leaves.length,
        approved: leaves.filter(l => l.status === 'approved').length,
        rejected: leaves.filter(l => l.status === 'rejected').length,
        pending: leaves.filter(l => l.status === 'pending').length,
    };

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor={colors.background} />

            <ScrollView
                style={styles.scrollView}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.admin} colors={[colors.admin]} />
                }
            >
                {/* Header */}
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => navigation.goBack()}>
                        <Text style={styles.backText}>← Back</Text>
                    </TouchableOpacity>
                    <Text style={styles.title}>📋 Leave Log</Text>
                    <Text style={styles.subtitle}>Leave applications processed by Batch Admins</Text>
                </View>

                {/* Stats Row */}
                <View style={styles.statsRow}>
                    <View style={[styles.statBadge, { backgroundColor: 'rgba(99,102,241,0.15)' }]}>
                        <Text style={[styles.statBadgeValue, { color: '#6366F1' }]}>{stats.total}</Text>
                        <Text style={styles.statBadgeLabel}>Total</Text>
                    </View>
                    <View style={[styles.statBadge, { backgroundColor: 'rgba(16,185,129,0.15)' }]}>
                        <Text style={[styles.statBadgeValue, { color: '#10B981' }]}>{stats.approved}</Text>
                        <Text style={styles.statBadgeLabel}>Approved</Text>
                    </View>
                    <View style={[styles.statBadge, { backgroundColor: 'rgba(239,68,68,0.15)' }]}>
                        <Text style={[styles.statBadgeValue, { color: '#EF4444' }]}>{stats.rejected}</Text>
                        <Text style={styles.statBadgeLabel}>Rejected</Text>
                    </View>
                    <View style={[styles.statBadge, { backgroundColor: 'rgba(245,158,11,0.15)' }]}>
                        <Text style={[styles.statBadgeValue, { color: '#F59E0B' }]}>{stats.pending}</Text>
                        <Text style={styles.statBadgeLabel}>Pending</Text>
                    </View>
                </View>

                {/* Tab Filter */}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsContainer}>
                    {TABS.map(tab => (
                        <TouchableOpacity
                            key={tab.key || 'all'}
                            style={[styles.tab, activeTab === tab.key && styles.activeTab]}
                            onPress={() => handleTabChange(tab.key)}
                        >
                            <Text style={[styles.tabText, activeTab === tab.key && styles.activeTabText]}>
                                {tab.label}
                            </Text>
                        </TouchableOpacity>
                    ))}
                </ScrollView>

                {/* Search */}
                <View style={styles.searchContainer}>
                    <TextInput
                        style={styles.searchInput}
                        placeholder="Search by student name or ID..."
                        placeholderTextColor={colors.textMuted}
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                    />
                </View>

                {/* Leave Cards */}
                {loading ? (
                    <ActivityIndicator size="large" color={colors.admin} style={{ marginTop: 40 }} />
                ) : filteredLeaves.length === 0 ? (
                    <View style={styles.emptyContainer}>
                        <Text style={styles.emptyIcon}>📭</Text>
                        <Text style={styles.emptyTitle}>No Leave Records</Text>
                        <Text style={styles.emptyText}>
                            {activeTab ? `No ${activeTab} leaves found` : 'No leave applications found'}
                        </Text>
                    </View>
                ) : (
                    filteredLeaves.map(leave => (
                        <TouchableOpacity
                            key={leave.id}
                            style={[styles.leaveCard, { borderLeftColor: getStatusColor(leave.status) }]}
                            onPress={() => toggleCard(leave.id)}
                            activeOpacity={0.8}
                        >
                            {/* Card Header */}
                            <View style={styles.cardHeader}>
                                <View style={styles.cardLeft}>
                                    <View style={styles.nameRow}>
                                        <Text style={styles.studentName}>{leave.student_name}</Text>
                                        {leave.certificate_url && (
                                            <Text style={{ fontSize: 12, marginLeft: 6 }}>📎</Text>
                                        )}
                                    </View>
                                    <Text style={styles.collegeId}>{leave.college_id?.toUpperCase()}</Text>
                                    <Text style={styles.metaText}>
                                        {leave.branch_code || leave.branch} • {leave.study_year} • Sec {leave.section}
                                    </Text>
                                </View>
                                <View style={styles.cardRight}>
                                    <View style={[styles.statusBadge, { backgroundColor: getStatusColor(leave.status) + '20' }]}>
                                        <Text style={{ fontSize: 10 }}>{getStatusIcon(leave.status)}</Text>
                                        <Text style={[styles.statusText, { color: getStatusColor(leave.status) }]}>
                                            {leave.status?.toUpperCase()}
                                        </Text>
                                    </View>
                                    <Text style={styles.chevron}>{expandedCards[leave.id] ? '▲' : '▼'}</Text>
                                </View>
                            </View>

                            {/* Date row - always visible */}
                            <View style={styles.dateRow}>
                                <Text style={styles.dateIcon}>📅</Text>
                                <Text style={styles.dateText}>
                                    {leave.start_date} → {leave.end_date}
                                </Text>
                                {leave.status === 'approved' && leave.attendance_days > 0 && (
                                    <View style={styles.daysBadge}>
                                        <Text style={styles.daysText}>{leave.attendance_days} day(s)</Text>
                                    </View>
                                )}
                            </View>

                            {/* Expanded Details */}
                            {expandedCards[leave.id] && (
                                <View style={styles.expandedSection}>
                                    {/* Reason */}
                                    <View style={styles.detailBlock}>
                                        <Text style={styles.detailLabel}>📝 Student's Reason</Text>
                                        <Text style={styles.detailValue}>{leave.reason}</Text>
                                    </View>

                                    {/* Batch Admin */}
                                    {leave.batch_admin_name && (
                                        <View style={styles.detailBlock}>
                                            <Text style={styles.detailLabel}>👨‍🏫 Processed By</Text>
                                            <Text style={styles.detailValue}>{leave.batch_admin_name}</Text>
                                        </View>
                                    )}

                                    {/* Admin Remarks */}
                                    {leave.admin_remarks && (
                                        <View style={styles.detailBlock}>
                                            <Text style={styles.detailLabel}>💬 Admin Remarks</Text>
                                            <Text style={styles.detailValue}>{leave.admin_remarks}</Text>
                                        </View>
                                    )}

                                    {/* Attendance Info */}
                                    {leave.status === 'approved' && leave.approved_dates?.length > 0 && (
                                        <View style={styles.detailBlock}>
                                            <Text style={styles.detailLabel}>✅ Attendance Granted</Text>
                                            <Text style={styles.detailValue}>
                                                {leave.attendance_days} day(s): {leave.approved_dates.join(', ')}
                                            </Text>
                                        </View>
                                    )}

                                    {/* Certificate */}
                                    {leave.certificate_url && (
                                        <TouchableOpacity
                                            style={styles.certButton}
                                            onPress={() => {
                                                const url = `${BASE_URL}${leave.certificate_url}`;
                                                Linking.openURL(url).catch(() => { });
                                            }}
                                        >
                                            <Text style={styles.certButtonText}>📄 View Certificate / Document</Text>
                                        </TouchableOpacity>
                                    )}

                                    {/* Timestamps */}
                                    <View style={styles.timestampRow}>
                                        <Text style={styles.timestampText}>
                                            Applied: {formatDate(leave.created_at)}
                                        </Text>
                                        {leave.processed_at && (
                                            <Text style={styles.timestampText}>
                                                Processed: {formatDate(leave.processed_at)}
                                            </Text>
                                        )}
                                    </View>
                                </View>
                            )}
                        </TouchableOpacity>
                    ))
                )}

                <View style={styles.footer} />
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    scrollView: {
        flex: 1,
    },
    header: {
        padding: spacing.lg,
        paddingTop: spacing.xl,
    },
    backText: {
        color: colors.textSecondary,
        fontSize: 16,
        marginBottom: spacing.sm,
    },
    title: {
        ...typography.h1,
    },
    subtitle: {
        ...typography.bodySmall,
        color: colors.textSecondary,
        marginTop: 4,
    },
    statsRow: {
        flexDirection: 'row',
        paddingHorizontal: spacing.lg,
        marginBottom: spacing.md,
        gap: spacing.sm,
    },
    statBadge: {
        flex: 1,
        alignItems: 'center',
        paddingVertical: 10,
        borderRadius: borderRadius.md,
    },
    statBadgeValue: {
        fontSize: 20,
        fontWeight: '700',
    },
    statBadgeLabel: {
        fontSize: 10,
        color: colors.textMuted,
        marginTop: 2,
        fontWeight: '600',
    },
    tabsContainer: {
        paddingHorizontal: spacing.lg,
        paddingBottom: spacing.md,
        gap: spacing.sm,
    },
    tab: {
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 20,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },
    activeTab: {
        backgroundColor: colors.admin,
        borderColor: colors.admin,
    },
    tabText: {
        fontSize: 13,
        fontWeight: '600',
        color: colors.textSecondary,
    },
    activeTabText: {
        color: '#FFFFFF',
    },
    searchContainer: {
        paddingHorizontal: spacing.lg,
        marginBottom: spacing.md,
    },
    searchInput: {
        backgroundColor: colors.surface,
        borderRadius: borderRadius.md,
        paddingHorizontal: 14,
        paddingVertical: 10,
        fontSize: 14,
        color: colors.text,
        borderWidth: 1,
        borderColor: colors.border,
    },
    leaveCard: {
        marginHorizontal: spacing.lg,
        marginBottom: spacing.sm,
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        borderLeftWidth: 4,
        ...shadows.sm,
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    cardLeft: {
        flex: 1,
    },
    nameRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    studentName: {
        ...typography.body,
        fontWeight: '700',
        color: colors.text,
    },
    collegeId: {
        ...typography.caption,
        color: colors.admin,
        marginTop: 2,
        fontWeight: '600',
    },
    metaText: {
        ...typography.caption,
        color: colors.textMuted,
        marginTop: 3,
    },
    cardRight: {
        alignItems: 'flex-end',
        justifyContent: 'space-between',
    },
    statusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 10,
        gap: 4,
    },
    statusText: {
        fontSize: 10,
        fontWeight: '700',
    },
    chevron: {
        color: colors.textMuted,
        fontSize: 12,
        marginTop: 8,
    },
    dateRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 8,
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: colors.surface,
    },
    dateIcon: {
        fontSize: 12,
        marginRight: 6,
    },
    dateText: {
        fontSize: 12,
        color: colors.textSecondary,
        flex: 1,
    },
    daysBadge: {
        backgroundColor: 'rgba(16,185,129,0.15)',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 8,
    },
    daysText: {
        fontSize: 11,
        color: '#10B981',
        fontWeight: '600',
    },
    expandedSection: {
        marginTop: spacing.md,
        paddingTop: spacing.md,
        borderTopWidth: 1,
        borderTopColor: colors.surface,
    },
    detailBlock: {
        marginBottom: spacing.sm,
    },
    detailLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textSecondary,
        marginBottom: 4,
    },
    detailValue: {
        fontSize: 13,
        color: colors.text,
        lineHeight: 19,
    },
    certButton: {
        backgroundColor: 'rgba(99,102,241,0.12)',
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: borderRadius.sm,
        alignItems: 'center',
        marginTop: spacing.xs,
        marginBottom: spacing.sm,
    },
    certButtonText: {
        color: '#6366F1',
        fontSize: 13,
        fontWeight: '600',
    },
    timestampRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: spacing.xs,
    },
    timestampText: {
        fontSize: 10,
        color: colors.textMuted,
    },
    emptyContainer: {
        alignItems: 'center',
        paddingVertical: spacing.xxl,
        paddingHorizontal: spacing.lg,
    },
    emptyIcon: {
        fontSize: 64,
        marginBottom: spacing.md,
    },
    emptyTitle: {
        ...typography.h2,
        color: colors.textSecondary,
        marginBottom: spacing.sm,
    },
    emptyText: {
        ...typography.body,
        color: colors.textMuted,
        textAlign: 'center',
    },
    footer: {
        height: 100,
    },
});

export default LeaveLogScreen;
