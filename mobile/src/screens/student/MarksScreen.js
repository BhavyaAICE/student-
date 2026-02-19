import React, { useState, useEffect, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    StatusBar,
    SafeAreaView,
    ActivityIndicator,
    Animated,
    Dimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, borderRadius, typography, shadows, glass } from '../../styles/theme';
import { getStudentSession, getStudentMarks } from '../../services/api';
import { GlassCard, GradientCard, StatsCard } from '../../components/Cards';

const { width } = Dimensions.get('window');

const MarksScreen = ({ navigation }) => {
    const [marks, setMarks] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedExam, setSelectedExam] = useState('all'); // 'all', 'mid1', 'mid2'
    const [student, setStudent] = useState(null);

    // Animations
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const progressAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        loadMarks();
        Animated.parallel([
            Animated.timing(fadeAnim, {
                toValue: 1,
                duration: 800,
                useNativeDriver: true,
            }),
            Animated.timing(progressAnim, {
                toValue: 1,
                duration: 1500,
                useNativeDriver: false,
            })
        ]).start();
    }, []);

    const loadMarks = async () => {
        try {
            const session = await getStudentSession();
            setStudent(session);
            const response = await getStudentMarks(session.collegeId);
            setMarks(response.marks_by_subject || []);
        } catch (error) {
            console.error('Error loading marks:', error);
        } finally {
            setLoading(false);
        }
    };

    const getGradeColor = (percentage) => {
        if (percentage >= 90) return colors.success;
        if (percentage >= 75) return colors.primary;
        if (percentage >= 60) return colors.warning;
        return colors.error;
    };

    const getGrade = (percentage) => {
        if (percentage >= 90) return 'A+';
        if (percentage >= 80) return 'A';
        if (percentage >= 70) return 'B+';
        if (percentage >= 60) return 'B';
        if (percentage >= 50) return 'C';
        return 'F';
    };

    const calculateOverall = () => {
        let totalMarks = 0;
        let totalMaxMarks = 0;
        marks.forEach(subject => {
            if (subject.mid1) {
                totalMarks += subject.mid1.marks;
                totalMaxMarks += subject.mid1.max_marks;
            }
            if (subject.mid2) {
                totalMarks += subject.mid2.marks;
                totalMaxMarks += subject.mid2.max_marks;
            }
        });
        return totalMaxMarks > 0 ? Math.round((totalMarks / totalMaxMarks) * 100) : 0;
    };

    const overall = calculateOverall();
    const gradeColor = getGradeColor(overall);

    const renderHeader = () => (
        <LinearGradient
            colors={colors.studentGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.headerGradient}
        >
            <SafeAreaView>
                <View style={styles.headerContent}>
                    <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                        <Text style={styles.backText}>←</Text>
                    </TouchableOpacity>
                    <View>
                        <Text style={styles.headerTitle}>Study Progress</Text>
                        <Text style={styles.headerSubtitle}>Midterm Examinations</Text>
                    </View>
                </View>

                {/* Overall Performance Card */}
                {!loading && (
                    <GlassCard variant="light" style={styles.overallCard}>
                        <View style={styles.overallContent}>
                            <View style={styles.circularProgress}>
                                <Text style={[styles.overallPercent, { color: gradeColor }]}>
                                    {overall}%
                                </Text>
                                <Text style={styles.overallLabel}>Aggregate</Text>
                            </View>
                            <View style={styles.dividerVertical} />
                            <View style={styles.gradeContainer}>
                                <Text style={[styles.overallGrade, { color: gradeColor }]}>
                                    {getGrade(overall)}
                                </Text>
                                <Text style={styles.gradeLabel}>Current Grade</Text>
                            </View>
                        </View>
                    </GlassCard>
                )}
            </SafeAreaView>
        </LinearGradient>
    );

    if (loading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={colors.student} />
            </View>
        );
    }

    return (
        <View style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor={colors.student} />
            {renderHeader()}

            <Animated.ScrollView
                style={[styles.scrollView, { opacity: fadeAnim }]}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                {/* Filter Tabs */}
                <View style={styles.tabContainer}>
                    {['all', 'mid1', 'mid2'].map((tab) => (
                        <TouchableOpacity
                            key={tab}
                            style={[
                                styles.tabButton,
                                selectedExam === tab && styles.activeTabButton
                            ]}
                            onPress={() => setSelectedExam(tab)}
                        >
                            <Text style={[
                                styles.tabText,
                                selectedExam === tab && styles.activeTabText
                            ]}>
                                {tab === 'all' ? 'All Exams' : tab === 'mid1' ? 'Mid Term 1' : 'Mid Term 2'}
                            </Text>
                        </TouchableOpacity>
                    ))}
                </View>

                {marks.length === 0 ? (
                    <View style={styles.emptyContainer}>
                        <Text style={styles.emptyIcon}>📝</Text>
                        <Text style={styles.emptyText}>No marks updated yet</Text>
                        <Text style={styles.emptySubtext}>Results will appear here automatically</Text>
                    </View>
                ) : (
                    <View style={styles.marksGrid}>
                        {marks.map((subject, index) => (
                            <GlassCard key={subject.subject_id} variant="dark" style={styles.subjectCard}>
                                <View style={styles.subjectHeader}>
                                    <View style={styles.subjectIcon}>
                                        <Text style={styles.iconText}>{subject.subject_name.charAt(0)}</Text>
                                    </View>
                                    <View style={styles.subjectInfo}>
                                        <Text style={styles.subjectName}>{subject.subject_name}</Text>
                                        <Text style={styles.subjectCode}>{subject.subject_code}</Text>
                                    </View>
                                </View>

                                <View style={styles.resultsRow}>
                                    {(selectedExam === 'all' || selectedExam === 'mid1') && (
                                        <View style={styles.resultBox}>
                                            <Text style={styles.examLabel}>MID 1</Text>
                                            {subject.mid1 ? (
                                                <View>
                                                    <View style={styles.scoreRow}>
                                                        <Text style={styles.scoreText}>{subject.mid1.marks}</Text>
                                                        <Text style={styles.totalText}>/{subject.mid1.max_marks}</Text>
                                                    </View>
                                                    <View style={styles.progressBarBg}>
                                                        <View
                                                            style={[
                                                                styles.progressBarFill,
                                                                {
                                                                    width: `${subject.mid1.percentage}%`,
                                                                    backgroundColor: getGradeColor(subject.mid1.percentage)
                                                                }
                                                            ]}
                                                        />
                                                    </View>
                                                </View>
                                            ) : (
                                                <Text style={styles.pendingText}>-</Text>
                                            )}
                                        </View>
                                    )}

                                    {selectedExam === 'all' && <View style={styles.resultDivider} />}

                                    {(selectedExam === 'all' || selectedExam === 'mid2') && (
                                        <View style={styles.resultBox}>
                                            <Text style={styles.examLabel}>MID 2</Text>
                                            {subject.mid2 ? (
                                                <View>
                                                    <View style={styles.scoreRow}>
                                                        <Text style={styles.scoreText}>{subject.mid2.marks}</Text>
                                                        <Text style={styles.totalText}>/{subject.mid2.max_marks}</Text>
                                                    </View>
                                                    <View style={styles.progressBarBg}>
                                                        <View
                                                            style={[
                                                                styles.progressBarFill,
                                                                {
                                                                    width: `${subject.mid2.percentage}%`,
                                                                    backgroundColor: getGradeColor(subject.mid2.percentage)
                                                                }
                                                            ]}
                                                        />
                                                    </View>
                                                </View>
                                            ) : (
                                                <Text style={styles.pendingText}>-</Text>
                                            )}
                                        </View>
                                    )}
                                </View>
                            </GlassCard>
                        ))}
                    </View>
                )}

                <View style={styles.footer} />
            </Animated.ScrollView>
        </View>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    loadingContainer: { flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' },

    headerGradient: {
        paddingTop: StatusBar.currentHeight || 40,
        paddingBottom: spacing.xxl,
        borderBottomLeftRadius: borderRadius.xxl,
        borderBottomRightRadius: borderRadius.xxl,
        ...shadows.lg,
    },
    headerContent: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: spacing.lg,
        marginBottom: spacing.lg,
    },
    backButton: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: 'rgba(255,255,255,0.2)',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: spacing.md,
    },
    backText: { color: '#FFF', fontSize: 24, fontWeight: 'bold', marginTop: -4 },
    headerTitle: { ...typography.h2, color: '#FFF', fontSize: 24 },
    headerSubtitle: { ...typography.caption, color: 'rgba(255,255,255,0.8)', marginTop: 2 },

    overallCard: {
        marginHorizontal: spacing.lg,
        padding: spacing.lg,
        alignItems: 'center',
    },
    overallContent: {
        flexDirection: 'row',
        justifyContent: 'space-around',
        alignItems: 'center',
        width: '100%',
    },
    circularProgress: { alignItems: 'center' },
    overallPercent: { fontSize: 36, fontWeight: '800' },
    overallLabel: { color: colors.textSecondary, fontSize: 12, marginTop: 4 },
    dividerVertical: { width: 1, height: 50, backgroundColor: 'rgba(255,255,255,0.1)' },
    gradeContainer: { alignItems: 'center' },
    overallGrade: { fontSize: 40, fontWeight: '800' },
    gradeLabel: { color: colors.textSecondary, fontSize: 12, marginTop: 4 },

    scrollView: { flex: 1, marginTop: -30 },
    scrollContent: { paddingHorizontal: spacing.md, paddingTop: spacing.xl },

    tabContainer: {
        flexDirection: 'row',
        backgroundColor: colors.card,
        padding: 4,
        borderRadius: borderRadius.lg,
        marginBottom: spacing.lg,
    },
    tabButton: {
        flex: 1,
        paddingVertical: 10,
        alignItems: 'center',
        borderRadius: borderRadius.md,
    },
    activeTabButton: { backgroundColor: colors.student },
    tabText: { color: colors.textSecondary, fontWeight: '600', fontSize: 12 },
    activeTabText: { color: '#FFF', fontWeight: 'bold' },

    marksGrid: { gap: spacing.md },
    subjectCard: { padding: spacing.md },
    subjectHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: spacing.md,
        paddingBottom: spacing.sm,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(255,255,255,0.05)',
    },
    subjectIcon: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: 'rgba(99, 102, 241, 0.2)',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: spacing.md,
    },
    iconText: { color: colors.student, fontSize: 18, fontWeight: 'bold' },
    subjectInfo: { flex: 1 },
    subjectName: { color: '#FFF', fontWeight: 'bold', fontSize: 16 },
    subjectCode: { color: colors.textSecondary, fontSize: 12 },

    resultsRow: { flexDirection: 'row', gap: spacing.md },
    resultBox: { flex: 1 },
    resultDivider: { width: 1, backgroundColor: 'rgba(255,255,255,0.1)' },

    examLabel: { color: colors.textMuted, fontSize: 10, marginBottom: 8, textTransform: 'uppercase' },
    scoreRow: { flexDirection: 'row', alignItems: 'baseline', marginBottom: 6 },
    scoreText: { color: '#FFF', fontSize: 20, fontWeight: 'bold' },
    totalText: { color: colors.textSecondary, fontSize: 12, marginLeft: 2 },

    progressBarBg: {
        height: 4,
        backgroundColor: 'rgba(255,255,255,0.1)',
        borderRadius: 2,
    },
    progressBarFill: {
        height: '100%',
        borderRadius: 2,
    },
    pendingText: { color: colors.textMuted, fontSize: 20, fontWeight: 'bold' },

    emptyContainer: { alignItems: 'center', marginTop: 60 },
    emptyIcon: { fontSize: 48, marginBottom: spacing.md },
    emptyText: { color: colors.textSecondary, fontSize: 16 },
    emptySubtext: { color: colors.textMuted, fontSize: 12, marginTop: 4 },

    footer: { height: 100 },
});

export default MarksScreen;
