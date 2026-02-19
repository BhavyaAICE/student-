import React, { useState, useCallback } from 'react';
import {
    View, Text, StyleSheet, ScrollView, TouchableOpacity,
    RefreshControl, ActivityIndicator, Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, shadows } from '../../styles/theme';
import { getAttendanceCharts, getMarksCharts, getLeavesOverview, getSABranches } from '../../services/api';
import { BarChart, LineChart, PieChart } from '../../components/charts/Charts';
import { GlassCard } from '../../components/Cards';

const { width } = Dimensions.get('window');
const SA = { accent: '#EB3349', gradient: ['#EB3349', '#F45C43'] };
const TABS = ['Attendance', 'Marks', 'Leaves'];
const CHART_COLORS = ['#667EEA', '#11998E', '#F2994A', '#EB3349', '#764BA2', '#38EF7D', '#F45C43', '#F2C94C'];

const SAAnalyticsScreen = ({ navigation }) => {
    const [activeTab, setActiveTab] = useState(0);
    const [attData, setAttData] = useState(null);
    const [marksData, setMarksData] = useState(null);
    const [leavesData, setLeavesData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    // Filters
    const [branches, setBranches] = useState([]);
    const [selectedBranch, setSelectedBranch] = useState(null);
    const [selectedYear, setSelectedYear] = useState(null);
    const [filterDropdown, setFilterDropdown] = useState(null);
    const YEARS = [
        { label: '1st Year', value: '1st Year' },
        { label: '2nd Year', value: '2nd Year' },
        { label: '3rd Year', value: '3rd Year' },
        { label: '4th Year', value: '4th Year' },
    ];

    const loadData = async () => {
        try {
            const filters = {};
            if (selectedBranch) filters.branch_id = selectedBranch.id;
            if (selectedYear) filters.study_year = selectedYear;

            const [att, marks, leaves] = await Promise.all([
                getAttendanceCharts(filters),
                getMarksCharts(filters),
                getLeavesOverview(filters),
            ]);
            setAttData(att);
            setMarksData(marks);
            setLeavesData(leaves);

            if (branches.length === 0) {
                try {
                    const branchRes = await getSABranches();
                    if (Array.isArray(branchRes)) setBranches(branchRes);
                    else if (branchRes?.branches) setBranches(branchRes.branches);
                } catch (e) { }
            }
        } catch (err) {
            console.error('Analytics load error:', err);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useFocusEffect(useCallback(() => { loadData(); }, [selectedBranch, selectedYear]));
    const onRefresh = () => { setRefreshing(true); loadData(); };

    const renderTab = (label, idx) => (
        <TouchableOpacity
            key={idx}
            style={[styles.tab, activeTab === idx && styles.tabActive]}
            onPress={() => setActiveTab(idx)}
        >
            <Text style={[styles.tabText, activeTab === idx && styles.tabTextActive]}>{label}</Text>
        </TouchableOpacity>
    );

    // ─── ATTENDANCE TAB ───
    const renderAttendance = () => {
        if (!attData?.charts) return <Text style={styles.empty}>No attendance data available</Text>;
        const c = attData.charts;
        return (
            <>
                {/* Daily Trend */}
                {c.daily_trend?.labels?.length > 1 && (
                    <GlassCard style={styles.chartCard}>
                        <Text style={styles.chartTitle}>📈 Daily Attendance Trend</Text>
                        <LineChart
                            data={c.daily_trend.labels.map((l, i) => ({
                                label: l?.slice(5) || '', value: c.daily_trend.datasets?.[0]?.data?.[i] || 0,
                            }))}
                            height={140} lineColor="#667EEA" fillColor="#667EEA15" showDots
                        />
                    </GlassCard>
                )}

                {/* Branch Comparison */}
                {c.branch_comparison?.labels?.length > 0 && (
                    <GlassCard style={styles.chartCard}>
                        <Text style={styles.chartTitle}>🏛️ Branch-wise Attendance %</Text>
                        <BarChart
                            data={c.branch_comparison.labels.map((l, i) => ({
                                label: l, value: c.branch_comparison.datasets?.[0]?.data?.[i] || 0,
                                color: CHART_COLORS[i % 8],
                            }))}
                            height={160} showValues
                        />
                    </GlassCard>
                )}

                {/* Day of Week */}
                {c.day_of_week?.labels?.length > 0 && (
                    <GlassCard style={styles.chartCard}>
                        <Text style={styles.chartTitle}>📅 Day-of-Week Distribution</Text>
                        <BarChart
                            data={c.day_of_week.labels.map((l, i) => ({
                                label: l, value: c.day_of_week.datasets?.[0]?.data?.[i] || 0,
                                color: CHART_COLORS[i % 8],
                            }))}
                            height={140} showValues
                        />
                    </GlassCard>
                )}

                {/* Section Heatmap */}
                {c.section_heatmap?.length > 0 && (
                    <GlassCard style={styles.chartCard}>
                        <Text style={styles.chartTitle}>🗺️ Section-wise Breakdown</Text>
                        {c.section_heatmap.map((item, i) => (
                            <View key={i} style={styles.heatRow}>
                                <Text style={styles.heatLabel}>{item.year} - Sec {item.section}</Text>
                                <View style={styles.heatBar}>
                                    <View style={[styles.heatFill, {
                                        width: `${Math.min(100, (item.attendance / Math.max(...c.section_heatmap.map(h => h.attendance), 1)) * 100)}%`,
                                        backgroundColor: CHART_COLORS[i % 8],
                                    }]} />
                                </View>
                                <Text style={[styles.heatVal, { color: CHART_COLORS[i % 8] }]}>{item.attendance}</Text>
                            </View>
                        ))}
                    </GlassCard>
                )}
            </>
        );
    };

    // ─── MARKS TAB ───
    const renderMarks = () => {
        if (!marksData?.charts) return <Text style={styles.empty}>No marks data available</Text>;
        const c = marksData.charts;
        return (
            <>
                {/* Subject Averages */}
                {c.subject_averages?.labels?.length > 0 && (
                    <GlassCard style={styles.chartCard}>
                        <Text style={styles.chartTitle}>📚 Subject-wise Averages</Text>
                        <BarChart
                            data={c.subject_averages.labels.map((l, i) => ({
                                label: l?.substring(0, 6) || '', value: c.subject_averages.datasets?.[0]?.data?.[i] || 0,
                                color: CHART_COLORS[i % 8],
                            }))}
                            height={160} showValues
                        />
                    </GlassCard>
                )}

                {/* Grade Distribution */}
                {c.grade_distribution?.labels?.length > 0 && (
                    <GlassCard style={styles.chartCard}>
                        <Text style={styles.chartTitle}>📊 Grade Distribution</Text>
                        <PieChart
                            data={c.grade_distribution.labels.map((l, i) => ({
                                label: l, value: c.grade_distribution.datasets?.[0]?.data?.[i] || 0,
                                color: CHART_COLORS[i % 8],
                            }))}
                            size={150}
                        />
                    </GlassCard>
                )}

                {/* Mid1 vs Mid2 */}
                {c.mid1_vs_mid2?.labels?.length > 0 && (
                    <GlassCard style={styles.chartCard}>
                        <Text style={styles.chartTitle}>🔄 Mid 1 vs Mid 2</Text>
                        <BarChart
                            data={c.mid1_vs_mid2.labels.map((l, i) => ({
                                label: l?.substring(0, 6) || '',
                                value: c.mid1_vs_mid2.datasets?.[0]?.data?.[i] || 0,
                                color: '#667EEA',
                            }))}
                            height={140} showValues
                        />
                        <Text style={styles.legendSmall}>● Mid 1 (shown)  ○ Mid 2 (compare below)</Text>
                        <BarChart
                            data={c.mid1_vs_mid2.labels.map((l, i) => ({
                                label: l?.substring(0, 6) || '',
                                value: c.mid1_vs_mid2.datasets?.[1]?.data?.[i] || 0,
                                color: '#38EF7D',
                            }))}
                            height={120} showValues
                        />
                    </GlassCard>
                )}

                {/* Top Performers */}
                {marksData.top_performers?.length > 0 && (
                    <GlassCard style={styles.chartCard}>
                        <Text style={styles.chartTitle}>🏆 Top Performers</Text>
                        {marksData.top_performers.slice(0, 5).map((p, i) => (
                            <View key={i} style={styles.performerRow}>
                                <View style={[styles.rankBadge, { backgroundColor: i < 3 ? '#F2994A' : '#5A6B85' }]}>
                                    <Text style={styles.rankText}>#{i + 1}</Text>
                                </View>
                                <Text style={styles.performerName}>{p.name}</Text>
                                <Text style={styles.performerScore}>{p.avg_marks}</Text>
                            </View>
                        ))}
                    </GlassCard>
                )}
            </>
        );
    };

    // ─── LEAVES TAB ───
    const renderLeaves = () => {
        if (!leavesData) return <Text style={styles.empty}>No leaves data available</Text>;
        const c = leavesData.charts || {};
        const summary = leavesData.summary || {};
        return (
            <>
                {/* Summary Pills */}
                <View style={styles.summaryRow}>
                    {[
                        { label: 'Total', value: summary.total || 0, color: '#667EEA' },
                        { label: 'Pending', value: summary.pending || 0, color: '#F2994A' },
                        { label: 'Approved', value: summary.approved || 0, color: '#38EF7D' },
                        { label: 'Rejected', value: summary.rejected || 0, color: '#EB3349' },
                    ].map((s, i) => (
                        <View key={i} style={[styles.summaryPill, { borderColor: s.color + '30' }]}>
                            <Text style={[styles.summaryVal, { color: s.color }]}>{s.value}</Text>
                            <Text style={styles.summaryLbl}>{s.label}</Text>
                        </View>
                    ))}
                </View>

                {/* Status Pie */}
                {c.status_breakdown?.labels?.length > 0 && (
                    <GlassCard style={styles.chartCard}>
                        <Text style={styles.chartTitle}>📊 Status Breakdown</Text>
                        <PieChart
                            data={c.status_breakdown.labels.map((l, i) => ({
                                label: l, value: c.status_breakdown.datasets?.[0]?.data?.[i] || 0,
                                color: ['#F2994A', '#38EF7D', '#EB3349'][i] || CHART_COLORS[i],
                            }))}
                            size={150}
                        />
                    </GlassCard>
                )}

                {/* Monthly Trend */}
                {c.monthly_trend?.labels?.length > 1 && (
                    <GlassCard style={styles.chartCard}>
                        <Text style={styles.chartTitle}>📈 Monthly Trend</Text>
                        <LineChart
                            data={c.monthly_trend.labels.map((l, i) => ({
                                label: l?.slice(5) || '', value: c.monthly_trend.datasets?.[0]?.data?.[i] || 0,
                            }))}
                            height={140} lineColor="#F2994A" fillColor="#F2994A15" showDots
                        />
                    </GlassCard>
                )}

                {/* Branch Distribution */}
                {c.branch_distribution?.labels?.length > 0 && (
                    <GlassCard style={styles.chartCard}>
                        <Text style={styles.chartTitle}>🏛️ Branch-wise Leaves</Text>
                        <BarChart
                            data={c.branch_distribution.labels.map((l, i) => ({
                                label: l, value: c.branch_distribution.datasets?.[0]?.data?.[i] || 0,
                                color: CHART_COLORS[i % 8],
                            }))}
                            height={140} showValues horizontal
                        />
                    </GlassCard>
                )}

                {/* Batch Admin Stats */}
                {leavesData.batch_admin_stats?.length > 0 && (
                    <GlassCard style={styles.chartCard}>
                        <Text style={styles.chartTitle}>👨‍💼 Batch Admin Processing</Text>
                        {leavesData.batch_admin_stats.map((a, i) => (
                            <View key={i} style={styles.adminRow}>
                                <Text style={styles.adminName}>{a.admin}</Text>
                                <View style={styles.adminCounts}>
                                    <Text style={[styles.adminBadge, { backgroundColor: '#38EF7D20', color: '#38EF7D' }]}>✓ {a.approved}</Text>
                                    <Text style={[styles.adminBadge, { backgroundColor: '#EB334920', color: '#EB3349' }]}>✕ {a.rejected}</Text>
                                </View>
                            </View>
                        ))}
                    </GlassCard>
                )}
            </>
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

            {/* Header */}
            <LinearGradient colors={SA.gradient} style={styles.headerGrad}>
                <SafeAreaView>
                    <Text style={styles.headerTitle}>📊 Analytics</Text>
                </SafeAreaView>
            </LinearGradient>

            {/* Tabs */}
            <View style={styles.tabBar}>
                {TABS.map((t, i) => renderTab(t, i))}
            </View>

            {/* Filter Bar */}
            <View style={styles.filterRow}>
                <TouchableOpacity
                    style={[styles.filterPill, selectedBranch && styles.filterPillActive]}
                    onPress={() => setFilterDropdown(filterDropdown === 'branch' ? null : 'branch')}
                >
                    <Text style={[styles.filterPillText, selectedBranch && styles.filterPillTextActive]}>
                        {selectedBranch?.name || 'All Branches'} ▾
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.filterPill, selectedYear && styles.filterPillActive]}
                    onPress={() => setFilterDropdown(filterDropdown === 'year' ? null : 'year')}
                >
                    <Text style={[styles.filterPillText, selectedYear && styles.filterPillTextActive]}>
                        {selectedYear || 'All Years'} ▾
                    </Text>
                </TouchableOpacity>
                {(selectedBranch || selectedYear) && (
                    <TouchableOpacity
                        onPress={() => { setSelectedBranch(null); setSelectedYear(null); setLoading(true); }}
                        style={styles.clearBtn}
                    >
                        <Text style={styles.clearText}>✕</Text>
                    </TouchableOpacity>
                )}
            </View>

            {/* Content */}
            <ScrollView
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={SA.accent} colors={[SA.accent]} />}
            >
                {activeTab === 0 && renderAttendance()}
                {activeTab === 1 && renderMarks()}
                {activeTab === 2 && renderLeaves()}
                <View style={{ height: 30 }} />
            </ScrollView>

            {/* Filter Dropdowns */}
            {filterDropdown === 'branch' && (
                <View style={styles.ddOverlay}>
                    <TouchableOpacity style={styles.ddBackdrop} onPress={() => setFilterDropdown(null)} />
                    <View style={styles.ddMenu}>
                        <TouchableOpacity style={styles.ddItem} onPress={() => { setSelectedBranch(null); setFilterDropdown(null); setLoading(true); }}>
                            <Text style={styles.ddItemText}>All Branches</Text>
                        </TouchableOpacity>
                        {branches.map((b, i) => (
                            <TouchableOpacity key={i} style={styles.ddItem} onPress={() => { setSelectedBranch(b); setFilterDropdown(null); setLoading(true); }}>
                                <Text style={styles.ddItemText}>{b.name || b.code}</Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </View>
            )}
            {filterDropdown === 'year' && (
                <View style={styles.ddOverlay}>
                    <TouchableOpacity style={styles.ddBackdrop} onPress={() => setFilterDropdown(null)} />
                    <View style={styles.ddMenu}>
                        <TouchableOpacity style={styles.ddItem} onPress={() => { setSelectedYear(null); setFilterDropdown(null); setLoading(true); }}>
                            <Text style={styles.ddItemText}>All Years</Text>
                        </TouchableOpacity>
                        {YEARS.map((y, i) => (
                            <TouchableOpacity key={i} style={styles.ddItem} onPress={() => { setSelectedYear(y.value); setFilterDropdown(null); setLoading(true); }}>
                                <Text style={styles.ddItemText}>{y.label}</Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </View>
            )}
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
    tabText: { fontSize: 13, fontWeight: '600', color: '#5A6B85' },
    tabTextActive: { color: SA.accent },

    scrollContent: { paddingHorizontal: spacing.lg, paddingTop: 12 },
    chartCard: { marginBottom: 14, paddingVertical: 18, paddingHorizontal: 14 },
    chartTitle: { fontSize: 14, fontWeight: '700', color: '#EAEEF6', marginBottom: 14 },
    empty: { color: '#5A6B85', textAlign: 'center', marginTop: 40, fontSize: 14 },

    // Heatmap
    heatRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
    heatLabel: { width: 80, fontSize: 11, color: '#8B9DC3', fontWeight: '500' },
    heatBar: { flex: 1, height: 10, backgroundColor: 'rgba(255,255,255,0.04)', borderRadius: 5, overflow: 'hidden', marginHorizontal: 8 },
    heatFill: { height: '100%', borderRadius: 5 },
    heatVal: { width: 35, fontSize: 11, fontWeight: '700', textAlign: 'right' },

    // Marks
    legendSmall: { fontSize: 10, color: '#5A6B85', marginVertical: 8, textAlign: 'center' },
    performerRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.04)' },
    rankBadge: { width: 28, height: 28, borderRadius: 14, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
    rankText: { fontSize: 11, fontWeight: '800', color: '#FFF' },
    performerName: { flex: 1, fontSize: 14, color: '#EAEEF6', fontWeight: '500' },
    performerScore: { fontSize: 16, fontWeight: '800', color: '#667EEA' },

    // Summary
    summaryRow: { flexDirection: 'row', marginBottom: 12 },
    summaryPill: {
        flex: 1, alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.03)',
        borderRadius: 14, paddingVertical: 12, marginHorizontal: 3,
        borderWidth: 1,
    },
    summaryVal: { fontSize: 22, fontWeight: '800' },
    summaryLbl: { fontSize: 10, color: '#5A6B85', fontWeight: '600', marginTop: 2 },

    // Admin Stats
    adminRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.04)' },
    adminName: { flex: 1, fontSize: 13, color: '#EAEEF6', fontWeight: '500' },
    adminCounts: { flexDirection: 'row' },
    adminBadge: { fontSize: 11, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, marginLeft: 6, overflow: 'hidden' },

    // Filters
    filterRow: {
        flexDirection: 'row', alignItems: 'center',
        paddingHorizontal: spacing.lg, paddingVertical: 8,
        backgroundColor: 'rgba(6, 11, 24, 0.95)',
    },
    filterPill: {
        flexDirection: 'row', alignItems: 'center',
        backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 12,
        paddingHorizontal: 12, paddingVertical: 7, marginRight: 8,
        borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)',
    },
    filterPillActive: { borderColor: SA.accent + '40', backgroundColor: SA.accent + '12' },
    filterPillText: { fontSize: 12, color: '#8B9DC3', fontWeight: '600' },
    filterPillTextActive: { color: SA.accent },
    clearBtn: {
        backgroundColor: SA.accent + '15', borderRadius: 10,
        paddingHorizontal: 10, paddingVertical: 6,
    },
    clearText: { fontSize: 11, color: SA.accent, fontWeight: '600' },

    // Dropdown
    ddOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 999 },
    ddBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.5)' },
    ddMenu: {
        position: 'absolute', top: 180, left: spacing.lg, right: spacing.lg,
        backgroundColor: '#1a1f35', borderRadius: 16, padding: 8,
        borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
    },
    ddItem: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: 10 },
    ddItemText: { color: '#EAEEF6', fontSize: 14, fontWeight: '500' },
});

export default SAAnalyticsScreen;
