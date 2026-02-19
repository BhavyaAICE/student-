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
    RefreshControl,
    Animated,
    Image,
    Alert,
    Linking,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import { getStudentSession, getAllStudentAssignments, BASE_URL, Storage } from '../../services/api';
import { GlassCard } from '../../components/Cards';

const StudentAssignmentsScreen = ({ navigation }) => {
    const [assignments, setAssignments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const fadeAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        loadAssignments();
        Animated.timing(fadeAnim, {
            toValue: 1,
            duration: 600,
            useNativeDriver: true,
        }).start();
    }, []);

    const loadAssignments = async () => {
        try {
            const session = await getStudentSession();
            console.log('[StudentAssignments] Session:', JSON.stringify(session));
            if (!session?.collegeId) {
                console.log('[StudentAssignments] No collegeId in session!');
                return;
            }
            const res = await getAllStudentAssignments(session.collegeId);
            console.log('[StudentAssignments] API Response:', JSON.stringify(res));

            // Temporary debug alert
            if (res.student_debug) {
                const d = res.student_debug;
                Alert.alert(
                    'Debug: Assignment Query',
                    `Student year: "${d.study_year}"\nStudent section: "${d.section}"\nTotal in DB: ${d.total_in_db}\nMatched: ${res.count}`,
                );
            }

            const items = res.assignments || [];
            setAssignments(items);
            // Mark as seen — store latest timestamp so badge clears
            if (items.length > 0) {
                await Storage.setItemAsync('student_assign_last_seen', items[0].created_at || '');
            }
        } catch (e) {
            console.error('Error loading assignments:', e);
            Alert.alert('Error', `Failed to load assignments: ${e.message}`);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    const onRefresh = () => {
        setRefreshing(true);
        loadAssignments();
    };

    const formatDate = (dateString) => {
        if (!dateString) return 'No due date';
        return new Date(dateString).toLocaleDateString('en-IN', {
            day: 'numeric', month: 'short', year: 'numeric'
        });
    };

    const getDueBadge = (dateString) => {
        if (!dateString) return null;
        const due = new Date(dateString);
        const now = new Date();
        const diffDays = Math.ceil((due - now) / (1000 * 60 * 60 * 24));
        if (diffDays < 0) return { label: 'Overdue', color: colors.error };
        if (diffDays <= 2) return { label: `Due in ${diffDays}d`, color: colors.warning };
        return { label: `${diffDays} days left`, color: colors.success };
    };

    const handleDownload = (imageUrl) => {
        const fullUrl = `${BASE_URL}${imageUrl}`;
        Linking.openURL(fullUrl).catch(() => {
            Alert.alert('Error', 'Could not open the image for download.');
        });
    };

    if (loading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={colors.student} />
            </View>
        );
    }

    return (
        <View style={styles.container}>
            <StatusBar barStyle="light-content" />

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
                            <Text style={styles.headerTitle}>Assignments</Text>
                            <Text style={styles.headerSubtitle}>
                                {assignments.length} assignment{assignments.length !== 1 ? 's' : ''}
                            </Text>
                        </View>
                    </View>
                </SafeAreaView>
            </LinearGradient>

            <Animated.ScrollView
                style={[styles.scrollView, { opacity: fadeAnim }]}
                contentContainerStyle={styles.scrollContent}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.student} />
                }
            >
                {assignments.length === 0 ? (
                    <View style={styles.emptyContainer}>
                        <Text style={styles.emptyIcon}>📚</Text>
                        <Text style={styles.emptyText}>No assignments yet</Text>
                        <Text style={styles.emptySubtext}>Assignments from your teachers will appear here</Text>
                    </View>
                ) : (
                    assignments.map(item => {
                        const badge = getDueBadge(item.due_date);
                        return (
                            <GlassCard key={item.id} variant="dark" style={styles.card}>
                                <View style={styles.cardTop}>
                                    <View style={styles.subjectBadge}>
                                        <Text style={styles.subjectBadgeText}>{item.subject_name}</Text>
                                    </View>
                                    {badge && (
                                        <View style={[styles.dueBadge, { backgroundColor: badge.color + '20' }]}>
                                            <Text style={[styles.dueBadgeText, { color: badge.color }]}>{badge.label}</Text>
                                        </View>
                                    )}
                                </View>

                                <Text style={styles.cardTitle}>{item.title}</Text>

                                {item.description && (
                                    <Text style={styles.cardDescription} numberOfLines={3}>
                                        {item.description}
                                    </Text>
                                )}

                                {item.image_url && (
                                    <View style={styles.imageContainer}>
                                        <Image
                                            source={{ uri: `${BASE_URL}${item.image_url}` }}
                                            style={styles.assignmentImage}
                                            resizeMode="contain"
                                        />
                                    </View>
                                )}

                                <View style={styles.cardFooter}>
                                    <Text style={styles.dueDate}>📅 Due: {formatDate(item.due_date)}</Text>
                                    <Text style={styles.postedDate}>
                                        Posted {formatDate(item.created_at)}
                                    </Text>
                                </View>

                                {item.image_url && (
                                    <TouchableOpacity
                                        style={styles.downloadButton}
                                        onPress={() => handleDownload(item.image_url)}
                                        activeOpacity={0.7}
                                    >
                                        <Text style={styles.downloadButtonText}>⬇️ Download Assignment</Text>
                                    </TouchableOpacity>
                                )}
                            </GlassCard>
                        );
                    })
                )}
                <View style={{ height: 100 }} />
            </Animated.ScrollView>
        </View>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    loadingContainer: { flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' },

    headerGradient: {
        paddingTop: StatusBar.currentHeight || 40,
        paddingBottom: spacing.xl,
        borderBottomLeftRadius: borderRadius.xxl,
        borderBottomRightRadius: borderRadius.xxl,
        ...shadows.lg,
    },
    headerContent: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: spacing.lg,
    },
    backButton: {
        width: 40, height: 40, borderRadius: 20,
        backgroundColor: 'rgba(255,255,255,0.2)',
        justifyContent: 'center', alignItems: 'center',
        marginRight: spacing.md,
    },
    backText: { color: '#FFF', fontSize: 24, fontWeight: 'bold', marginTop: -4 },
    headerTitle: { ...typography.h2, color: '#FFF', fontSize: 24 },
    headerSubtitle: { ...typography.caption, color: 'rgba(255,255,255,0.8)', marginTop: 2 },

    scrollView: { flex: 1 },
    scrollContent: { padding: spacing.lg },

    emptyContainer: { alignItems: 'center', marginTop: 60 },
    emptyIcon: { fontSize: 48, marginBottom: spacing.md },
    emptyText: { color: colors.textSecondary, fontSize: 16, fontWeight: '600' },
    emptySubtext: { color: colors.textMuted, fontSize: 13, marginTop: 4 },

    card: { padding: spacing.md, marginBottom: spacing.md },
    cardTop: {
        flexDirection: 'row', justifyContent: 'space-between',
        alignItems: 'center', marginBottom: spacing.sm,
    },
    subjectBadge: {
        backgroundColor: colors.student + '30',
        paddingHorizontal: 10, paddingVertical: 3, borderRadius: 8,
    },
    subjectBadgeText: { color: colors.student, fontSize: 12, fontWeight: '700' },
    dueBadge: {
        paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8,
    },
    dueBadgeText: { fontSize: 11, fontWeight: '700' },

    cardTitle: { color: '#FFF', fontSize: 17, fontWeight: 'bold', marginBottom: 4 },
    cardDescription: { color: colors.textSecondary, fontSize: 14, lineHeight: 20, marginBottom: spacing.sm },

    attachmentRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
    attachmentIcon: { fontSize: 14, marginRight: 4 },
    attachmentText: { color: colors.textMuted, fontSize: 12 },

    cardFooter: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.06)',
    },
    dueDate: { color: colors.textSecondary, fontSize: 12 },
    postedDate: { color: colors.textMuted, fontSize: 11 },

    imageContainer: {
        marginVertical: spacing.sm,
        borderRadius: borderRadius.md,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.1)',
    },
    assignmentImage: {
        width: '100%',
        height: 220,
        backgroundColor: colors.surface,
    },

    downloadButton: {
        marginTop: spacing.sm,
        backgroundColor: colors.student + '25',
        paddingVertical: 10,
        paddingHorizontal: spacing.md,
        borderRadius: borderRadius.md,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: colors.student + '40',
    },
    downloadButtonText: {
        color: colors.student,
        fontSize: 14,
        fontWeight: '700',
    },
});

export default StudentAssignmentsScreen;
