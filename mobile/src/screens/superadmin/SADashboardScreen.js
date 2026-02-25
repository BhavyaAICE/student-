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
import { Ionicons, FontAwesome5 } from '@expo/vector-icons';
import { colors, spacing, borderRadius, shadows } from '../../styles/theme';
import { getSuperAdminDashboard, getSABranches } from '../../services/api';
import { BarChart, LineChart, PieChart, ProgressRing } from '../../components/charts/Charts';

const { width } = Dimensions.get('window');

// ─── Premium Dark Theme Palette (Unified System) ───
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

// ─── Shared Components ───

const SectionLabel = ({ text, color = C.whiteSubtle }) => (
    <View style={styles.sectionLabel}>
        <View style={styles.sectionLabelLine} />
        <Text style={[styles.sectionLabelText, { color }]}>{text.toUpperCase()}</Text>
        <View style={styles.sectionLabelLine} />
    </View>
);

const FilterPill = ({ label, value, onPress, active }) => (
    <TouchableOpacity
        style={[fStyles.pill, active && fStyles.pillActive]}
        onPress={onPress}
        activeOpacity={0.7}
    >
        <Text style={[fStyles.pillText, active && fStyles.pillTextActive]}>
            {value || label}
        </Text>
        <Ionicons name="chevron-down" size={12} color={active ? C.steelLight : C.whiteSubtle} />
    </TouchableOpacity>
);

const KpiCard = ({ iconName, label, value, subtext, color }) => (
    <View style={kpiStyles.card}>
        <View style={kpiStyles.topRow}>
            <View style={[kpiStyles.iconBox, { backgroundColor: `${color}15`, borderColor: `${color}30` }]}>
                <FontAwesome5 name={iconName} size={14} color={color} />
            </View>
            <Text style={kpiStyles.value} numberOfLines={1}>{value}</Text>
        </View>
        <Text style={kpiStyles.label}>{label}</Text>
        {subtext ? <Text style={kpiStyles.subtext}>{subtext}</Text> : null}
    </View>
);

const FilterDropdown = ({ visible, options, onSelect, onClose }) => {
    if (!visible) return null;
    return (
        <View style={ddStyles.overlay}>
            <TouchableOpacity style={ddStyles.backdrop} onPress={onClose} />
            <View style={ddStyles.menu}>
                <TouchableOpacity style={ddStyles.item} onPress={() => onSelect(null)}>
                    <Text style={ddStyles.itemText}>All</Text>
                </TouchableOpacity>
                {options.map((opt, i) => (
                    <TouchableOpacity key={i} style={[ddStyles.item, i !== options.length -1 && ddStyles.itemBorder]} onPress={() => onSelect(opt)}>
                        <Text style={ddStyles.itemText}>{opt.label || opt.name || opt}</Text>
                    </TouchableOpacity>
                ))}
            </View>
        </View>
    );
};

// ═══════════════════════════════════════════
// MAIN DASHBOARD
// ═══════════════════════════════════════════
const SADashboardScreen = ({ navigation }) => {
    const [data, setData] = useState(null);
    const [branches, setBranches] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    // Filters state
    const [selectedBranch, setSelectedBranch] = useState(null);
    const [selectedYear, setSelectedYear] = useState(null);
    const [filterDropdown, setFilterDropdown] = useState(null); // 'branch'|'year'|null

    // Animations
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(30)).current;

    const loadData = async () => {
        try {
            const filters = {};
            if (selectedBranch) filters.branch_id = selectedBranch.id;
            if (selectedYear) filters.study_year = selectedYear;

            const [dashRes, branchRes] = await Promise.all([
                getSuperAdminDashboard(filters),
                branches.length === 0 ? getSABranches() : Promise.resolve(null),
            ]);

            setData(dashRes);
            if (branchRes && Array.isArray(branchRes)) setBranches(branchRes);
            else if (branchRes?.branches) setBranches(branchRes.branches);
        } catch (error) {
            console.error('Dashboard load error:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useFocusEffect(
        useCallback(() => {
            loadData();
            Animated.parallel([
                Animated.timing(fadeAnim, { toValue: 1, duration: 700, useNativeDriver: true }),
                Animated.spring(slideAnim, { toValue: 0, friction: 8, useNativeDriver: true }),
            ]).start();
        }, [selectedBranch, selectedYear])
    );

    const onRefresh = () => { setRefreshing(true); loadData(); };
    const handleLogout = () => navigation.replace('PortalSelect');

    const kpis = data?.kpis || {};
    const charts = data?.charts || {};

    const years = [
        { label: '1st Year', value: '1st Year' },
        { label: '2nd Year', value: '2nd Year' },
        { label: '3rd Year', value: '3rd Year' },
        { label: '4th Year', value: '4th Year' },
    ];

    const quickActions = [
        { id: 'SAAnalytics', iconName: 'chart-pie', title: 'Analytics', subtitle: 'Charts & insights', color: C.purple },
        { id: 'SADataLogs', iconName: 'clipboard-list', title: 'Data Logs', subtitle: 'Records & exports', color: C.green },
        { id: 'SAActivity', iconName: 'bolt', title: 'Activity', subtitle: 'Recent actions', color: C.amber },
        { id: 'ManageBranches', iconName: 'building', title: 'Branches', subtitle: 'Department mgmt', color: C.pink },
        { id: 'BranchAllocation', iconName: 'sync-alt', title: 'Rollover', subtitle: 'Transfer students', color: C.blue },
    ];

    if (loading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={C.steelLight} />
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
                            <Text style={styles.avatarText}>SA</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.greeting}>System Admin,</Text>
                            <Text style={styles.headerTitle} numberOfLines={1}>Control Center</Text>
                            <View style={styles.badgeRow}>
                                <View style={styles.adminDot} />
                                <Text style={styles.badgeText}>Master Privilege</Text>
                            </View>
                        </View>
                    </View>
                    
                    <View style={styles.headerActions}>
                        <TouchableOpacity style={styles.iconButton} onPress={loadData}>
                            <Ionicons name="refresh" size={18} color={C.whiteMuted} />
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
                            <Text style={[styles.statValue, { color: C.white }]}>{kpis.total_students || 0}</Text>
                            <Text style={styles.statLabel}>Students</Text>
                        </View>
                        <View style={styles.statDivider} />
                        <View style={styles.statItem}>
                            <Text style={[styles.statValue, { color: C.white }]}>{kpis.total_teachers || 0}</Text>
                            <Text style={styles.statLabel}>Faculty</Text>
                        </View>
                        <View style={styles.statDivider} />
                        <View style={styles.statItem}>
                            <Text style={[styles.statValue, { color: (kpis.attendance_rate || 0) >= 75 ? C.green : C.red }]}>
                                {kpis.attendance_rate || 0}%
                            </Text>
                            <Text style={styles.statLabel}>Attendance</Text>
                        </View>
                        <View style={styles.statDivider} />
                        <View style={styles.statItem}>
                            <Text style={[styles.statValue, { color: C.white }]}>{kpis.total_branches || 0}</Text>
                            <Text style={styles.statLabel}>Branches</Text>
                        </View>
                        <View style={styles.statDivider} />
                        <View style={styles.statItem}>
                            <Text style={[styles.statValue, { color: C.steelLight }]}>{kpis.today_classes || 0}</Text>
                            <Text style={styles.statLabel}>Today's Classes</Text>
                        </View>
                    </ScrollView>
                </View>

                <Animated.ScrollView
                    style={[styles.scrollView, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}
                    contentContainerStyle={styles.scrollContent}
                    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.steelLight} />}
                    showsVerticalScrollIndicator={false}
                >
                    {/* ─── FILTER BAR ─── */}
                    <View style={styles.filterRow}>
                        <FilterPill
                            label="All Branches"
                            value={selectedBranch?.code || selectedBranch?.name}
                            active={!!selectedBranch}
                            onPress={() => setFilterDropdown(filterDropdown === 'branch' ? null : 'branch')}
                        />
                        <FilterPill
                            label="All Years"
                            value={selectedYear}
                            active={!!selectedYear}
                            onPress={() => setFilterDropdown(filterDropdown === 'year' ? null : 'year')}
                        />
                        {(selectedBranch || selectedYear) && (
                            <TouchableOpacity onPress={() => { setSelectedBranch(null); setSelectedYear(null); }} style={styles.clearBtn}>
                                <Ionicons name="close-circle" size={14} color={C.red} />
                                <Text style={styles.clearText}>Clear</Text>
                            </TouchableOpacity>
                        )}
                    </View>

                    {/* ─── KPI CARDS ─── */}
                    <View style={styles.section}>
                        <SectionLabel text="Critical Metrics" />
                        <View style={styles.kpiGrid}>
                            <KpiCard iconName="user-graduate" label="Total Students" value={kpis.total_students || 0} color={C.blue} />
                            <KpiCard iconName="chalkboard-teacher" label="Today's Classes" value={kpis.today_classes || 0} color={C.steelLight} />
                            <KpiCard iconName="clock" label="Pending Leaves" value={kpis.pending_leaves || 0} color={C.amber} />
                            <KpiCard iconName="check-circle" label="Approved Leaves" value={kpis.approved_leaves || 0} color={C.green} />
                            <KpiCard iconName="times-circle" label="Rejected Leaves" value={kpis.rejected_leaves || 0} color={C.pink} />
                            <KpiCard iconName="exclamation-triangle" label="Debarred" value={kpis.debarred_students || 0} subtext="Below 75%" color={C.red} />
                        </View>
                    </View>

                    {/* ─── QUICK NAVIGATION (Modules) ─── */}
                    <View style={styles.section}>
                        <SectionLabel text="Control Modules" />
                        <View style={styles.gridContainer}>
                            {quickActions.map((item, index) => (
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

                    {/* ─── CHARTS ─── */}
                    <View style={styles.section}>
                        <SectionLabel text="Analytics Overview" />

                        {/* Attendance Ring */}
                        <View style={styles.chartWrapper}>
                            <Text style={styles.chartTitle}>Global Attendance Rate</Text>
                            <View style={{ alignItems: 'center', marginTop: 10 }}>
                                <ProgressRing
                                    percentage={kpis.attendance_rate || 0}
                                    size={140}
                                    strokeWidth={14}
                                    color={(kpis.attendance_rate || 0) >= 75 ? C.green : C.red}
                                    label="Overall"
                                />
                            </View>
                        </View>

                        {/* 7-Day Trend */}
                        {charts.attendance_trend_7d?.labels?.length > 1 && (
                            <View style={styles.chartWrapper}>
                                <Text style={styles.chartTitle}>7-Day Attendance Trend</Text>
                                <LineChart
                                    data={charts.attendance_trend_7d.labels.map((label, i) => ({
                                        label: label?.slice(5) || '',
                                        value: charts.attendance_trend_7d.datasets?.[0]?.data?.[i] || 0,
                                    }))}
                                    height={160}
                                    lineColor={C.blue}
                                    fillColor={`${C.blue}20`}
                                    showDots
                                />
                            </View>
                        )}

                        {/* Branch Distribution */}
                        {charts.branch_distribution?.labels?.length > 0 && (
                            <View style={styles.chartWrapper}>
                                <Text style={styles.chartTitle}>Branch Distribution</Text>
                                <BarChart
                                    data={charts.branch_distribution.labels.map((label, i) => ({
                                        label,
                                        value: charts.branch_distribution.datasets?.[0]?.data?.[i] || 0,
                                        color: [C.blue, C.green, C.amber, C.red, C.purple, C.pink, C.steelLight][i % 7],
                                    }))}
                                    height={180}
                                    showValues
                                />
                            </View>
                        )}

                        {/* Year Distribution */}
                        {charts.year_distribution?.labels?.length > 0 && (
                            <View style={styles.chartWrapper}>
                                <Text style={styles.chartTitle}>Year-wise Breakdown</Text>
                                <PieChart
                                    data={charts.year_distribution.labels.map((label, i) => ({
                                        label: `${label}`,
                                        value: charts.year_distribution.datasets?.[0]?.data?.[i] || 0,
                                        color: [C.purple, C.blue, C.green, C.amber][i % 4],
                                    }))}
                                    size={160}
                                />
                            </View>
                        )}
                    </View>

                    <View style={{ height: 100 }} />
                </Animated.ScrollView>
            </SafeAreaView>

            {/* ─── FILTER DROPDOWN OVERLAYS ─── */}
            <FilterDropdown
                visible={filterDropdown === 'branch'}
                options={branches.map(b => ({ ...b, label: b.name || b.code }))}
                onSelect={(opt) => { setSelectedBranch(opt); setFilterDropdown(null); }}
                onClose={() => setFilterDropdown(null)}
            />
            <FilterDropdown
                visible={filterDropdown === 'year'}
                options={years}
                onSelect={(opt) => { setSelectedYear(opt?.value || null); setFilterDropdown(null); }}
                onClose={() => setFilterDropdown(null)}
            />
        </View>
    );
};

// ─── Styles ───
const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: C.navyDeep },
    container: { flex: 1 },
    loadingContainer: { flex: 1, backgroundColor: C.navyDeep, justifyContent: 'center', alignItems: 'center' },
    topAccent: { height: 2.5, backgroundColor: C.red, opacity: 0.8 }, // Kept a red accent for Super Admin power level
    
    // Header Profile
    header: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start',
        paddingHorizontal: 20, paddingTop: 16, paddingBottom: 20, backgroundColor: 'rgba(6, 14, 26, 0.95)',
        borderBottomWidth: 1, borderBottomColor: C.navyBorder,
    },
    headerProfile: { flexDirection: 'row', alignItems: 'center', flex: 1, paddingRight: 10 },
    avatar: {
        width: 48, height: 48, borderRadius: 14,
        backgroundColor: `${C.red}15`, borderWidth: 1, borderColor: C.red,
        justifyContent: 'center', alignItems: 'center', marginRight: 14,
    },
    avatarText: { color: C.red, fontSize: 18, fontWeight: '900' },
    greeting: { color: C.whiteSubtle, fontSize: 11, fontWeight: '500', marginBottom: 2, letterSpacing: 0.5 },
    headerTitle: { color: C.white, fontSize: 20, fontWeight: '800', letterSpacing: -0.2 },
    badgeRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
    adminDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.red, marginRight: 6, shadowColor: C.red, shadowOpacity: 0.8, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
    badgeText: { color: C.red, fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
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

    // Scroll
    scrollView: { flex: 1 },
    scrollContent: { paddingTop: 16 },
    
    // Filters
    filterRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, marginBottom: 8 },
    clearBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: `${C.red}15`, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1, borderColor: `${C.red}30` },
    clearText: { color: C.red, fontSize: 11, fontWeight: '700', marginLeft: 4 },

    // Sections
    section: { paddingHorizontal: 20, marginBottom: 24 },
    sectionLabel: { flexDirection: 'row', alignItems: 'center', marginTop: 8, marginBottom: 16 },
    sectionLabelLine: { flex: 1, height: 1, backgroundColor: C.navyBorder },
    sectionLabelText: { fontSize: 9, fontWeight: '700', letterSpacing: 3, marginHorizontal: 14 },

    // Grid System (Navigation Modules)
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
    menuTitle: { color: C.white, fontSize: 11, fontWeight: '700', textAlign: 'center' },
    menuSubtitle: { color: C.whiteSubtle, fontSize: 9, textAlign: 'center', marginTop: 4 },

    // KPI Grid
    kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
    
    // Chart Wrapper
    chartWrapper: {
        backgroundColor: C.navyCard,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: C.navyBorder,
        padding: 16,
        marginBottom: 16,
    },
    chartTitle: {
        color: C.whiteMuted,
        fontSize: 13,
        fontWeight: '700',
        marginBottom: 16,
        letterSpacing: 0.5,
    },
});

const fStyles = StyleSheet.create({
    pill: {
        flexDirection: 'row', alignItems: 'center',
        backgroundColor: C.navyCard, borderRadius: 10,
        paddingHorizontal: 12, paddingVertical: 8,
        marginRight: 8, borderWidth: 1, borderColor: C.navyBorder,
    },
    pillActive: { borderColor: C.steelLight, backgroundColor: `${C.steelLight}15` },
    pillText: { fontSize: 12, color: C.whiteSubtle, fontWeight: '600', marginRight: 6 },
    pillTextActive: { color: C.steelLight },
});

const kpiStyles = StyleSheet.create({
    card: {
        width: (width - 40 - 12) / 2, // 40=padding, 12=gap
        backgroundColor: C.navyCard,
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: C.navyBorder,
    },
    topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
    iconBox: { width: 34, height: 34, borderRadius: 10, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
    value: { flex: 1, fontSize: 24, fontWeight: '800', color: C.white, textAlign: 'right', marginLeft: 10 },
    label: { fontSize: 11, color: C.whiteMuted, fontWeight: '600', letterSpacing: 0.3 },
    subtext: { fontSize: 9, color: C.whiteSubtle, marginTop: 4, fontStyle: 'italic' },
});

const ddStyles = StyleSheet.create({
    overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 999 },
    backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.6)' },
    menu: {
        position: 'absolute', top: 160, left: 20, right: 20,
        backgroundColor: C.navyPrimary, borderRadius: 16, padding: 8,
        borderWidth: 1, borderColor: C.navyBorder,
        shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.5, shadowRadius: 15, elevation: 10,
    },
    item: { paddingVertical: 14, paddingHorizontal: 16 },
    itemBorder: { borderBottomWidth: 1, borderBottomColor: C.navyBorder },
    itemText: { color: C.white, fontSize: 14, fontWeight: '600' },
});

export default SADashboardScreen;