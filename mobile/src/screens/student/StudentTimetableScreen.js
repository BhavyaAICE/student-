import React, { useState, useEffect, useRef, useCallback } from 'react';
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
    Dimensions
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import { getStudentTimetable, getStudentSession, checkStudentTimetableVersion } from '../../services/api';
import { useFocusEffect } from '@react-navigation/native';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_INITIALS = ['M', 'T', 'W', 'T', 'F', 'S'];
const { width } = Dimensions.get('window');

// Accent colors for each class slot to add visual variety
const SLOT_ACCENTS = [
    '#6366F1', // Indigo
    '#8B5CF6', // Violet
    '#EC4899', // Pink
    '#14B8A6', // Teal
    '#F59E0B', // Amber
    '#3B82F6', // Blue
    '#10B981', // Emerald
    '#F97316', // Orange
];

const StudentTimetableScreen = ({ navigation }) => {
    const [loading, setLoading] = useState(true);
    const [slots, setSlots] = useState([]);
    const [entries, setEntries] = useState([]);
    const [selectedDay, setSelectedDay] = useState(new Date().getDay() - 1);
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(30)).current;
    const cardAnims = useRef([]);
    const timetableVersionRef = useRef(0);
    const pollingIntervalRef = useRef(null);
    const collegeIdRef = useRef(null);

    // Validate day index (0-5), fallback to Monday if Sunday (6 or -1)
    useEffect(() => {
        const today = new Date().getDay() - 1;
        if (today < 0 || today > 5) setSelectedDay(0);
        else setSelectedDay(today);
    }, []);

    useEffect(() => {
        loadTimetable();
        Animated.parallel([
            Animated.timing(fadeAnim, {
                toValue: 1,
                duration: 600,
                useNativeDriver: true,
            }),
            Animated.timing(slideAnim, {
                toValue: 0,
                duration: 600,
                useNativeDriver: true,
            }),
        ]).start();
    }, []);

    useFocusEffect(
        useCallback(() => {
            loadTimetable();

            // Start polling for timetable version changes every 30 seconds
            const startPolling = async () => {
                const session = await getStudentSession();
                if (!session?.collegeId) return;
                collegeIdRef.current = session.collegeId;

                pollingIntervalRef.current = setInterval(async () => {
                    try {
                        const data = await checkStudentTimetableVersion(collegeIdRef.current);
                        if (data.version !== timetableVersionRef.current && timetableVersionRef.current !== 0) {
                            // Version changed — reload timetable silently
                            loadTimetable();
                        }
                    } catch (e) {
                        // Silently ignore polling errors
                    }
                }, 30000);
            };
            startPolling();

            return () => {
                if (pollingIntervalRef.current) {
                    clearInterval(pollingIntervalRef.current);
                    pollingIntervalRef.current = null;
                }
            };
        }, [])
    );

    // Admin screen uses 0=Monday, 1=Tuesday, etc. Match that numbering.
    const getBackendDay = () => selectedDay;

    const getEntries = (day, slotId) => {
        return entries.filter(e => e.day === day && e.slot_id === slotId);
    };

    // Filter slots to only show the ones for the selected day
    const filteredSlots = slots.filter(s => s.day === getBackendDay() || s.day === null || s.day === undefined);

    // Animate cards whenever selectedDay changes
    useEffect(() => {
        if (filteredSlots.length > 0) {
            animateCards();
        }
    }, [selectedDay, filteredSlots.length]);

    const animateCards = () => {
        cardAnims.current = filteredSlots.map(() => new Animated.Value(0));
        const animations = cardAnims.current.map((anim, i) =>
            Animated.timing(anim, {
                toValue: 1,
                duration: 350,
                delay: i * 60,
                useNativeDriver: true,
            })
        );
        Animated.stagger(40, animations).start();
    };

    const loadTimetable = async () => {
        try {
            const session = await getStudentSession();
            const data = await getStudentTimetable(session.collegeId);
            setSlots(data.slots || []);
            setEntries(data.entries || []);
            // Track version for auto-refresh polling
            if (data.version !== undefined) {
                timetableVersionRef.current = data.version;
            }
        } catch (error) {
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    const getAccentColor = (index) => SLOT_ACCENTS[index % SLOT_ACCENTS.length];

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
                    <View style={{ flex: 1 }}>
                        <Text style={styles.headerTitle}>My Schedule</Text>
                        <Text style={styles.headerSubtitle}>Weekly Timetable</Text>
                    </View>
                </View>

                {/* Premium Day Selector */}
                <View style={styles.daySelectorContainer}>
                    <View style={styles.daySelectorRow}>
                        {DAYS.map((day, index) => {
                            const isSelected = selectedDay === index;
                            const isToday = (new Date().getDay() - 1) === index;
                            return (
                                <TouchableOpacity
                                    key={day}
                                    onPress={() => setSelectedDay(index)}
                                    activeOpacity={0.7}
                                    style={[
                                        styles.dayPill,
                                        isSelected && styles.dayPillSelected,
                                    ]}
                                >
                                    {isSelected ? (
                                        <LinearGradient
                                            colors={['rgba(255,255,255,0.95)', 'rgba(255,255,255,0.85)']}
                                            style={styles.dayPillGradient}
                                        >
                                            <Text style={styles.dayInitialSelected}>{DAY_INITIALS[index]}</Text>
                                            <Text style={styles.dayNameSelected}>{DAY_SHORT[index]}</Text>
                                        </LinearGradient>
                                    ) : (
                                        <View style={styles.dayPillInner}>
                                            <Text style={[styles.dayInitial, isToday && styles.dayInitialToday]}>
                                                {DAY_INITIALS[index]}
                                            </Text>
                                            <Text style={[styles.dayName, isToday && styles.dayNameToday]}>
                                                {DAY_SHORT[index]}
                                            </Text>
                                            {isToday && <View style={styles.todayDot} />}
                                        </View>
                                    )}
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </View>
            </SafeAreaView>
        </LinearGradient>
    );

    const renderTimelineItem = (slot, index) => {
        const slotEntries = getEntries(getBackendDay(), slot.id);
        const isBreak = slot.type === 'break' || slot.type === 'lunch';
        const accent = getAccentColor(index);
        const cardAnim = cardAnims.current[index];

        const animStyle = cardAnim ? {
            opacity: cardAnim,
            transform: [
                {
                    translateY: cardAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [20, 0],
                    }),
                },
                {
                    scale: cardAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0.95, 1],
                    }),
                },
            ],
        } : {};

        return (
            <Animated.View key={slot.id} style={[styles.timelineItem, animStyle]}>
                {/* Time Column */}
                <View style={styles.timeColumn}>
                    <Text style={styles.startTime}>{slot.start}</Text>
                    <View style={styles.timelineTrack}>
                        <View style={[styles.timelineDot, { backgroundColor: isBreak ? colors.textMuted : accent }]} />
                        {index < slots.length - 1 && (
                            <View style={[
                                styles.timelineLine,
                                isBreak && styles.timelineLineBreak,
                                !isBreak && { backgroundColor: accent, opacity: 0.2 },
                            ]} />
                        )}
                    </View>
                    <Text style={styles.endTime}>{slot.end}</Text>
                </View>

                {/* Content Card */}
                <View style={styles.contentColumn}>
                    {isBreak ? (
                        <View style={styles.breakCard}>
                            <View style={styles.breakIconRow}>
                                <Text style={styles.breakIcon}>
                                    {slot.type === 'lunch' ? '🍽️' : '☕'}
                                </Text>
                                <Text style={styles.breakLabel}>
                                    {slot.type === 'lunch' ? 'Lunch Break' : 'Short Break'}
                                </Text>
                            </View>
                            <Text style={styles.breakTime}>
                                {slot.start} – {slot.end}
                            </Text>
                        </View>
                    ) : (
                        slotEntries.length > 0 ? (
                            <View style={styles.classCard}>
                                <View style={[styles.classCardAccent, { backgroundColor: accent }]} />
                                <View style={styles.classCardBody}>
                                    {slotEntries.map((entry, eIdx) => (
                                        <View key={entry.id || eIdx} style={[
                                            eIdx > 0 && { borderTopWidth: 1, borderTopColor: '#f0f0f0', paddingTop: 8, marginTop: 8 }
                                        ]}>
                                            {entry.batch && (
                                                <View style={[styles.batchBadge, { backgroundColor: accent + '20' }]}>
                                                    <Text style={[styles.batchBadgeText, { color: accent }]}>
                                                        {entry.batch}
                                                    </Text>
                                                </View>
                                            )}
                                            <View style={styles.classHeader}>
                                                <Text style={styles.subjectText} numberOfLines={1}>
                                                    {entry.subject_name}
                                                </Text>
                                                {entry.room && (
                                                    <View style={[styles.roomBadge, { backgroundColor: accent + '20' }]}>
                                                        <Text style={[styles.roomText, { color: accent }]}>
                                                            {entry.room}
                                                        </Text>
                                                    </View>
                                                )}
                                            </View>
                                            <View style={styles.classDetails}>
                                                <Text style={styles.teacherText}>👤  {entry.teacher_name}</Text>
                                            </View>
                                        </View>
                                    ))}
                                    <View style={styles.classFooter}>
                                        <View style={[styles.slotBadge, { backgroundColor: accent + '15' }]}>
                                            <Text style={[styles.slotBadgeText, { color: accent }]}>
                                                {slot.name}
                                            </Text>
                                        </View>
                                        <Text style={styles.durationText}>
                                            {slot.start} – {slot.end}
                                        </Text>
                                    </View>
                                </View>
                            </View>
                        ) : (
                            <View style={styles.freeCard}>
                                <Text style={styles.freeIcon}>📖</Text>
                                <View>
                                    <Text style={styles.freeTitle}>Free Period</Text>
                                    <Text style={styles.freeSubtitle}>
                                        {slot.start} – {slot.end}
                                    </Text>
                                </View>
                            </View>
                        )
                    )}
                </View>
            </Animated.View>
        );
    };

    if (loading) {
        return (
            <View style={styles.loadingContainer}>
                <LinearGradient
                    colors={colors.studentGradient}
                    style={styles.loadingGradient}
                >
                    <ActivityIndicator size="large" color="#FFF" />
                    <Text style={styles.loadingText}>Loading Schedule...</Text>
                </LinearGradient>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor={colors.student} />
            {renderHeader()}

            {/* Day label banner */}
            <View style={styles.dayBanner}>
                <Text style={styles.dayBannerText}>{DAYS[selectedDay]}</Text>
                <View style={styles.dayBannerLine} />
                <Text style={styles.dayBannerCount}>
                    {filteredSlots.filter(s => s.type !== 'break' && s.type !== 'lunch').length} classes
                </Text>
            </View>

            <Animated.ScrollView
                style={[styles.mainScroll, { opacity: fadeAnim, transform: [{ translateY: slideAnim }] }]}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                {filteredSlots.length === 0 ? (
                    <View style={styles.emptyState}>
                        <Text style={styles.emptyIcon}>📅</Text>
                        <Text style={styles.emptyTitle}>No Schedule Yet</Text>
                        <Text style={styles.emptySubtitle}>
                            The timetable hasn't been published yet.{'\n'}Check back later!
                        </Text>
                    </View>
                ) : (
                    <View style={styles.timelineContainer}>
                        {filteredSlots.map((slot, index) => renderTimelineItem(slot, index))}
                    </View>
                )}

                <View style={{ height: 100 }} />
            </Animated.ScrollView>
        </View>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    loadingContainer: { flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' },
    loadingGradient: {
        width: 180,
        height: 180,
        borderRadius: 90,
        justifyContent: 'center',
        alignItems: 'center',
    },
    loadingText: {
        color: '#FFF',
        marginTop: 16,
        fontSize: 14,
        fontWeight: '600',
        letterSpacing: 0.5,
    },

    // ── Header ──────────────────────────────
    headerGradient: {
        paddingTop: StatusBar.currentHeight || 40,
        paddingBottom: spacing.md,
        borderBottomLeftRadius: 28,
        borderBottomRightRadius: 28,
        ...shadows.lg,
    },
    headerContent: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: spacing.lg,
        marginBottom: spacing.md,
    },
    backButton: {
        width: 42,
        height: 42,
        borderRadius: 14,
        backgroundColor: 'rgba(255,255,255,0.18)',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: spacing.md,
    },
    backText: { color: '#FFF', fontSize: 22, fontWeight: 'bold', marginTop: -2 },
    headerTitle: {
        fontSize: 24,
        fontWeight: '800',
        color: '#FFF',
        letterSpacing: -0.3,
    },
    headerSubtitle: {
        fontSize: 13,
        color: 'rgba(255,255,255,0.7)',
        marginTop: 2,
        fontWeight: '500',
    },

    // ── Day Selector (Pill Grid) ────────────
    daySelectorContainer: {
        paddingHorizontal: spacing.lg,
        marginTop: spacing.xs,
    },
    daySelectorRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        backgroundColor: 'rgba(0,0,0,0.15)',
        borderRadius: 16,
        padding: 4,
    },
    dayPill: {
        flex: 1,
        alignItems: 'center',
        borderRadius: 14,
        marginHorizontal: 2,
        overflow: 'hidden',
    },
    dayPillSelected: {
        // shadow handled by gradient child
    },
    dayPillGradient: {
        width: '100%',
        alignItems: 'center',
        paddingVertical: 8,
        borderRadius: 14,
    },
    dayPillInner: {
        alignItems: 'center',
        paddingVertical: 8,
    },
    dayInitial: {
        fontSize: 16,
        fontWeight: '700',
        color: 'rgba(255,255,255,0.5)',
    },
    dayInitialToday: {
        color: 'rgba(255,255,255,0.9)',
    },
    dayInitialSelected: {
        fontSize: 16,
        fontWeight: '800',
        color: colors.student,
    },
    dayName: {
        fontSize: 9,
        fontWeight: '600',
        color: 'rgba(255,255,255,0.35)',
        marginTop: 2,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    dayNameToday: {
        color: 'rgba(255,255,255,0.7)',
    },
    dayNameSelected: {
        fontSize: 9,
        fontWeight: '700',
        color: colors.student,
        marginTop: 2,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    todayDot: {
        width: 4,
        height: 4,
        borderRadius: 2,
        backgroundColor: '#FCD34D',
        marginTop: 4,
    },

    // ── Day Banner ──────────────────────────
    dayBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.md,
        paddingBottom: spacing.xs,
    },
    dayBannerText: {
        fontSize: 18,
        fontWeight: '700',
        color: colors.text,
    },
    dayBannerLine: {
        flex: 1,
        height: 1,
        backgroundColor: colors.glassBorder,
        marginHorizontal: spacing.md,
    },
    dayBannerCount: {
        fontSize: 13,
        fontWeight: '600',
        color: colors.textMuted,
    },

    // ── Main Scroll ─────────────────────────
    mainScroll: { flex: 1 },
    scrollContent: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },

    // ── Timeline ────────────────────────────
    timelineContainer: {
        paddingBottom: spacing.xxl,
    },
    timelineItem: {
        flexDirection: 'row',
        marginBottom: spacing.sm,
        minHeight: 80,
    },
    timeColumn: {
        width: 56,
        alignItems: 'center',
        paddingTop: 14,
    },
    startTime: {
        color: colors.text,
        fontWeight: '700',
        fontSize: 13,
        letterSpacing: 0.3,
    },
    endTime: {
        color: colors.textMuted,
        fontSize: 11,
        marginTop: 2,
    },
    timelineTrack: {
        alignItems: 'center',
        flex: 1,
        marginVertical: 6,
    },
    timelineDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
        borderWidth: 2,
        borderColor: colors.background,
    },
    timelineLine: {
        flex: 1,
        width: 2,
        backgroundColor: colors.glassBorder,
        marginTop: 2,
        borderRadius: 1,
    },
    timelineLineBreak: {
        backgroundColor: colors.textMuted,
        opacity: 0.3,
    },

    // ── Class Card ──────────────────────────
    contentColumn: {
        flex: 1,
        paddingLeft: spacing.sm,
    },
    classCard: {
        backgroundColor: colors.card,
        borderRadius: 16,
        flexDirection: 'row',
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: colors.glassBorder,
        ...shadows.sm,
    },
    classCardAccent: {
        width: 4,
        borderTopLeftRadius: 16,
        borderBottomLeftRadius: 16,
    },
    classCardBody: {
        flex: 1,
        padding: 14,
    },
    classHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 6,
    },
    subjectText: {
        fontSize: 16,
        fontWeight: '700',
        color: colors.text,
        flex: 1,
        marginRight: 8,
    },
    roomBadge: {
        paddingHorizontal: 10,
        paddingVertical: 3,
        borderRadius: 8,
    },
    roomText: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 0.5,
    },
    classDetails: {
        marginBottom: 8,
    },
    teacherText: {
        fontSize: 13,
        color: colors.textSecondary,
        fontWeight: '500',
    },
    classFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    slotBadge: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 8,
    },
    slotBadgeText: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 0.5,
    },
    durationText: {
        fontSize: 11,
        color: colors.textMuted,
        fontWeight: '500',
    },
    batchBadge: {
        alignSelf: 'flex-start',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 6,
        marginBottom: 4,
    },
    batchBadgeText: {
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 0.6,
        textTransform: 'uppercase',
    },

    // ── Break Card ──────────────────────────
    breakCard: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 14,
        backgroundColor: 'rgba(255,255,255,0.03)',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.06)',
        borderStyle: 'dashed',
    },
    breakIconRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    breakIcon: {
        fontSize: 18,
        marginRight: 8,
    },
    breakLabel: {
        color: colors.textMuted,
        fontWeight: '600',
        fontSize: 13,
        letterSpacing: 0.5,
    },
    breakTime: {
        color: colors.textMuted,
        fontSize: 11,
        fontWeight: '500',
    },

    // ── Free Period Card ────────────────────
    freeCard: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 16,
        backgroundColor: 'rgba(99, 102, 241, 0.04)',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: 'rgba(99, 102, 241, 0.1)',
    },
    freeIcon: {
        fontSize: 22,
        marginRight: 12,
    },
    freeTitle: {
        color: colors.textSecondary,
        fontWeight: '600',
        fontSize: 14,
    },
    freeSubtitle: {
        color: colors.textMuted,
        fontSize: 11,
        marginTop: 2,
    },

    // ── Empty State ─────────────────────────
    emptyState: {
        alignItems: 'center',
        marginTop: 80,
        paddingHorizontal: spacing.xl,
    },
    emptyIcon: {
        fontSize: 56,
        marginBottom: 16,
    },
    emptyTitle: {
        fontSize: 20,
        fontWeight: '700',
        color: colors.text,
        marginBottom: 8,
    },
    emptySubtitle: {
        fontSize: 14,
        color: colors.textMuted,
        textAlign: 'center',
        lineHeight: 22,
    },
});

export default StudentTimetableScreen;
