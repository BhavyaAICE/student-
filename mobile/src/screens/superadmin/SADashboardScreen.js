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
import { colors, spacing, borderRadius, shadows } from '../../styles/theme';
import { getSuperAdminDashboard, getSABranches } from '../../services/api';
import { BarChart, LineChart, PieChart, ProgressRing } from '../../components/charts/Charts';
import { GlassCard } from '../../components/Cards';

const { width } = Dimensions.get('window');
const SA = { accent: '#EB3349', gradient: ['#EB3349', '#F45C43'] };

// ─── Filter Pill ───
const FilterPill = ({ label, value, onPress, active }) => (
    <TouchableOpacity
        style={[fStyles.pill, active && fStyles.pillActive]}
        onPress={onPress}
        activeOpacity={0.7}
    >
        <Text style={[fStyles.pillText, active && fStyles.pillTextActive]}>
            {value || label}
        </Text>
        <Text style={fStyles.pillChevron}>▾</Text>
    </TouchableOpacity>
);

const fStyles = StyleSheet.create({
    pill: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(255,255,255,0.05)',
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 7,
        marginRight: 8,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.06)',
    },
    pillActive: { borderColor: SA.accent + '40', backgroundColor: SA.accent + '12' },
    pillText: { fontSize: 12, color: '#8B9DC3', fontWeight: '600', marginRight: 4 },
    pillTextActive: { color: SA.accent },
    pillChevron: { fontSize: 8, color: '#5A6B85' },
});

// ─── KPI Card ───
const KpiCard = ({ icon, label, value, subtext, gradient }) => (
    <View style={kpiStyles.card}>
        <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={kpiStyles.iconBg}>
            <Text style={kpiStyles.icon}>{icon}</Text>
        </LinearGradient>
        <Text style={kpiStyles.value}>{value}</Text>
        <Text style={kpiStyles.label}>{label}</Text>
        {subtext ? <Text style={kpiStyles.subtext}>{subtext}</Text> : null}
    </View>
);

const kpiStyles = StyleSheet.create({
    card: {
        width: (width - spacing.lg * 2 - 12) / 2,
        backgroundColor: 'rgba(26, 31, 53, 0.6)',
        borderRadius: 18,
        padding: 16,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.06)',
    },
    iconBg: {
        width: 40, height: 40, borderRadius: 12,
        justifyContent: 'center', alignItems: 'center',
        marginBottom: 12,
    },
    icon: { fontSize: 20 },
    value: { fontSize: 28, fontWeight: '800', color: '#EAEEF6', marginBottom: 2 },
    label: { fontSize: 12, color: '#8B9DC3', fontWeight: '600' },
    subtext: { fontSize: 10, color: '#5A6B85', marginTop: 2 },
});

// ─── Nav Tile ───
const NavTile = ({ icon, title, subtitle, gradient, onPress }) => (
    <TouchableOpacity style={navStyles.tile} onPress={onPress} activeOpacity={0.75}>
        <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={navStyles.tileGrad}>
            <Text style={navStyles.tileIcon}>{icon}</Text>
            <Text style={navStyles.tileTitle}>{title}</Text>
            <Text style={navStyles.tileSub}>{subtitle}</Text>
        </LinearGradient>
    </TouchableOpacity>
);

const navStyles = StyleSheet.create({
    tile: {
        width: (width - spacing.lg * 2 - 12) / 2,
        borderRadius: 18,
        overflow: 'hidden',
        marginBottom: 12,
        ...shadows.md,
    },
    tileGrad: { padding: 18, minHeight: 110 },
    tileIcon: { fontSize: 28, marginBottom: 8 },
    tileTitle: { fontSize: 15, fontWeight: '700', color: '#FFF', marginBottom: 2 },
    tileSub: { fontSize: 11, color: 'rgba(255,255,255,0.7)' },
});

// ─── Filter Modal ───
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
                    <TouchableOpacity key={i} style={ddStyles.item} onPress={() => onSelect(opt)}>
                        <Text style={ddStyles.itemText}>{opt.label || opt.name || opt}</Text>
                    </TouchableOpacity>
                ))}
            </View>
        </View>
    );
};

const ddStyles = StyleSheet.create({
    overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 999 },
    backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.5)' },
    menu: {
        position: 'absolute', top: 160, left: spacing.lg, right: spacing.lg,
        backgroundColor: '#1a1f35', borderRadius: 16, padding: 8,
        borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
        ...shadows.xl,
    },
    item: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: 10 },
    itemText: { color: '#EAEEF6', fontSize: 14, fontWeight: '500' },
});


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
    const slideAnim = useRef(new Animated.Value(40)).current;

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

    if (loading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={SA.accent} />
                <Text style={styles.loadingText}>Loading dashboard...</Text>
            </View>
        );
    }

    return (
        <View style={styles.root}>
            <StatusBar barStyle="light-content" backgroundColor="#060B18" />
            <LinearGradient colors={['#060B18', '#0D1B2A']} style={StyleSheet.absoluteFillObject} />

            {/* ─── HEADER ─── */}
            <LinearGradient colors={SA.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.headerGrad}>
                <SafeAreaView>
                    <View style={styles.headerRow}>
                        <View>
                            <Text style={styles.headerGreeting}>Super Admin</Text>
                            <Text style={styles.headerTitle}>Dashboard</Text>
                        </View>
                        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
                            <Text style={styles.logoutIcon}>⏻</Text>
                        </TouchableOpacity>
                    </View>

                    {/* Quick KPIs in header */}
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }}>
                        {[
                            { label: 'Students', value: kpis.total_students || 0 },
                            { label: 'Teachers', value: kpis.total_teachers || 0 },
                            { label: 'Attendance', value: `${kpis.attendance_rate || 0}%` },
                            { label: 'Branches', value: kpis.total_branches || 0 },
                            { label: 'Today', value: kpis.today_classes || 0 },
                        ].map((item, i) => (
                            <View key={i} style={styles.headerStat}>
                                <Text style={styles.headerStatVal}>{item.value}</Text>
                                <Text style={styles.headerStatLabel}>{item.label}</Text>
                            </View>
                        ))}
                    </ScrollView>
                </SafeAreaView>
            </LinearGradient>

            {/* ─── MAIN CONTENT ─── */}
            <Animated.ScrollView
                style={[styles.scroll, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}
                contentContainerStyle={styles.scrollContent}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh}
                        tintColor={SA.accent} colors={[SA.accent]}
                    />
                }
                showsVerticalScrollIndicator={false}
            >
                {/* ─── FILTER BAR ─── */}
                <View style={styles.filterRow}>
                    <FilterPill
                        label="All Branches"
                        value={selectedBranch?.name}
                        active={!!selectedBranch}
                        onPress={() => setFilterDropdown(filterDropdown === 'branch' ? null : 'branch')}
                    />
                    <FilterPill
                        label="All Years"
                        value={selectedYear ? selectedYear : null}
                        active={!!selectedYear}
                        onPress={() => setFilterDropdown(filterDropdown === 'year' ? null : 'year')}
                    />
                    {(selectedBranch || selectedYear) && (
                        <TouchableOpacity
                            onPress={() => { setSelectedBranch(null); setSelectedYear(null); }}
                            style={styles.clearBtn}
                        >
                            <Text style={styles.clearText}>✕ Clear</Text>
                        </TouchableOpacity>
                    )}
                </View>

                {/* ─── KPI CARDS ─── */}
                <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>Overview</Text>
                </View>
                <View style={styles.kpiGrid}>
                    <KpiCard icon="🎓" label="Total Students" value={kpis.total_students || 0}
                        gradient={['#667EEA', '#764BA2']} />
                    <KpiCard icon="📅" label="Today's Classes" value={kpis.today_classes || 0}
                        gradient={['#11998E', '#38EF7D']} />
                    <KpiCard icon="📝" label="Pending Leaves" value={kpis.pending_leaves || 0}
                        gradient={['#F2994A', '#F2C94C']} />
                    <KpiCard icon="✅" label="Approved Leaves" value={kpis.approved_leaves || 0}
                        gradient={['#11998E', '#38EF7D']} />
                    <KpiCard icon="❌" label="Rejected Leaves" value={kpis.rejected_leaves || 0}
                        gradient={['#EB3349', '#F45C43']} />
                    <KpiCard icon="⚠️" label="Debarred" value={kpis.debarred_students || 0}
                        subtext="Below 75%"
                        gradient={['#E44D26', '#F16529']} />
                </View>

                {/* ─── ATTENDANCE RATE RING ─── */}
                <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>Attendance Rate</Text>
                </View>
                <GlassCard style={styles.chartCard}>
                    <View style={{ alignItems: 'center' }}>
                        <ProgressRing
                            percentage={kpis.attendance_rate || 0}
                            size={130}
                            strokeWidth={12}
                            color={kpis.attendance_rate >= 75 ? '#38EF7D' : '#EB3349'}
                            label="Overall"
                        />
                    </View>
                </GlassCard>

                {/* ─── BRANCH DISTRIBUTION CHART ─── */}
                {charts.branch_distribution?.labels?.length > 0 && (
                    <>
                        <View style={styles.sectionHeader}>
                            <Text style={styles.sectionTitle}>Branch Distribution</Text>
                        </View>
                        <GlassCard style={styles.chartCard}>
                            <BarChart
                                data={charts.branch_distribution.labels.map((label, i) => ({
                                    label,
                                    value: charts.branch_distribution.datasets?.[0]?.data?.[i] || 0,
                                    color: ['#667EEA', '#11998E', '#F2994A', '#EB3349', '#764BA2', '#38EF7D', '#F45C43', '#F2C94C'][i % 8],
                                }))}
                                height={160}
                                showValues
                            />
                        </GlassCard>
                    </>
                )}

                {/* ─── YEAR DISTRIBUTION PIE ─── */}
                {charts.year_distribution?.labels?.length > 0 && (
                    <>
                        <View style={styles.sectionHeader}>
                            <Text style={styles.sectionTitle}>Year-wise Students</Text>
                        </View>
                        <GlassCard style={styles.chartCard}>
                            <PieChart
                                data={charts.year_distribution.labels.map((label, i) => ({
                                    label: `${label}`,
                                    value: charts.year_distribution.datasets?.[0]?.data?.[i] || 0,
                                    color: ['#667EEA', '#11998E', '#F2994A', '#EB3349'][i % 4],
                                }))}
                                size={150}
                            />
                        </GlassCard>
                    </>
                )}

                {/* ─── 7-DAY TREND ─── */}
                {charts.attendance_trend_7d?.labels?.length > 1 && (
                    <>
                        <View style={styles.sectionHeader}>
                            <Text style={styles.sectionTitle}>7-Day Attendance Trend</Text>
                        </View>
                        <GlassCard style={styles.chartCard}>
                            <LineChart
                                data={charts.attendance_trend_7d.labels.map((label, i) => ({
                                    label: label?.slice(5) || '',
                                    value: charts.attendance_trend_7d.datasets?.[0]?.data?.[i] || 0,
                                }))}
                                height={140}
                                lineColor={SA.accent}
                                fillColor={SA.accent + '15'}
                                showDots
                            />
                        </GlassCard>
                    </>
                )}

                {/* ─── QUICK NAVIGATION ─── */}
                <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>Modules</Text>
                </View>
                <View style={styles.kpiGrid}>
                    <NavTile icon="📊" title="Analytics" subtitle="Charts & insights"
                        gradient={['#667EEA', '#764BA2']}
                        onPress={() => navigation.navigate('SAAnalytics')} />
                    <NavTile icon="📋" title="Data Logs" subtitle="Records & exports"
                        gradient={['#11998E', '#38EF7D']}
                        onPress={() => navigation.navigate('SADataLogs')} />
                    <NavTile icon="⚡" title="Activity" subtitle="Recent actions"
                        gradient={['#F2994A', '#F2C94C']}
                        onPress={() => navigation.navigate('SAActivity')} />
                    <NavTile icon="🏛️" title="Branches" subtitle="Department mgmt"
                        gradient={['#EB3349', '#F45C43']}
                        onPress={() => navigation.navigate('ManageBranches')} />
                    <NavTile icon="🔄" title="Rollover" subtitle="Transfer students"
                        gradient={['#6441A5', '#2a0845']}
                        onPress={() => navigation.navigate('BranchAllocation')} />
                </View>

                <View style={{ height: 30 }} />
            </Animated.ScrollView>

            {/* ─── FILTER DROPDOWN OVERLAYS ─── */}
            {filterDropdown === 'branch' && (
                <FilterDropdown
                    visible
                    options={branches.map(b => ({ ...b, label: b.name || b.code }))}
                    onSelect={(opt) => { setSelectedBranch(opt); setFilterDropdown(null); }}
                    onClose={() => setFilterDropdown(null)}
                />
            )}
            {filterDropdown === 'year' && (
                <FilterDropdown
                    visible
                    options={years.map(y => ({ label: y.label, value: y.value, name: y.label }))}
                    onSelect={(opt) => { setSelectedYear(opt?.value || null); setFilterDropdown(null); }}
                    onClose={() => setFilterDropdown(null)}
                />
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: '#060B18' },
    loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#060B18' },
    loadingText: { color: '#5A6B85', marginTop: 12, fontSize: 14 },

    // Header
    headerGrad: { paddingBottom: 18, paddingHorizontal: spacing.lg },
    headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    headerGreeting: { fontSize: 14, color: 'rgba(255,255,255,0.7)', fontWeight: '500' },
    headerTitle: { fontSize: 26, fontWeight: '800', color: '#FFF', marginTop: -2 },
    logoutBtn: {
        width: 40, height: 40, borderRadius: 20,
        backgroundColor: 'rgba(255,255,255,0.15)', justifyContent: 'center', alignItems: 'center',
    },
    logoutIcon: { fontSize: 18, color: '#FFF' },
    headerStat: {
        alignItems: 'center', marginRight: 20,
        backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 12,
        paddingHorizontal: 14, paddingVertical: 8,
    },
    headerStatVal: { fontSize: 18, fontWeight: '800', color: '#FFF' },
    headerStatLabel: { fontSize: 10, color: 'rgba(255,255,255,0.7)', marginTop: 1, fontWeight: '500' },

    // Scroll
    scroll: { flex: 1 },
    scrollContent: { paddingHorizontal: spacing.lg, paddingTop: 16, paddingBottom: 40 },

    // Filter
    filterRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
    clearBtn: {
        backgroundColor: SA.accent + '15', borderRadius: 10,
        paddingHorizontal: 10, paddingVertical: 6,
    },
    clearText: { fontSize: 11, color: SA.accent, fontWeight: '600' },

    // Sections
    sectionHeader: { marginBottom: 10, marginTop: 8 },
    sectionTitle: { fontSize: 16, fontWeight: '700', color: '#EAEEF6', letterSpacing: 0.2 },

    // Grid
    kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },

    // Chart card
    chartCard: { marginBottom: 16, paddingVertical: 20, paddingHorizontal: 16 },
});

export default SADashboardScreen;
