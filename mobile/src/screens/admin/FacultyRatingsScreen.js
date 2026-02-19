import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    RefreshControl,
    StatusBar,
    SafeAreaView,
    ActivityIndicator,
    TouchableOpacity,
    Dimensions,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import { getAdminFacultyRatings, getAdminFacultyRatingsStats } from '../../services/api';

const { width } = Dimensions.get('window');

const FacultyRatingsScreen = ({ navigation }) => {
    const [stats, setStats] = useState(null);
    const [ratings, setRatings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'reviews'
    const [expandedTeacher, setExpandedTeacher] = useState(null);

    const loadData = async () => {
        try {
            const [statsRes, ratingsRes] = await Promise.all([
                getAdminFacultyRatingsStats(),
                getAdminFacultyRatings()
            ]);
            setStats(statsRes);
            setRatings(ratingsRes.ratings || []);
        } catch (error) {
            console.error('Error loading ratings:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useFocusEffect(
        useCallback(() => {
            loadData();
        }, [])
    );

    const onRefresh = () => {
        setRefreshing(true);
        loadData();
    };

    const getRatingColor = (rating) => {
        if (rating >= 8) return '#10B981';
        if (rating >= 6) return '#F59E0B';
        if (rating >= 4) return '#EF4444';
        return '#DC2626';
    };

    const getRatingLabel = (rating) => {
        if (rating >= 9) return 'Excellent';
        if (rating >= 7) return 'Very Good';
        if (rating >= 5) return 'Good';
        if (rating >= 3) return 'Average';
        return 'Needs Improvement';
    };

    const getStarDisplay = (rating, maxStars = 10) => {
        const fullStars = Math.floor(rating);
        const hasHalf = rating - fullStars >= 0.5;
        let stars = '★'.repeat(Math.min(fullStars, maxStars));
        if (hasHalf && fullStars < maxStars) stars += '½';
        const remaining = maxStars - fullStars - (hasHalf ? 1 : 0);
        if (remaining > 0) stars += '☆'.repeat(remaining);
        return stars;
    };

    // Group ratings by teacher for reviews tab
    const ratingsByTeacher = {};
    ratings.forEach(r => {
        const name = r.teacher_name || 'Unknown';
        if (!ratingsByTeacher[name]) {
            ratingsByTeacher[name] = [];
        }
        ratingsByTeacher[name].push(r);
    });

    if (loading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#F59E0B" />
                <Text style={styles.loadingText}>Loading faculty ratings...</Text>
            </View>
        );
    }

    const renderOverview = () => (
        <>
            {/* Overall Stats Card */}
            <View style={styles.overallCard}>
                <LinearGradient
                    colors={['#FCD34D', '#F59E0B', '#D97706']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.overallGradient}
                >
                    <View style={styles.overallContent}>
                        <View style={styles.overallLeft}>
                            <Text style={styles.overallLabel}>Average Rating</Text>
                            <Text style={styles.overallRating}>
                                {stats?.average_rating?.toFixed(1) || '0.0'}
                            </Text>
                            <Text style={styles.overallScale}>/10</Text>
                            <Text style={styles.overallStars}>
                                {getStarDisplay(stats?.average_rating || 0, 5)}
                            </Text>
                        </View>
                        <View style={styles.overallRight}>
                            <View style={styles.overallStat}>
                                <Text style={styles.overallStatValue}>{stats?.total_ratings || 0}</Text>
                                <Text style={styles.overallStatLabel}>Total Reviews</Text>
                            </View>
                            <View style={styles.overallStat}>
                                <Text style={styles.overallStatValue}>
                                    {stats?.teacher_stats?.length || 0}
                                </Text>
                                <Text style={styles.overallStatLabel}>Teachers Rated</Text>
                            </View>
                        </View>
                    </View>
                </LinearGradient>
            </View>

            {/* Rating Distribution */}
            {stats?.rating_distribution && Object.keys(stats.rating_distribution).length > 0 && (
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Rating Distribution</Text>
                    <View style={styles.distributionCard}>
                        {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map(star => {
                            const count = stats.rating_distribution[star] || 0;
                            const total = stats.total_ratings || 1;
                            const percentage = (count / total) * 100;
                            return (
                                <View key={star} style={styles.distributionRow}>
                                    <Text style={styles.distributionStar}>{star.toString().padStart(2, ' ')} ★</Text>
                                    <View style={styles.distributionBarBg}>
                                        <View
                                            style={[
                                                styles.distributionBarFill,
                                                {
                                                    width: `${percentage}%`,
                                                    backgroundColor: getRatingColor(star)
                                                }
                                            ]}
                                        />
                                    </View>
                                    <Text style={styles.distributionCount}>{count}</Text>
                                </View>
                            );
                        })}
                    </View>
                </View>
            )}

            {/* Teacher Leaderboard */}
            <View style={styles.section}>
                <Text style={styles.sectionTitle}>Faculty Leaderboard</Text>
                {(!stats?.teacher_stats || stats.teacher_stats.length === 0) ? (
                    <View style={styles.emptyContainer}>
                        <Text style={styles.emptyIcon}>⭐</Text>
                        <Text style={styles.emptyText}>No ratings yet</Text>
                        <Text style={styles.emptySubtext}>
                            Faculty ratings will appear here once students rate their classes
                        </Text>
                    </View>
                ) : (
                    stats.teacher_stats.map((teacher, index) => (
                        <TouchableOpacity
                            key={teacher.teacher_id}
                            style={styles.teacherCard}
                            onPress={() => setExpandedTeacher(
                                expandedTeacher === teacher.teacher_id ? null : teacher.teacher_id
                            )}
                            activeOpacity={0.8}
                        >
                            <View style={styles.teacherHeader}>
                                {/* Rank Badge */}
                                <View style={[
                                    styles.rankBadge,
                                    index === 0 && styles.rankGold,
                                    index === 1 && styles.rankSilver,
                                    index === 2 && styles.rankBronze,
                                ]}>
                                    <Text style={[
                                        styles.rankText,
                                        index < 3 && styles.rankTextTop
                                    ]}>
                                        {index < 3 ? ['🥇', '🥈', '🥉'][index] : `#${index + 1}`}
                                    </Text>
                                </View>

                                <View style={styles.teacherInfo}>
                                    <Text style={styles.teacherName}>{teacher.teacher_name}</Text>
                                    <Text style={styles.teacherMeta}>
                                        {teacher.total_ratings} review{teacher.total_ratings !== 1 ? 's' : ''}
                                    </Text>
                                </View>

                                <View style={styles.teacherRatingBox}>
                                    <Text style={[
                                        styles.teacherRating,
                                        { color: getRatingColor(teacher.average_rating) }
                                    ]}>
                                        {teacher.average_rating.toFixed(1)}
                                    </Text>
                                    <Text style={styles.teacherRatingLabel}>
                                        {getRatingLabel(teacher.average_rating)}
                                    </Text>
                                </View>
                            </View>

                            {/* Rating Bar */}
                            <View style={styles.ratingBarContainer}>
                                <View style={styles.ratingBarBg}>
                                    <LinearGradient
                                        colors={[getRatingColor(teacher.average_rating), getRatingColor(teacher.average_rating) + '80']}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 0 }}
                                        style={[styles.ratingBarFill, { width: `${(teacher.average_rating / 10) * 100}%` }]}
                                    />
                                </View>
                            </View>

                            {/* Expanded Details */}
                            {expandedTeacher === teacher.teacher_id && (
                                <View style={styles.teacherDetails}>
                                    <View style={styles.detailRow}>
                                        <View style={styles.detailItem}>
                                            <Text style={styles.detailValue}>{teacher.min_rating}</Text>
                                            <Text style={styles.detailLabel}>Min</Text>
                                        </View>
                                        <View style={styles.detailDivider} />
                                        <View style={styles.detailItem}>
                                            <Text style={styles.detailValue}>{teacher.average_rating.toFixed(1)}</Text>
                                            <Text style={styles.detailLabel}>Avg</Text>
                                        </View>
                                        <View style={styles.detailDivider} />
                                        <View style={styles.detailItem}>
                                            <Text style={styles.detailValue}>{teacher.max_rating}</Text>
                                            <Text style={styles.detailLabel}>Max</Text>
                                        </View>
                                    </View>

                                    {/* Show individual reviews for this teacher */}
                                    {(ratingsByTeacher[teacher.teacher_name] || []).map((r, i) => (
                                        <View key={r.id || i} style={styles.reviewMini}>
                                            <View style={styles.reviewMiniHeader}>
                                                <Text style={styles.reviewMiniSubject}>{r.subject_name}</Text>
                                                <Text style={[styles.reviewMiniRating, { color: getRatingColor(r.rating) }]}>
                                                    {r.rating}/10 ★
                                                </Text>
                                            </View>
                                            {r.comment ? (
                                                <Text style={styles.reviewMiniComment} numberOfLines={2}>
                                                    "{r.comment}"
                                                </Text>
                                            ) : null}
                                            <Text style={styles.reviewMiniDate}>
                                                {r.class_date || r.date || ''} • {r.student_name || 'Student'}
                                            </Text>
                                        </View>
                                    ))}
                                </View>
                            )}
                        </TouchableOpacity>
                    ))
                )}
            </View>
        </>
    );

    const renderReviews = () => (
        <View style={styles.section}>
            <Text style={styles.sectionTitle}>All Student Reviews</Text>
            {ratings.length === 0 ? (
                <View style={styles.emptyContainer}>
                    <Text style={styles.emptyIcon}>📝</Text>
                    <Text style={styles.emptyText}>No reviews yet</Text>
                    <Text style={styles.emptySubtext}>
                        Student reviews will appear here after they rate classes
                    </Text>
                </View>
            ) : (
                ratings.map((r, index) => (
                    <View key={r.id || index} style={styles.reviewCard}>
                        <View style={styles.reviewHeader}>
                            <View style={styles.reviewTeacherInfo}>
                                <View style={styles.reviewAvatar}>
                                    <Text style={styles.reviewAvatarText}>
                                        {(r.teacher_name || 'T')[0]}
                                    </Text>
                                </View>
                                <View>
                                    <Text style={styles.reviewTeacher}>{r.teacher_name}</Text>
                                    <Text style={styles.reviewSubject}>{r.subject_name}</Text>
                                </View>
                            </View>
                            <View style={[
                                styles.ratingPill,
                                { backgroundColor: getRatingColor(r.rating) + '20', borderColor: getRatingColor(r.rating) }
                            ]}>
                                <Text style={[styles.ratingPillText, { color: getRatingColor(r.rating) }]}>
                                    {r.rating}/10 ★
                                </Text>
                            </View>
                        </View>

                        {r.comment && (
                            <Text style={styles.reviewComment}>"{r.comment}"</Text>
                        )}

                        <View style={styles.reviewFooter}>
                            <Text style={styles.reviewStudent}>
                                👤 {r.student_name || 'Anonymous'}
                            </Text>
                            <Text style={styles.reviewDate}>
                                {r.class_date || r.date || r.created_at?.split('T')[0] || ''}
                            </Text>
                        </View>
                    </View>
                ))
            )}
        </View>
    );

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor={colors.background} />

            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity
                    style={styles.backButton}
                    onPress={() => navigation.goBack()}
                >
                    <Text style={styles.backText}>←</Text>
                </TouchableOpacity>
                <View>
                    <Text style={styles.headerTitle}>⭐ Faculty Ratings</Text>
                    <Text style={styles.headerSubtitle}>Student feedback & performance</Text>
                </View>
            </View>

            {/* Tab Switcher */}
            <View style={styles.tabContainer}>
                <TouchableOpacity
                    style={[styles.tab, activeTab === 'overview' && styles.tabActive]}
                    onPress={() => setActiveTab('overview')}
                >
                    <Text style={[styles.tabText, activeTab === 'overview' && styles.tabTextActive]}>
                        Overview
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tab, activeTab === 'reviews' && styles.tabActive]}
                    onPress={() => setActiveTab('reviews')}
                >
                    <Text style={[styles.tabText, activeTab === 'reviews' && styles.tabTextActive]}>
                        All Reviews ({ratings.length})
                    </Text>
                </TouchableOpacity>
            </View>

            <ScrollView
                style={styles.scrollView}
                contentContainerStyle={styles.scrollContent}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={onRefresh}
                        tintColor="#F59E0B"
                        colors={['#F59E0B']}
                    />
                }
                showsVerticalScrollIndicator={false}
            >
                {activeTab === 'overview' ? renderOverview() : renderReviews()}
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
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: colors.background,
    },
    loadingText: {
        ...typography.bodySmall,
        color: colors.textSecondary,
        marginTop: spacing.md,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: spacing.lg,
        paddingTop: spacing.xl,
    },
    backButton: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: colors.surface,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: spacing.md,
        borderWidth: 1,
        borderColor: colors.glassBorder,
    },
    backText: {
        fontSize: 20,
        color: colors.text,
    },
    headerTitle: {
        ...typography.h2,
        color: colors.text,
    },
    headerSubtitle: {
        ...typography.caption,
        color: colors.textSecondary,
        marginTop: 2,
    },
    tabContainer: {
        flexDirection: 'row',
        marginHorizontal: spacing.lg,
        backgroundColor: colors.surface,
        borderRadius: borderRadius.lg,
        padding: 4,
        marginBottom: spacing.md,
    },
    tab: {
        flex: 1,
        paddingVertical: spacing.sm,
        alignItems: 'center',
        borderRadius: borderRadius.md,
    },
    tabActive: {
        backgroundColor: '#F59E0B',
        ...shadows.sm,
    },
    tabText: {
        ...typography.bodySmall,
        color: colors.textMuted,
        fontWeight: '600',
    },
    tabTextActive: {
        color: '#000',
        fontWeight: '700',
    },
    scrollView: {
        flex: 1,
    },
    scrollContent: {
        paddingHorizontal: spacing.lg,
    },

    // Overall Stats
    overallCard: {
        borderRadius: borderRadius.xl,
        overflow: 'hidden',
        marginBottom: spacing.lg,
        ...shadows.lg,
    },
    overallGradient: {
        padding: spacing.xl,
    },
    overallContent: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    overallLeft: {
        flex: 1,
    },
    overallLabel: {
        color: 'rgba(0,0,0,0.6)',
        fontSize: 14,
        fontWeight: '600',
        marginBottom: 4,
    },
    overallRating: {
        fontSize: 48,
        fontWeight: '900',
        color: '#000',
        letterSpacing: -2,
    },
    overallStars: {
        fontSize: 18,
        color: 'rgba(0,0,0,0.7)',
        marginTop: 2,
    },
    overallScale: {
        fontSize: 20,
        fontWeight: '600',
        color: 'rgba(0,0,0,0.5)',
    },
    overallRight: {
        alignItems: 'flex-end',
        gap: spacing.md,
    },
    overallStat: {
        alignItems: 'center',
        backgroundColor: 'rgba(0,0,0,0.1)',
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderRadius: borderRadius.md,
        minWidth: 80,
    },
    overallStatValue: {
        fontSize: 22,
        fontWeight: '800',
        color: '#000',
    },
    overallStatLabel: {
        fontSize: 10,
        color: 'rgba(0,0,0,0.6)',
        fontWeight: '600',
    },

    // Distribution
    section: {
        marginBottom: spacing.xl,
    },
    sectionTitle: {
        ...typography.h3,
        color: colors.text,
        marginBottom: spacing.md,
    },
    distributionCard: {
        backgroundColor: colors.card,
        borderRadius: borderRadius.lg,
        padding: spacing.lg,
        borderWidth: 1,
        borderColor: colors.glassBorder,
    },
    distributionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: spacing.sm,
    },
    distributionStar: {
        width: 42,
        fontSize: 12,
        color: '#F59E0B',
        fontWeight: '700',
    },
    distributionBarBg: {
        flex: 1,
        height: 10,
        backgroundColor: colors.surface,
        borderRadius: 5,
        overflow: 'hidden',
        marginHorizontal: spacing.sm,
    },
    distributionBarFill: {
        height: '100%',
        borderRadius: 5,
    },
    distributionCount: {
        width: 30,
        textAlign: 'right',
        ...typography.caption,
        color: colors.textSecondary,
        fontWeight: '600',
    },

    // Teacher Leaderboard
    teacherCard: {
        backgroundColor: colors.card,
        borderRadius: borderRadius.lg,
        padding: spacing.lg,
        marginBottom: spacing.md,
        borderWidth: 1,
        borderColor: colors.glassBorder,
        ...shadows.sm,
    },
    teacherHeader: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    rankBadge: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: colors.surface,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: spacing.md,
    },
    rankGold: { backgroundColor: 'rgba(252, 211, 77, 0.2)' },
    rankSilver: { backgroundColor: 'rgba(156, 163, 175, 0.2)' },
    rankBronze: { backgroundColor: 'rgba(217, 119, 6, 0.15)' },
    rankText: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.textSecondary,
    },
    rankTextTop: {
        fontSize: 20,
    },
    teacherInfo: {
        flex: 1,
    },
    teacherName: {
        ...typography.bodyMedium,
        color: colors.text,
    },
    teacherMeta: {
        ...typography.caption,
        color: colors.textMuted,
        marginTop: 2,
    },
    teacherRatingBox: {
        alignItems: 'flex-end',
    },
    teacherRating: {
        fontSize: 24,
        fontWeight: '900',
    },
    teacherRatingLabel: {
        ...typography.caption,
        color: colors.textSecondary,
        marginTop: 1,
    },
    ratingBarContainer: {
        marginTop: spacing.md,
    },
    ratingBarBg: {
        height: 6,
        backgroundColor: colors.surface,
        borderRadius: 3,
        overflow: 'hidden',
    },
    ratingBarFill: {
        height: '100%',
        borderRadius: 3,
    },

    // Teacher Expanded Details
    teacherDetails: {
        marginTop: spacing.md,
        paddingTop: spacing.md,
        borderTopWidth: 1,
        borderTopColor: colors.glassBorder,
    },
    detailRow: {
        flexDirection: 'row',
        justifyContent: 'space-around',
        marginBottom: spacing.md,
    },
    detailItem: {
        alignItems: 'center',
    },
    detailValue: {
        ...typography.h4,
        color: colors.text,
    },
    detailLabel: {
        ...typography.caption,
        color: colors.textMuted,
    },
    detailDivider: {
        width: 1,
        height: 30,
        backgroundColor: colors.glassBorder,
    },

    // Mini Reviews (inside expanded teacher)
    reviewMini: {
        backgroundColor: colors.surface,
        borderRadius: borderRadius.md,
        padding: spacing.sm,
        marginBottom: spacing.xs,
    },
    reviewMiniHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    reviewMiniSubject: {
        ...typography.captionBold,
        color: colors.text,
    },
    reviewMiniRating: {
        ...typography.captionBold,
    },
    reviewMiniComment: {
        ...typography.caption,
        color: colors.textSecondary,
        fontStyle: 'italic',
        marginTop: 4,
    },
    reviewMiniDate: {
        ...typography.caption,
        color: colors.textMuted,
        marginTop: 4,
        fontSize: 10,
    },

    // Reviews Tab
    reviewCard: {
        backgroundColor: colors.card,
        borderRadius: borderRadius.lg,
        padding: spacing.lg,
        marginBottom: spacing.md,
        borderWidth: 1,
        borderColor: colors.glassBorder,
        ...shadows.sm,
    },
    reviewHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: spacing.sm,
    },
    reviewTeacherInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    reviewAvatar: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: '#F59E0B',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: spacing.md,
    },
    reviewAvatarText: {
        fontSize: 18,
        fontWeight: '800',
        color: '#000',
    },
    reviewTeacher: {
        ...typography.bodyMedium,
        color: colors.text,
    },
    reviewSubject: {
        ...typography.caption,
        color: colors.textSecondary,
    },
    ratingPill: {
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.xs,
        borderRadius: borderRadius.full,
        borderWidth: 1,
    },
    ratingPillText: {
        fontSize: 13,
        fontWeight: '700',
    },
    reviewComment: {
        ...typography.bodySmall,
        color: colors.textSecondary,
        fontStyle: 'italic',
        paddingVertical: spacing.sm,
        paddingHorizontal: spacing.sm,
        backgroundColor: colors.surface,
        borderRadius: borderRadius.md,
        marginBottom: spacing.sm,
    },
    reviewFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    reviewStudent: {
        ...typography.caption,
        color: colors.textMuted,
    },
    reviewDate: {
        ...typography.caption,
        color: colors.textMuted,
    },

    // Empty
    emptyContainer: {
        alignItems: 'center',
        paddingVertical: spacing.xxl,
        paddingHorizontal: spacing.lg,
    },
    emptyIcon: {
        fontSize: 64,
        marginBottom: spacing.md,
    },
    emptyText: {
        ...typography.h3,
        color: colors.textSecondary,
    },
    emptySubtext: {
        ...typography.bodySmall,
        color: colors.textMuted,
        marginTop: spacing.sm,
        textAlign: 'center',
    },
    footer: {
        height: 100,
    },
});

export default FacultyRatingsScreen;
