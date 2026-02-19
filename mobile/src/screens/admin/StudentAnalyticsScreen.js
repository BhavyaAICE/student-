import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    StatusBar,
    SafeAreaView,
    ActivityIndicator,
} from 'react-native';
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import { getStudentAnalytics } from '../../services/api';

const StudentAnalyticsScreen = ({ route, navigation }) => {
    const { studentId, studentName, studentCollegeId } = route.params;
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState(null);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        try {
            const res = await getStudentAnalytics(studentId);
            setData(res);
        } catch (error) {
            console.error('Error loading student analytics:', error);
        } finally {
            setLoading(false);
        }
    };

    const getAttColor = (pct) => {
        if (pct >= 75) return '#22C55E';
        if (pct >= 60) return '#F59E0B';
        return '#EF4444';
    };

    if (loading) {
        return (
            <View style={[styles.container, styles.center]}>
                <ActivityIndicator size="large" color={colors.admin} />
            </View>
        );
    }

    const subjects = data?.subjects || [];
    const overallAtt = data?.overall_attendance || 0;

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor={colors.background} />
            <ScrollView style={styles.scrollView}>
                {/* Header */}
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => navigation.goBack()}>
                        <Text style={styles.backText}>← Back</Text>
                    </TouchableOpacity>
                    <Text style={styles.title}>📊 Student Analytics</Text>
                    <Text style={styles.studentName}>{studentName}</Text>
                    <Text style={styles.studentId}>{studentCollegeId}</Text>
                </View>

                {/* Overall Attendance */}
                <View style={styles.overallCard}>
                    <Text style={styles.overallLabel}>Overall Attendance</Text>
                    <View style={[styles.overallCircle, { borderColor: getAttColor(overallAtt) }]}>
                        <Text style={[styles.overallPct, { color: getAttColor(overallAtt) }]}>
                            {overallAtt}%
                        </Text>
                    </View>
                </View>

                {/* Subject-wise Marks Table */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>📝 Subject-wise Marks</Text>
                    <View style={styles.tableHeader}>
                        <Text style={[styles.tableHeaderText, { flex: 2 }]}>Subject</Text>
                        <Text style={[styles.tableHeaderText, { flex: 1, textAlign: 'center' }]}>Mid 1</Text>
                        <Text style={[styles.tableHeaderText, { flex: 1, textAlign: 'center' }]}>Mid 2</Text>
                    </View>
                    {subjects.map(sub => (
                        <View key={sub.subject_id} style={styles.tableRow}>
                            <View style={{ flex: 2 }}>
                                <Text style={styles.subjectName}>{sub.subject_name}</Text>
                                <Text style={styles.subjectCode}>{sub.subject_code}</Text>
                            </View>
                            <View style={{ flex: 1, alignItems: 'center' }}>
                                <Text style={styles.marksText}>
                                    {sub.mid1_marks !== null ? `${sub.mid1_marks}/${sub.mid1_max}` : '—'}
                                </Text>
                                {sub.mid1_marks !== null && (
                                    <View style={styles.miniBar}>
                                        <View style={[styles.miniBarFill, {
                                            width: `${Math.min((sub.mid1_marks / sub.mid1_max) * 100, 100)}%`,
                                            backgroundColor: (sub.mid1_marks / sub.mid1_max) >= 0.4 ? '#22C55E' : '#EF4444'
                                        }]} />
                                    </View>
                                )}
                            </View>
                            <View style={{ flex: 1, alignItems: 'center' }}>
                                <Text style={styles.marksText}>
                                    {sub.mid2_marks !== null ? `${sub.mid2_marks}/${sub.mid2_max}` : '—'}
                                </Text>
                                {sub.mid2_marks !== null && (
                                    <View style={styles.miniBar}>
                                        <View style={[styles.miniBarFill, {
                                            width: `${Math.min((sub.mid2_marks / sub.mid2_max) * 100, 100)}%`,
                                            backgroundColor: (sub.mid2_marks / sub.mid2_max) >= 0.4 ? '#22C55E' : '#EF4444'
                                        }]} />
                                    </View>
                                )}
                            </View>
                        </View>
                    ))}
                    {subjects.length === 0 && (
                        <Text style={styles.emptyText}>No marks data available</Text>
                    )}
                </View>

                {/* Subject-wise Attendance */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>📅 Subject-wise Attendance</Text>
                    {subjects.map(sub => (
                        <View key={`att-${sub.subject_id}`} style={styles.attRow}>
                            <View style={{ flex: 1, marginRight: spacing.md }}>
                                <Text style={styles.attSubjectName}>{sub.subject_name}</Text>
                                <Text style={styles.attDetail}>
                                    {sub.attended}/{sub.total_classes} classes
                                </Text>
                            </View>
                            <View style={{ flex: 1 }}>
                                <View style={styles.progressBarBg}>
                                    <View style={[styles.progressBarFill, {
                                        width: `${Math.min(sub.attendance_pct, 100)}%`,
                                        backgroundColor: getAttColor(sub.attendance_pct)
                                    }]} />
                                </View>
                                <Text style={[styles.attPct, { color: getAttColor(sub.attendance_pct) }]}>
                                    {sub.attendance_pct}%
                                </Text>
                            </View>
                        </View>
                    ))}
                    {subjects.length === 0 && (
                        <Text style={styles.emptyText}>No attendance data available</Text>
                    )}
                </View>

                <View style={{ height: 40 }} />
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    center: { justifyContent: 'center', alignItems: 'center' },
    scrollView: { flex: 1 },
    header: {
        padding: spacing.lg, paddingTop: spacing.xl,
        backgroundColor: colors.surface,
        borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.1)',
    },
    backText: { color: colors.textSecondary, fontSize: 16, marginBottom: spacing.sm },
    title: { ...typography.h1, marginBottom: spacing.xs },
    studentName: { ...typography.h3, color: colors.text },
    studentId: { ...typography.body, color: colors.textSecondary },
    overallCard: {
        margin: spacing.lg, padding: spacing.lg,
        backgroundColor: colors.card, borderRadius: borderRadius.lg,
        alignItems: 'center', ...shadows.md,
    },
    overallLabel: { ...typography.body, color: colors.textSecondary, marginBottom: spacing.md },
    overallCircle: {
        width: 90, height: 90, borderRadius: 45, borderWidth: 5,
        justifyContent: 'center', alignItems: 'center',
        backgroundColor: colors.backgroundLight,
    },
    overallPct: { fontSize: 22, fontWeight: '800' },
    section: {
        marginHorizontal: spacing.lg, marginBottom: spacing.lg,
        backgroundColor: colors.card, borderRadius: borderRadius.lg,
        padding: spacing.lg, ...shadows.md,
    },
    sectionTitle: { ...typography.h3, marginBottom: spacing.md },
    tableHeader: {
        flexDirection: 'row', paddingBottom: spacing.sm,
        borderBottomWidth: 1, borderBottomColor: colors.surface,
        marginBottom: spacing.sm,
    },
    tableHeaderText: { color: colors.textMuted, fontWeight: '700', fontSize: 12, textTransform: 'uppercase' },
    tableRow: {
        flexDirection: 'row', alignItems: 'center',
        paddingVertical: spacing.sm,
        borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)',
    },
    subjectName: { ...typography.bodyBold, color: colors.text, fontSize: 13 },
    subjectCode: { color: colors.textMuted, fontSize: 11 },
    marksText: { color: colors.text, fontWeight: '600', fontSize: 13 },
    miniBar: {
        width: 50, height: 4, backgroundColor: colors.surface,
        borderRadius: 2, marginTop: 3, overflow: 'hidden',
    },
    miniBarFill: { height: '100%', borderRadius: 2 },
    emptyText: { color: colors.textMuted, textAlign: 'center', paddingVertical: spacing.lg },
    attRow: {
        flexDirection: 'row', alignItems: 'center',
        paddingVertical: spacing.sm,
        borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)',
    },
    attSubjectName: { ...typography.bodyBold, color: colors.text, fontSize: 13 },
    attDetail: { color: colors.textMuted, fontSize: 11 },
    progressBarBg: {
        height: 8, backgroundColor: colors.surface,
        borderRadius: 4, overflow: 'hidden',
    },
    progressBarFill: { height: '100%', borderRadius: 4 },
    attPct: { fontSize: 12, fontWeight: '700', marginTop: 2, textAlign: 'right' },
});

export default StudentAnalyticsScreen;
