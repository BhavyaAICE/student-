import React, { useEffect, useRef } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    StatusBar,
    Animated,
    Dimensions,
    Platform,
} from 'react-native';
import { FontAwesome5, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';

const { width } = Dimensions.get('window');

// ─── LinkedIn Color Palette (matches PortalSelectScreen) ────────────────────
const C = {
    bg: '#0a0e17',
    bgCard: '#111827',
    bgElevated: '#1a2436',
    border: 'rgba(255,255,255,0.08)',
    blue: '#0A66C2',
    blueLight: '#378fe9',
    blueMuted: 'rgba(10,102,194,0.15)',
    white: '#ffffff',
    textPrimary: '#e8eaf0',
    textSecondary: '#a0aec0',
    textMuted: '#6b7a99',
    gold: '#f5a623',
    goldMuted: 'rgba(245,166,35,0.12)',
    goldBorder: 'rgba(245,166,35,0.4)',
    separator: 'rgba(255,255,255,0.05)',
};

// ─── Portal tile data ────────────────────────────────────────────────────────
const ADMIN_PORTALS = [
    {
        id: 'admin',
        title: 'Admin',
        tagline: 'Institution Management',
        description: 'Manage students, teachers, branches, timetables & more',
        icon: 'shield-account',
        iconLib: 'mc',
        accent: C.blue,
        accentMuted: C.blueMuted,
        accentBorder: 'rgba(10,102,194,0.4)',
        route: 'AdminLogin',
        delay: 180,
    },
    {
        id: 'superadmin',
        title: 'Super Admin',
        tagline: 'Full System Control',
        description: 'Complete system access, analytics, data logs & platform settings',
        icon: 'university',
        iconLib: 'fa5',
        accent: C.gold,
        accentMuted: C.goldMuted,
        accentBorder: C.goldBorder,
        route: 'SuperAdminLogin',
        delay: 300,
    },
];

// ─── Portal Tile Component ───────────────────────────────────────────────────
const PortalTile = ({ portal, onPress }) => {
    const entryAnim = useRef(new Animated.Value(0)).current;
    const scaleAnim = useRef(new Animated.Value(1)).current;
    const glowAnim = useRef(new Animated.Value(0.6)).current;

    useEffect(() => {
        // Entry animation
        Animated.spring(entryAnim, {
            toValue: 1,
            delay: portal.delay,
            friction: 8, tension: 45,
            useNativeDriver: true,
        }).start();

        // Subtle glow pulse on the accent icon
        Animated.loop(
            Animated.sequence([
                Animated.timing(glowAnim, { toValue: 1, duration: 2000, useNativeDriver: true }),
                Animated.timing(glowAnim, { toValue: 0.6, duration: 2000, useNativeDriver: true }),
            ])
        ).start();
    }, []);

    const translateY = entryAnim.interpolate({ inputRange: [0, 1], outputRange: [50, 0] });
    const opacity = entryAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 1] });

    const onIn = () => Animated.spring(scaleAnim, { toValue: 0.97, useNativeDriver: true, friction: 10 }).start();
    const onOut = () => Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true, friction: 10 }).start();

    return (
        <Animated.View style={{ opacity, transform: [{ translateY }, { scale: scaleAnim }] }}>
            <TouchableOpacity
                onPress={() => onPress(portal.route)}
                onPressIn={onIn}
                onPressOut={onOut}
                activeOpacity={1}
            >
                <View style={[styles.tile, {
                    borderColor: portal.accentBorder,
                    backgroundColor: portal.accentMuted,
                }]}>
                    {/* Top accent line */}
                    <View style={[styles.tileTopLine, { backgroundColor: portal.accent }]} />

                    <View style={styles.tileBody}>
                        {/* Animated icon badge */}
                        <Animated.View style={[styles.tileIconWrap, {
                            backgroundColor: portal.accentMuted,
                            borderColor: portal.accentBorder,
                            opacity: glowAnim,
                        }]}>
                            <View style={[styles.tileIconInner, { backgroundColor: portal.accent + '22' }]}>
                                {portal.iconLib === 'mc' ? (
                                    <MaterialCommunityIcons name={portal.icon} size={30} color={portal.accent} />
                                ) : (
                                    <FontAwesome5 name={portal.icon} size={26} color={portal.accent} />
                                )}
                            </View>
                        </Animated.View>

                        {/* Text */}
                        <View style={styles.tileTextWrap}>
                            <View style={styles.tileTitleRow}>
                                <Text style={[styles.tileTitle, { color: portal.accent }]}>{portal.title}</Text>
                                <View style={[styles.tileBadge, { backgroundColor: portal.accent + '22', borderColor: portal.accentBorder }]}>
                                    <Text style={[styles.tileBadgeText, { color: portal.accent }]}>{portal.tagline}</Text>
                                </View>
                            </View>
                            <Text style={styles.tileDesc}>{portal.description}</Text>
                        </View>

                        {/* Arrow */}
                        <View style={[styles.tileArrow, { borderColor: portal.accentBorder, backgroundColor: portal.accent + '18' }]}>
                            <Ionicons name="arrow-forward" size={16} color={portal.accent} />
                        </View>
                    </View>
                </View>
            </TouchableOpacity>
        </Animated.View>
    );
};

// ─── Main Screen ─────────────────────────────────────────────────────────────
const AdminPortalScreen = ({ navigation }) => {
    const mountAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        Animated.timing(mountAnim, { toValue: 1, duration: 600, useNativeDriver: true }).start();
    }, []);

    const heroTranslate = mountAnim.interpolate({ inputRange: [0, 1], outputRange: [30, 0] });

    return (
        <View style={styles.root}>
            <StatusBar barStyle="light-content" backgroundColor={C.bg} translucent />

            {/* Background grid */}
            <View style={styles.gridBg} pointerEvents="none">
                {[...Array(5)].map((_, i) => (
                    <View key={'h' + i} style={[styles.gridH, { top: `${i * 25}%` }]} />
                ))}
            </View>
            <View style={styles.glowOrb} pointerEvents="none" />

            <SafeAreaView style={styles.safe}>

                {/* Header */}
                <Animated.View style={[styles.header, { opacity: mountAnim }]}>
                    <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                        <View style={styles.backIconWrap}>
                            <Ionicons name="arrow-back" size={16} color={C.textPrimary} />
                        </View>
                        <Text style={styles.backText}>Back</Text>
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>Staff Portal</Text>
                    <View style={{ width: 70 }} />
                </Animated.View>

                {/* Hero */}
                <Animated.View style={[styles.hero, {
                    opacity: mountAnim,
                    transform: [{ translateY: heroTranslate }],
                }]}>
                    <View style={styles.heroIconWrap}>
                        <View style={styles.heroIconGlow} />
                        <View style={styles.heroIconFrame}>
                            <MaterialCommunityIcons name="shield-account" size={34} color={C.blue} />
                        </View>
                    </View>
                    <Text style={styles.heroTitle}>Choose{'\n'}<Text style={styles.heroAccent}>Access Level</Text></Text>
                    <Text style={styles.heroSub}>
                        Select your admin role to proceed{'\n'}to the appropriate portal.
                    </Text>
                </Animated.View>

                {/* Divider */}
                <Animated.View style={[styles.divider, { opacity: mountAnim }]}>
                    <View style={styles.dividerLine} />
                    <Text style={styles.dividerText}>SELECT PORTAL</Text>
                    <View style={styles.dividerLine} />
                </Animated.View>

                {/* Portal tiles */}
                <View style={styles.tiles}>
                    {ADMIN_PORTALS.map(p => (
                        <PortalTile key={p.id} portal={p} onPress={(route) => navigation.navigate(route)} />
                    ))}
                </View>

                {/* Footer */}
                <Animated.View style={[styles.footer, { opacity: mountAnim }]}>
                    <Ionicons name="lock-closed" size={10} color={C.blue} />
                    <Text style={styles.footerText}>Secure Access · V2.0.0 · SAS Platform</Text>
                </Animated.View>

            </SafeAreaView>
        </View>
    );
};

// ─── Styles ──────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: C.bg },
    safe: { flex: 1 },

    gridBg: { ...StyleSheet.absoluteFillObject, zIndex: 0 },
    gridH: {
        position: 'absolute', left: 0, right: 0, height: 1,
        backgroundColor: 'rgba(255,255,255,0.025)',
    },
    glowOrb: {
        position: 'absolute', width: 260, height: 260,
        borderRadius: 130, top: -60, right: -80,
        backgroundColor: 'rgba(10,102,194,0.06)',
    },

    // Header
    header: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: 18,
        paddingTop: Platform.OS === 'android' ? 14 : 8,
        paddingBottom: 14,
        borderBottomWidth: 1, borderBottomColor: C.border,
        zIndex: 10,
    },
    backBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, width: 70 },
    backIconWrap: {
        width: 30, height: 30, borderRadius: 15,
        backgroundColor: 'rgba(255,255,255,0.06)',
        borderWidth: 1, borderColor: C.border,
        justifyContent: 'center', alignItems: 'center',
    },
    backText: { fontSize: 13, color: C.textSecondary, fontWeight: '500' },
    headerTitle: { fontSize: 15, fontWeight: '700', color: C.textPrimary, letterSpacing: 0.1 },

    // Hero
    hero: { alignItems: 'center', paddingVertical: 30, zIndex: 1 },
    heroIconWrap: { marginBottom: 20, alignItems: 'center', justifyContent: 'center' },
    heroIconGlow: {
        position: 'absolute', width: 90, height: 90, borderRadius: 45,
        backgroundColor: 'rgba(10,102,194,0.1)',
    },
    heroIconFrame: {
        width: 68, height: 68, borderRadius: 18,
        backgroundColor: 'rgba(10,102,194,0.12)',
        borderWidth: 1.5, borderColor: 'rgba(10,102,194,0.35)',
        justifyContent: 'center', alignItems: 'center',
        shadowColor: C.blue,
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.5, shadowRadius: 16, elevation: 8,
    },
    heroTitle: {
        fontSize: 26, fontWeight: '800', color: C.textPrimary,
        textAlign: 'center', lineHeight: 34, letterSpacing: -0.3, marginBottom: 10,
    },
    heroAccent: { color: C.blue },
    heroSub: {
        fontSize: 13.5, color: C.textMuted, textAlign: 'center',
        lineHeight: 20, fontWeight: '400',
    },

    // Divider
    divider: {
        flexDirection: 'row', alignItems: 'center',
        paddingHorizontal: 20, marginBottom: 18, zIndex: 1,
    },
    dividerLine: { flex: 1, height: 1, backgroundColor: C.separator },
    dividerText: {
        fontSize: 9, color: C.textMuted, fontWeight: '600',
        letterSpacing: 3.5, marginHorizontal: 14,
    },

    // Tiles
    tiles: { paddingHorizontal: 20, gap: 14, zIndex: 1 },
    tile: {
        borderWidth: 1.5, borderRadius: 16, overflow: 'hidden',
    },
    tileTopLine: { height: 2, width: '100%' },
    tileBody: {
        flexDirection: 'row', alignItems: 'center',
        padding: 18, gap: 14,
    },
    tileIconWrap: {
        width: 60, height: 60, borderRadius: 16,
        borderWidth: 1,
        justifyContent: 'center', alignItems: 'center',
    },
    tileIconInner: {
        width: 52, height: 52, borderRadius: 13,
        justifyContent: 'center', alignItems: 'center',
    },
    tileTextWrap: { flex: 1 },
    tileTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 5, flexWrap: 'wrap' },
    tileTitle: { fontSize: 16, fontWeight: '800' },
    tileBadge: {
        paddingHorizontal: 8, paddingVertical: 2,
        borderRadius: 20, borderWidth: 1,
    },
    tileBadgeText: { fontSize: 9, fontWeight: '600', letterSpacing: 1 },
    tileDesc: { fontSize: 11.5, color: C.textMuted, lineHeight: 17, fontWeight: '400' },
    tileArrow: {
        width: 36, height: 36, borderRadius: 18,
        borderWidth: 1,
        justifyContent: 'center', alignItems: 'center',
    },

    // Footer
    footer: {
        position: 'absolute', bottom: 0, left: 0, right: 0,
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
        gap: 6, paddingVertical: 14,
        borderTopWidth: 1, borderTopColor: C.border,
        backgroundColor: C.bg,
    },
    footerText: { fontSize: 10, color: C.textMuted, letterSpacing: 0.4 },
});

export default AdminPortalScreen;
