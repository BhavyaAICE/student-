import React, { useState, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    StatusBar,
    SafeAreaView,
    ActivityIndicator,
    RefreshControl,
    Dimensions,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import { getAttendanceOverview } from '../../services/api';

const { width } = Dimensions.get('window');

const getAttColor = (pct) => {
    if (pct >= 75) return '#10B981';
    if (pct >= 60) return '#F59E0B';
    return '#EF4444';
};

const AttendanceOverviewScreen = ({ navigation }) => {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [expandedBranch, setExpandedBranch] = useState(null);

    const loadData = async () => {
        try {
            const response = await getAttendanceOverview();
            setData(response.overview || null);
        } catch (error) {
            console.error('Error loading attendance overview:', error);
            setData(null);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useFocusEffect(
        useCallback(() => {
            setLoading(true);
            loadData();
        }, [])
    );

    const onRefresh = () => {
        setRefreshing(true);
        loadData();
    };

    const ProgressBar = ({ value, max = 100, color, height = 8 }) => (
        <View style={{ backgroundColor: colors.surface, borderRadius: height / 2, height, overflow: 'hidden', flex: 1 }}>
            <View style={{
                width: `${Math.min(value, max)}%`,
                height: '100%',
                backgroundColor: color || getAttColor(value),
                borderRadius: height / 2,
            }} />
        </View>
    );

    if (loading) {
        return (
            <SafeAreaView style={styles.container}>
                <ActivityIndicator size="large" color={colors.admin} style={{ marginTop: 100 }} />
            </SafeAreaView>
        );
    }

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
                    <Text style={styles.title}>📊 Attendance Overview</Text>
                    <Text style={styles.subtitle}>Branch-wise & Section-wise summary</Text>
                </View>

                {/* Summary Cards */}
                <View style={styles.summaryRow}>
                    <View style={[styles.summaryCard, { borderBottomColor: getAttColor(data?.overall_pct || 0) }]}>
                        <Text style={[styles.summaryValue, { color: getAttColor(data?.overall_pct || 0) }]}>
                            {data?.overall_pct || 0}%
                        </Text>
                        <Text style={styles.summaryLabel}>Overall</Text>
                    </View>
                    <View style={[styles.summaryCard, { borderBottomColor: '#6366F1' }]}>
                        <Text style={[styles.summaryValue, { color: '#6366F1' }]}>{data?.total_students || 0}</Text>
                        <Text style={styles.summaryLabel}>Students</Text>
                    </View>
                    <View style={[styles.summaryCard, { borderBottomColor: '#3B82F6' }]}>
                        <Text style={[styles.summaryValue, { color: '#3B82F6' }]}>{data?.total_classes || 0}</Text>
                        <Text style={styles.summaryLabel}>Total Classes</Text>
                    </View>
                </View>

                {/* Today Stats */}
                <View style={styles.todayCard}>
                    <Text style={styles.todayTitle}>📅 Today</Text>
                    <View style={styles.todayRow}>
                        <View style={styles.todayItem}>
                            <Text style={styles.todayValue}>{data?.today_classes || 0}</Text>
                            <Text style={styles.todayLabel}>Classes</Text>
                        </View>
                        <View style={[styles.todayDivider]} />
                        <View style={styles.todayItem}>
                            <Text style={styles.todayValue}>{data?.today_present || 0}</Text>
                            <Text style={styles.todayLabel}>Students Present</Text>
                        </View>
                    </View>
                </View>

                {/* Branch-wise Breakdown */}
                <Text style={styles.sectionTitle}>🏛️ Branch-wise Attendance</Text>

                {data?.branches?.length === 0 ? (
                    <View style={styles.emptyContainer}>
                        <Text style={styles.emptyIcon}>📭</Text>
                        <Text style={styles.emptyText}>No branch data available</Text>
                    </View>
                ) : (
                    data?.branches?.map((branch, index) => {
                        const isExpanded = expandedBranch === index;
                        const attColor = getAttColor(branch.attendance_pct);
                        return (
                            <View key={branch.id} style={styles.branchCard}>
                                <TouchableOpacity
                                    activeOpacity={0.7}
                                    onPress={() => setExpandedBranch(isExpanded ? null : index)}
                                    style={styles.branchHeader}
                                >
                                    <View style={[styles.branchCodeBadge, { backgroundColor: attColor + '20' }]}>
                                        <Text style={[styles.branchCodeText, { color: attColor }]}>{branch.code}</Text>
                                    </View>
                                    <View style={styles.branchInfo}>
                                        <Text style={styles.branchName}>{branch.name}</Text>
                                        <Text style={styles.branchMeta}>{branch.student_count} students</Text>
                                    </View>
                                    <View style={styles.branchRight}>
                                        <Text style={[styles.branchPct, { color: attColor }]}>
                                            {branch.attendance_pct}%
                                        </Text>
                                        <Text style={styles.chevron}>{isExpanded ? '▲' : '▼'}</Text>
                                    </View>
                                </TouchableOpacity>

                                {/* Branch progress bar */}
                                <View style={styles.branchBar}>
                                    <ProgressBar value={branch.attendance_pct} height={6} />
                                </View>

                                {/* Expanded sections */}
                                {isExpanded && (
                                    <View style={styles.sectionsContainer}>
                                        {branch.sections?.length === 0 ? (
                                            <Text style={styles.noSections}>No sections found</Text>
                                        ) : (
                                            branch.sections.map((sec, sIdx) => {
                                                const secColor = getAttColor(sec.attendance_pct);
                                                return (
                                                    <View key={sIdx} style={styles.sectionRow}>
                                                        <View style={styles.sectionLeft}>
                                                            <View style={[styles.sectionDot, { backgroundColor: secColor }]} />
                                                            <View>
                                                                <Text style={styles.sectionName}>
                                                                    {sec.year} — Section {sec.section}
                                                                </Text>
                                                                <Text style={styles.sectionMeta}>
                                                                    {sec.student_count} students • {sec.total_classes} classes
                                                                </Text>
                                                            </View>
                                                        </View>
                                                        <View style={styles.sectionRight}>
                                                            <Text style={[styles.sectionPct, { color: secColor }]}>
                                                                {sec.attendance_pct}%
                                                            </Text>
                                                            <View style={{ width: 60 }}>
                                                                <ProgressBar value={sec.attendance_pct} height={4} color={secColor} />
                                                            </View>
                                                        </View>
                                                    </View>
                                                );
                                            })
                                        )}
                                    </View>
                                )}
                            </View>
                        );
                    })
                )}

                {/* Legend */}
                <View style={styles.legendCard}>
                    <Text style={styles.legendTitle}>Color Legend</Text>
                    <View style={styles.legendRow}>
                        <View style={styles.legendItem}>
                            <View style={[styles.legendDot, { backgroundColor: '#10B981' }]} />
                            <Text style={styles.legendText}>≥75% (Good)</Text>
                        </View>
                        <View style={styles.legendItem}>
                            <View style={[styles.legendDot, { backgroundColor: '#F59E0B' }]} />
                            <Text style={styles.legendText}>60-74% (Warning)</Text>
                        </View>
                        <View style={styles.legendItem}>
                            <View style={[styles.legendDot, { backgroundColor: '#EF4444' }]} />
                            <Text style={styles.legendText}>&lt;60% (Critical)</Text>
                        </View>
                    </View>
                </View>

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
    summaryRow: {
        flexDirection: 'row',
        paddingHorizontal: spacing.lg,
        marginBottom: spacing.md,
        gap: spacing.sm,
    },
    summaryCard: {
        flex: 1,
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        alignItems: 'center',
        borderBottomWidth: 3,
        ...shadows.sm,
    },
    summaryValue: {
        fontSize: 22,
        fontWeight: '700',
    },
    summaryLabel: {
        fontSize: 11,
        color: colors.textMuted,
        marginTop: 4,
        fontWeight: '600',
    },
    todayCard: {
        marginHorizontal: spacing.lg,
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        marginBottom: spacing.lg,
        borderLeftWidth: 4,
        borderLeftColor: '#3B82F6',
        ...shadows.sm,
    },
    todayTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.text,
        marginBottom: spacing.sm,
    },
    todayRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    todayItem: {
        flex: 1,
        alignItems: 'center',
    },
    todayValue: {
        fontSize: 24,
        fontWeight: '700',
        color: '#3B82F6',
    },
    todayLabel: {
        fontSize: 11,
        color: colors.textMuted,
        marginTop: 2,
    },
    todayDivider: {
        width: 1,
        height: 30,
        backgroundColor: colors.border,
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: colors.text,
        paddingHorizontal: spacing.lg,
        marginBottom: spacing.md,
    },
    branchCard: {
        marginHorizontal: spacing.lg,
        marginBottom: spacing.sm,
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        overflow: 'hidden',
        ...shadows.sm,
    },
    branchHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: spacing.md,
    },
    branchCodeBadge: {
        width: 42,
        height: 42,
        borderRadius: 21,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    branchCodeText: {
        fontSize: 12,
        fontWeight: '700',
    },
    branchInfo: {
        flex: 1,
    },
    branchName: {
        fontSize: 15,
        fontWeight: '700',
        color: colors.text,
    },
    branchMeta: {
        fontSize: 11,
        color: colors.textMuted,
        marginTop: 2,
    },
    branchRight: {
        alignItems: 'flex-end',
    },
    branchPct: {
        fontSize: 18,
        fontWeight: '700',
    },
    chevron: {
        fontSize: 11,
        color: colors.textMuted,
        marginTop: 2,
    },
    branchBar: {
        paddingHorizontal: spacing.md,
        paddingBottom: spacing.sm,
    },
    sectionsContainer: {
        backgroundColor: colors.background,
        padding: spacing.md,
        borderTopWidth: 1,
        borderTopColor: colors.surface,
    },
    sectionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 8,
        borderBottomWidth: 1,
        borderBottomColor: colors.surface,
    },
    sectionLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    sectionDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        marginRight: 10,
    },
    sectionName: {
        fontSize: 13,
        fontWeight: '600',
        color: colors.text,
    },
    sectionMeta: {
        fontSize: 10,
        color: colors.textMuted,
        marginTop: 2,
    },
    sectionRight: {
        alignItems: 'flex-end',
        gap: 4,
    },
    sectionPct: {
        fontSize: 14,
        fontWeight: '700',
    },
    noSections: {
        fontSize: 12,
        color: colors.textMuted,
        fontStyle: 'italic',
        textAlign: 'center',
        paddingVertical: spacing.sm,
    },
    legendCard: {
        marginHorizontal: spacing.lg,
        marginTop: spacing.md,
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        ...shadows.sm,
    },
    legendTitle: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textSecondary,
        marginBottom: spacing.sm,
    },
    legendRow: {
        flexDirection: 'row',
        justifyContent: 'space-around',
    },
    legendItem: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    legendDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
        marginRight: 6,
    },
    legendText: {
        fontSize: 11,
        color: colors.textMuted,
    },
    emptyContainer: {
        alignItems: 'center',
        paddingVertical: spacing.xxl,
    },
    emptyIcon: {
        fontSize: 48,
        marginBottom: spacing.sm,
    },
    emptyText: {
        color: colors.textMuted,
        fontSize: 14,
    },
    footer: {
        height: 100,
    },
});

export default AttendanceOverviewScreen;
