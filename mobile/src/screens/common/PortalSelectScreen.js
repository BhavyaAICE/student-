import React, { useEffect, useRef, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    StatusBar,
    Animated,
    Image,
    Dimensions,
    Platform,
} from 'react-native';
import { FontAwesome5, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';

const { width, height } = Dimensions.get('window');

// ─── LinkedIn-Inspired Color Palette ───────────────────────────────────────
const C = {
    bg: '#0a0e17',          // near-black background
    bgCard: '#111827',          // card surface
    bgElevated: '#1a2436',          // elevated surface / dropdown bg
    border: 'rgba(255,255,255,0.08)',
    borderActive: 'rgba(10,102,194,0.7)',
    blue: '#0A66C2',          // LinkedIn blue
    blueLight: '#378fe9',          // lighter blue for gradients
    blueMuted: 'rgba(10,102,194,0.15)',
    bluePulse: 'rgba(10,102,194,0.08)',
    white: '#ffffff',
    textPrimary: '#e8eaf0',
    textSecondary: '#a0aec0',
    textMuted: '#6b7a99',
    gold: '#f5a623',
    goldMuted: 'rgba(245,166,35,0.12)',
    goldBorder: 'rgba(245,166,35,0.4)',
    green: '#5cb85c',
    separator: 'rgba(255,255,255,0.05)',
};

// ─── Role definitions ───────────────────────────────────────────────────────
const ROLES = [
    {
        id: 'student',
        label: 'Student',
        tagline: 'Learner & achiever',
        description: 'Access marks, attendance, timetable & assignments',
        icon: 'school',           // MaterialCommunity
        iconLib: 'mc',
        route: 'StudentLogin',
        accent: C.blue,
        accentMuted: 'rgba(10,102,194,0.15)',
    },
    {
        id: 'teacher',
        label: 'Teacher',
        tagline: 'Educator & mentor',
        description: 'Mark attendance, enter marks & manage classes',
        icon: 'chalkboard-teacher',
        iconLib: 'fa5',
        route: 'TeacherLogin',
        accent: '#16a34a',
        accentMuted: 'rgba(22,163,74,0.12)',
    },
    {
        id: 'admin',
        label: 'Admin / Staff',
        tagline: 'Institution management',
        description: 'Manage students, teachers, branches & more',
        icon: 'shield-account',
        iconLib: 'mc',
        route: 'AdminPortalSelect',
        accent: C.gold,
        accentMuted: C.goldMuted,
    },
];

// ─── Helper: render icon from correct library ───────────────────────────────
const RoleIcon = ({ role, size, color }) => {
    if (role.iconLib === 'mc') {
        return <MaterialCommunityIcons name={role.icon} size={size} color={color} />;
    }
    return <FontAwesome5 name={role.icon} size={size} color={color} />;
};

// ─── Single dropdown option (animated) ─────────────────────────────────────
const DropdownItem = ({ role, index, selected, onSelect, dropAnim }) => {
    const scaleAnim = useRef(new Animated.Value(1)).current;

    const itemTranslate = dropAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [-8 - index * 6, 0],
    });
    const itemOpacity = dropAnim.interpolate({
        inputRange: [index * 0.15, Math.min(index * 0.15 + 0.5, 1)],
        outputRange: [0, 1],
        extrapolate: 'clamp',
    });

    const isSelected = selected?.id === role.id;

    const onIn = () => Animated.spring(scaleAnim, { toValue: 0.975, useNativeDriver: true, friction: 10 }).start();
    const onOut = () => Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true, friction: 10 }).start();

    return (
        <Animated.View style={{
            opacity: itemOpacity,
            transform: [{ translateY: itemTranslate }, { scale: scaleAnim }],
        }}>
            <TouchableOpacity
                onPress={() => onSelect(role)}
                onPressIn={onIn}
                onPressOut={onOut}
                activeOpacity={1}
            >
                <View style={[
                    styles.dropItem,
                    isSelected && styles.dropItemSelected,
                    isSelected && { borderColor: role.accent, backgroundColor: role.accentMuted },
                ]}>
                    {/* Icon badge */}
                    <View style={[styles.dropIconBadge, { backgroundColor: role.accentMuted, borderColor: isSelected ? role.accent + '55' : 'transparent' }]}>
                        <RoleIcon role={role} size={20} color={isSelected ? role.accent : C.textSecondary} />
                    </View>

                    {/* Text */}
                    <View style={styles.dropTextBlock}>
                        <Text style={[styles.dropLabel, isSelected && { color: role.accent }]}>
                            {role.label}
                        </Text>
                        <Text style={styles.dropTagline}>{role.tagline}</Text>
                    </View>

                    {/* Check */}
                    {isSelected ? (
                        <View style={[styles.checkCircle, { backgroundColor: role.accent }]}>
                            <Ionicons name="checkmark" size={12} color="#fff" />
                        </View>
                    ) : (
                        <View style={styles.checkCircleEmpty} />
                    )}
                </View>
            </TouchableOpacity>
        </Animated.View>
    );
};

// ─── Main Screen ────────────────────────────────────────────────────────────
const PortalSelectScreen = ({ navigation }) => {
    const [selected, setSelected] = useState(null);
    const [dropOpen, setDropOpen] = useState(false);

    // Animations
    const mountAnim = useRef(new Animated.Value(0)).current;
    const dropAnim = useRef(new Animated.Value(0)).current;
    const dropHeight = useRef(new Animated.Value(0)).current;
    const pulseAnim = useRef(new Animated.Value(1)).current;
    const shimmerX = useRef(new Animated.Value(-width)).current;
    const btnAnim = useRef(new Animated.Value(0)).current;
    const chevAnim = useRef(new Animated.Value(0)).current;

    // Estimated height per item ~ 76px + gaps
    const ITEM_H = 78;
    const DROP_TOTAL = ROLES.length * ITEM_H + 16;

    // Mount animation
    useEffect(() => {
        Animated.timing(mountAnim, { toValue: 1, duration: 750, useNativeDriver: true }).start();

        // Pulsing glow on logo
        const pulse = () =>
            Animated.sequence([
                Animated.timing(pulseAnim, { toValue: 1.18, duration: 1800, useNativeDriver: true }),
                Animated.timing(pulseAnim, { toValue: 1, duration: 1800, useNativeDriver: true }),
            ]);
        Animated.loop(pulse()).start();
    }, []);

    // Run shimmer when selected
    useEffect(() => {
        if (!selected) return;
        shimmerX.setValue(-width);
        Animated.loop(
            Animated.timing(shimmerX, { toValue: width * 2, duration: 1800, useNativeDriver: true })
        ).start();
        return () => shimmerX.stopAnimation();
    }, [!!selected]);

    // Btn pop-in
    useEffect(() => {
        Animated.spring(btnAnim, {
            toValue: selected ? 1 : 0,
            friction: 6, tension: 55,
            useNativeDriver: true,
        }).start();
    }, [!!selected]);

    // Toggle dropdown
    const toggleDrop = () => {
        const opening = !dropOpen;
        setDropOpen(opening);

        Animated.spring(chevAnim, {
            toValue: opening ? 1 : 0,
            friction: 7, tension: 50,
            useNativeDriver: true,
        }).start();

        Animated.parallel([
            Animated.spring(dropAnim, {
                toValue: opening ? 1 : 0,
                friction: 8, tension: 45,
                useNativeDriver: true,
            }),
            Animated.spring(dropHeight, {
                toValue: opening ? 1 : 0,
                friction: 9, tension: 50,
                useNativeDriver: false,
            }),
        ]).start();
    };

    const handleSelect = (role) => {
        setSelected(role);
        // Close dropdown after short delay so user sees selection
        setTimeout(() => {
            toggleDrop();
        }, 220);
    };

    const handleContinue = () => {
        if (selected) navigation.navigate(selected.route);
    };

    // Derived animated values
    const heroTranslate = mountAnim.interpolate({ inputRange: [0, 1], outputRange: [40, 0] });
    const chevRotate = chevAnim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
    const dropHeightPx = dropHeight.interpolate({ inputRange: [0, 1], outputRange: [0, DROP_TOTAL] });
    const dropOpacity = dropHeight.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] });
    const btnScale = btnAnim.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] });
    const btnOpacity = btnAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 1] });

    return (
        <View style={styles.root}>
            <StatusBar barStyle="light-content" backgroundColor={C.bg} translucent />

            {/* ── Decorative background grid lines ── */}
            <View style={styles.gridBg} pointerEvents="none">
                {[...Array(6)].map((_, i) => (
                    <View key={i} style={[styles.gridLine, { top: (height / 6) * i }]} />
                ))}
                {[...Array(5)].map((_, i) => (
                    <View key={i} style={[styles.gridVLine, { left: (width / 5) * i }]} />
                ))}
            </View>

            {/* ── Blue glow orb top-right ── */}
            <View style={styles.glowOrb1} pointerEvents="none" />
            <View style={styles.glowOrb2} pointerEvents="none" />

            <SafeAreaView style={styles.safe}>

                {/* ──── HEADER ──────────────────────────────────── */}
                <Animated.View style={[styles.header, { opacity: mountAnim }]}>
                    <View style={styles.headerLeft}>
                        <Image
                            source={require('../../../assets/college-logo.jpg')}
                            style={styles.headerLogo}
                        />
                        <View>
                            <Text style={styles.headerInstitute}>Anand International College</Text>
                            <Text style={styles.headerSystem}>STUDENT ATTENDANCE SYSTEM</Text>
                        </View>
                    </View>
                    <View style={styles.liveBadge}>
                        <View style={styles.liveDot} />
                        <Text style={styles.liveText}>● LIVE</Text>
                    </View>
                </Animated.View>

                {/* ──── HERO ────────────────────────────────────── */}
                <Animated.View style={[styles.hero, {
                    opacity: mountAnim,
                    transform: [{ translateY: heroTranslate }],
                }]}>
                    {/* Pulsing glow ring behind logo */}
                    <View style={styles.logoPulseWrap}>
                        <Animated.View style={[styles.logoPulseRing, {
                            transform: [{ scale: pulseAnim }],
                            opacity: pulseAnim.interpolate({ inputRange: [1, 1.18], outputRange: [0.35, 0] }),
                        }]} />
                        <Animated.View style={[styles.logoPulseRing2, {
                            transform: [{ scale: pulseAnim }],
                        }]} />
                        <View style={styles.logoFrame}>
                            <Image
                                source={require('../../../assets/college-logo.jpg')}
                                style={styles.heroLogo}
                            />
                        </View>
                    </View>

                    {/* LinkedIn-style headline */}
                    <Text style={styles.heroGreeting}>Welcome.</Text>
                    <Text style={styles.heroHeadline}>
                        Sign in to your{'\n'}
                        <Text style={styles.heroAccent}>SAS Portal</Text>
                    </Text>

                    {/* Verified badge */}
                    <View style={styles.verifiedBadge}>
                        <MaterialCommunityIcons name="shield-check" size={12} color={C.blue} />
                        <Text style={styles.verifiedText}>Secure · Encrypted · Trusted</Text>
                    </View>
                </Animated.View>

                {/* ──── CUSTOM DROPDOWN ─────────────────────────── */}
                <Animated.View style={[styles.dropSection, { opacity: mountAnim }]}>

                    {/* Label */}
                    <Text style={styles.dropSectionLabel}>I am a...</Text>

                    {/* Trigger button */}
                    <TouchableOpacity
                        onPress={toggleDrop}
                        activeOpacity={0.85}
                        style={[
                            styles.dropTrigger,
                            dropOpen && styles.dropTriggerOpen,
                            selected && !dropOpen && { borderColor: selected.accent + '80' },
                        ]}
                    >
                        {selected ? (
                            <View style={styles.dropTriggerSelected}>
                                <View style={[styles.dropTriggerIconBadge, { backgroundColor: selected.accentMuted }]}>
                                    <RoleIcon role={selected} size={16} color={selected.accent} />
                                </View>
                                <View>
                                    <Text style={[styles.dropTriggerLabel, { color: selected.accent }]}>
                                        {selected.label}
                                    </Text>
                                    <Text style={styles.dropTriggerSub}>{selected.tagline}</Text>
                                </View>
                            </View>
                        ) : (
                            <Text style={styles.dropTriggerPlaceholder}>Select your role</Text>
                        )}
                        <Animated.View style={{ transform: [{ rotate: chevRotate }] }}>
                            <Ionicons name="chevron-down" size={18} color={dropOpen ? C.blue : C.textMuted} />
                        </Animated.View>
                    </TouchableOpacity>

                    {/* Dropdown panel */}
                    <Animated.View style={[styles.dropPanel, {
                        height: dropHeightPx,
                        opacity: dropOpacity,
                        overflow: 'hidden',
                    }]}>
                        <View style={styles.dropPanelInner}>
                            {ROLES.map((role, i) => (
                                <DropdownItem
                                    key={role.id}
                                    role={role}
                                    index={i}
                                    selected={selected}
                                    onSelect={handleSelect}
                                    dropAnim={dropAnim}
                                />
                            ))}
                        </View>
                    </Animated.View>

                </Animated.View>

                {/* ──── SELECTED ROLE CARD (mini info) ─────────── */}
                {selected && !dropOpen && (
                    <Animated.View style={[styles.selectedInfo, {
                        opacity: btnOpacity,
                        transform: [{ scale: btnAnim.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) }],
                    }]}>
                        <View style={[styles.selectedInfoBar, { backgroundColor: selected.accentMuted, borderColor: selected.accent + '40' }]}>
                            <RoleIcon role={selected} size={13} color={selected.accent} />
                            <Text style={[styles.selectedInfoText, { color: selected.accent }]}>
                                {selected.description}
                            </Text>
                        </View>
                    </Animated.View>
                )}

                {/* ──── CONTINUE BUTTON ─────────────────────────── */}
                <Animated.View style={[styles.btnWrap, {
                    opacity: btnOpacity,
                    transform: [{ scale: btnScale }],
                }]} pointerEvents={selected ? 'auto' : 'none'}>
                    <TouchableOpacity
                        onPress={handleContinue}
                        activeOpacity={0.88}
                        style={[
                            styles.continueBtn,
                            selected && { borderColor: selected.accent + '50' },
                            selected && { backgroundColor: selected.accent },
                        ]}
                    >
                        {/* Shimmer sweep */}
                        <Animated.View style={[styles.shimmer, {
                            transform: [{ translateX: shimmerX }, { skewX: '-20deg' }],
                        }]} pointerEvents="none" />

                        <Text style={styles.continueBtnText}>Continue to Portal</Text>
                        <View style={styles.continueBtnArrow}>
                            <Ionicons name="arrow-forward" size={15} color={C.white} />
                        </View>
                    </TouchableOpacity>
                </Animated.View>

                {/* ──── FOOTER ──────────────────────────────────── */}
                <Animated.View style={[styles.footer, { opacity: mountAnim }]}>
                    <Ionicons name="lock-closed" size={10} color={C.blue} />
                    <Text style={styles.footerText}>
                        Powered by the Dawns · V2.0.0
                    </Text>
                    <View style={styles.footerDot} />
                    <Text style={styles.footerText}>SAS PLATFORM</Text>
                </Animated.View>

            </SafeAreaView>
        </View>
    );
};

// ─── Styles ─────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({

    root: { flex: 1, backgroundColor: C.bg },
    safe: { flex: 1 },

    // Background decoration
    gridBg: { ...StyleSheet.absoluteFillObject, zIndex: 0 },
    gridLine: {
        position: 'absolute', left: 0, right: 0, height: 1,
        backgroundColor: 'rgba(255,255,255,0.025)',
    },
    gridVLine: {
        position: 'absolute', top: 0, bottom: 0, width: 1,
        backgroundColor: 'rgba(255,255,255,0.025)',
    },
    glowOrb1: {
        position: 'absolute', width: 280, height: 280,
        borderRadius: 140,
        top: -80, right: -80,
        backgroundColor: 'rgba(10,102,194,0.07)',
    },
    glowOrb2: {
        position: 'absolute', width: 200, height: 200,
        borderRadius: 100,
        bottom: 60, left: -60,
        backgroundColor: 'rgba(10,102,194,0.04)',
    },

    // Header
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingTop: Platform.OS === 'android' ? 14 : 8,
        paddingBottom: 14,
        borderBottomWidth: 1,
        borderBottomColor: C.border,
        zIndex: 10,
    },
    headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    headerLogo: { width: 30, height: 30, borderRadius: 15, borderWidth: 1, borderColor: C.border },
    headerInstitute: { fontSize: 11, fontWeight: '700', color: C.textPrimary, letterSpacing: 0.1 },
    headerSystem: { fontSize: 7.5, color: C.textMuted, letterSpacing: 2.5, marginTop: 1.5 },
    liveBadge: {
        flexDirection: 'row', alignItems: 'center', gap: 5,
        paddingHorizontal: 10, paddingVertical: 5,
        borderRadius: 20, borderWidth: 1, borderColor: 'rgba(92,184,92,0.3)',
        backgroundColor: 'rgba(92,184,92,0.08)',
    },
    liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.green },
    liveText: { fontSize: 9, color: C.green, fontWeight: '700', letterSpacing: 1 },

    // Hero
    hero: {
        alignItems: 'center',
        paddingTop: 30,
        paddingBottom: 24,
        zIndex: 1,
    },
    logoPulseWrap: { marginBottom: 22, alignItems: 'center', justifyContent: 'center' },
    logoPulseRing: {
        position: 'absolute',
        width: 110, height: 110, borderRadius: 55,
        backgroundColor: C.bluePulse,
        borderWidth: 1, borderColor: 'rgba(10,102,194,0.2)',
    },
    logoPulseRing2: {
        position: 'absolute',
        width: 90, height: 90, borderRadius: 45,
        backgroundColor: 'rgba(10,102,194,0.06)',
    },
    logoFrame: {
        width: 76, height: 76, borderRadius: 38,
        borderWidth: 2.5, borderColor: C.blue,
        shadowColor: C.blue,
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.55, shadowRadius: 20, elevation: 10,
        backgroundColor: C.bgCard,
        justifyContent: 'center', alignItems: 'center',
    },
    heroLogo: { width: 68, height: 68, borderRadius: 34 },
    heroGreeting: {
        fontSize: 14, fontWeight: '400', color: C.textMuted,
        letterSpacing: 3, textTransform: 'uppercase', marginBottom: 6,
    },
    heroHeadline: {
        fontSize: 28, fontWeight: '800', color: C.textPrimary,
        textAlign: 'center', lineHeight: 36, letterSpacing: -0.5,
        marginBottom: 12,
    },
    heroAccent: { color: C.blue },
    verifiedBadge: {
        flexDirection: 'row', alignItems: 'center', gap: 6,
        paddingHorizontal: 14, paddingVertical: 6,
        borderRadius: 20, borderWidth: 1, borderColor: 'rgba(10,102,194,0.25)',
        backgroundColor: C.blueMuted,
    },
    verifiedText: { fontSize: 11, color: C.blue, fontWeight: '600', letterSpacing: 0.3 },

    // Dropdown section
    dropSection: {
        paddingHorizontal: 20,
        zIndex: 100,
    },
    dropSectionLabel: {
        fontSize: 12, fontWeight: '600', color: C.textMuted,
        letterSpacing: 1.5, textTransform: 'uppercase',
        marginBottom: 10,
    },

    // Trigger button
    dropTrigger: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        backgroundColor: C.bgCard,
        borderWidth: 1.5, borderColor: C.border,
        borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14,
    },
    dropTriggerOpen: {
        borderColor: C.blue,
        borderBottomLeftRadius: 0, borderBottomRightRadius: 0,
        borderBottomWidth: 0,
        backgroundColor: C.bgElevated,
    },
    dropTriggerSelected: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    dropTriggerIconBadge: {
        width: 32, height: 32, borderRadius: 8,
        justifyContent: 'center', alignItems: 'center',
    },
    dropTriggerLabel: { fontSize: 15, fontWeight: '700', color: C.textPrimary },
    dropTriggerSub: { fontSize: 11, color: C.textMuted, marginTop: 1 },
    dropTriggerPlaceholder: { fontSize: 15, color: C.textMuted, fontWeight: '400' },

    // Dropdown panel
    dropPanel: {
        backgroundColor: C.bgElevated,
        borderWidth: 1.5, borderTopWidth: 0,
        borderColor: C.blue,
        borderBottomLeftRadius: 14, borderBottomRightRadius: 14,
        overflow: 'hidden',
    },
    dropPanelInner: { padding: 8, gap: 4 },

    // Dropdown item
    dropItem: {
        flexDirection: 'row', alignItems: 'center',
        gap: 12, padding: 12,
        borderRadius: 10,
        borderWidth: 1, borderColor: 'transparent',
        backgroundColor: 'transparent',
    },
    dropItemSelected: {
        borderWidth: 1,
    },
    dropIconBadge: {
        width: 40, height: 40, borderRadius: 10,
        borderWidth: 1,
        justifyContent: 'center', alignItems: 'center',
    },
    dropTextBlock: { flex: 1 },
    dropLabel: { fontSize: 14, fontWeight: '700', color: C.textPrimary, marginBottom: 2 },
    dropTagline: { fontSize: 11, color: C.textMuted, fontWeight: '400' },
    checkCircle: {
        width: 22, height: 22, borderRadius: 11,
        justifyContent: 'center', alignItems: 'center',
    },
    checkCircleEmpty: {
        width: 22, height: 22, borderRadius: 11,
        borderWidth: 1.5, borderColor: C.border,
    },

    // Selected info bar
    selectedInfo: { paddingHorizontal: 20, paddingTop: 10, zIndex: 1 },
    selectedInfoBar: {
        flexDirection: 'row', alignItems: 'center', gap: 8,
        paddingHorizontal: 14, paddingVertical: 9,
        borderRadius: 10, borderWidth: 1,
    },
    selectedInfoText: { fontSize: 11.5, fontWeight: '400', lineHeight: 16, flex: 1 },

    // Continue button
    btnWrap: { paddingHorizontal: 20, paddingTop: 16, zIndex: 1 },
    continueBtn: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
        backgroundColor: C.blue,
        borderRadius: 14, paddingVertical: 16,
        borderWidth: 1, borderColor: 'transparent',
        overflow: 'hidden',
        shadowColor: C.blue,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.45, shadowRadius: 16, elevation: 8,
    },
    continueBtnText: {
        fontSize: 15.5, fontWeight: '800', color: C.white, letterSpacing: 0.3,
    },
    continueBtnArrow: {
        marginLeft: 10,
        width: 26, height: 26, borderRadius: 13,
        backgroundColor: 'rgba(255,255,255,0.2)',
        justifyContent: 'center', alignItems: 'center',
    },
    shimmer: {
        position: 'absolute',
        top: 0, bottom: 0,
        width: 60,
        backgroundColor: 'rgba(255,255,255,0.12)',
    },

    // Footer
    footer: {
        position: 'absolute', bottom: 0, left: 0, right: 0,
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
        gap: 6, paddingVertical: 14,
        borderTopWidth: 1, borderTopColor: C.border,
        backgroundColor: C.bg,
    },
    footerDot: { width: 3, height: 3, borderRadius: 1.5, backgroundColor: C.textMuted },
    footerText: { fontSize: 10, color: C.textMuted, letterSpacing: 0.5 },
});

export default PortalSelectScreen;