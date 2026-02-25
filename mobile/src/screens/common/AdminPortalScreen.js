import React, { useEffect, useRef } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    StatusBar,
    Animated,
} from 'react-native';
import { FontAwesome5, Ionicons } from '@expo/vector-icons';

// ─── Color Palette ───
const C = {
    navyDeep: '#060e1a',
    navyPrimary: '#0b1628',
    navyCard: '#0d1a2d',
    navyLighter: '#101f36',
    navyBorder: '#162844',
    steelBlue: '#3d6a9e',
    steelLight: '#5a8ec4',
    white: '#ffffff',
    whiteMuted: '#c8d6e5',
    whiteSubtle: '#8a9bb5',
    gold: '#f5a623',
    goldMuted: 'rgba(245,166,35,0.12)',
    goldBorder: 'rgba(245,166,35,0.35)',
};

// ─── Portal tile component ───
const PortalTile = ({ icon, title, subtitle, accentColor, borderColor, bgColor, onPress, delay }) => {
    const entryAnim = useRef(new Animated.Value(0)).current;
    const scaleAnim = useRef(new Animated.Value(1)).current;

    useEffect(() => {
        Animated.spring(entryAnim, {
            toValue: 1,
            delay,
            friction: 8,
            tension: 45,
            useNativeDriver: true,
        }).start();
    }, []);

    const translateY = entryAnim.interpolate({ inputRange: [0, 1], outputRange: [40, 0] });
    const opacity = entryAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 1] });

    const onIn = () => Animated.spring(scaleAnim, { toValue: 0.97, useNativeDriver: true, friction: 8 }).start();
    const onOut = () => Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true, friction: 8 }).start();

    return (
        <Animated.View style={{ opacity, transform: [{ translateY }, { scale: scaleAnim }] }}>
            <TouchableOpacity
                onPress={onPress}
                onPressIn={onIn}
                onPressOut={onOut}
                activeOpacity={1}
            >
                <View style={[styles.tile, { backgroundColor: bgColor, borderColor }]}>
                    {/* Top accent */}
                    <View style={[styles.tileAccent, { backgroundColor: accentColor }]} />

                    <View style={styles.tileInner}>
                        {/* Icon */}
                        <View style={[styles.tileIconBox, { backgroundColor: bgColor, borderColor }]}>
                            <FontAwesome5 name={icon} size={26} color={accentColor} />
                        </View>

                        {/* Text */}
                        <View style={styles.tileText}>
                            <Text style={[styles.tileTitle, { color: accentColor }]}>{title}</Text>
                            <Text style={styles.tileSub}>{subtitle}</Text>
                        </View>

                        {/* Arrow */}
                        <View style={[styles.tileArrow, { borderColor }]}>
                            <Ionicons name="arrow-forward" size={14} color={accentColor} />
                        </View>
                    </View>
                </View>
            </TouchableOpacity>
        </Animated.View>
    );
};

// ─── Main Screen ───
const AdminPortalScreen = ({ navigation }) => {
    const fadeAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }).start();
    }, []);

    return (
        <View style={styles.root}>
            <StatusBar barStyle="light-content" backgroundColor={C.navyDeep} />
            <SafeAreaView style={styles.container}>

                {/* Top bar */}
                <View style={styles.topBar} />

                {/* Back header */}
                <Animated.View style={[styles.header, { opacity: fadeAnim }]}>
                    <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                        <Ionicons name="arrow-back" size={18} color={C.whiteMuted} />
                        <Text style={styles.backText}>Back</Text>
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>Staff Portal</Text>
                    <View style={{ width: 60 }} />
                </Animated.View>

                {/* Hero text */}
                <Animated.View style={[styles.hero, { opacity: fadeAnim }]}>
                    <View style={styles.heroIcon}>
                        <FontAwesome5 name="user-shield" size={28} color={C.steelLight} />
                    </View>
                    <Text style={styles.heroTitle}>Choose your access level</Text>
                    <Text style={styles.heroSub}>
                        Select whether you are an Admin managing{'\n'}
                        your institution, or a Super Admin with full{'\n'}
                        system control.
                    </Text>
                </Animated.View>

                {/* Divider */}
                <Animated.View style={[styles.dividerRow, { opacity: fadeAnim }]}>
                    <View style={styles.dividerLine} />
                    <Text style={styles.dividerText}>SELECT LEVEL</Text>
                    <View style={styles.dividerLine} />
                </Animated.View>

                {/* Tiles */}
                <View style={styles.tiles}>
                    <PortalTile
                        icon="user-shield"
                        title="Admin"
                        subtitle="Manage students, teachers, branches & timetable"
                        accentColor={C.steelLight}
                        borderColor={C.navyBorder}
                        bgColor="rgba(61,106,158,0.08)"
                        delay={200}
                        onPress={() => navigation.navigate('AdminLogin')}
                    />
                    <PortalTile
                        icon="university"
                        title="Super Admin"
                        subtitle="Full system control, analytics & data management"
                        accentColor={C.gold}
                        borderColor={C.goldBorder}
                        bgColor={C.goldMuted}
                        delay={330}
                        onPress={() => navigation.navigate('SuperAdminLogin')}
                    />
                </View>

                {/* Footer */}
                <Animated.View style={[styles.footer, { opacity: fadeAnim }]}>
                    <Ionicons name="lock-closed" size={10} color={C.steelBlue} />
                    <Text style={styles.footerText}>Secure Access · V2.0.0 · SAS Platform</Text>
                </Animated.View>

            </SafeAreaView>
        </View>
    );
};

// ─── Styles ───
const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: C.navyDeep },
    container: { flex: 1 },

    topBar: { height: 2.5, backgroundColor: C.steelBlue, opacity: 0.6 },

    // Header
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: C.navyBorder,
    },
    backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, width: 60 },
    backText: { fontSize: 14, color: C.whiteMuted, fontWeight: '500' },
    headerTitle: { fontSize: 15, fontWeight: '700', color: C.white, letterSpacing: 0.2 },

    // Hero
    hero: { alignItems: 'center', paddingTop: 36, paddingBottom: 24, paddingHorizontal: 28 },
    heroIcon: {
        width: 68, height: 68, borderRadius: 18,
        backgroundColor: 'rgba(90,142,196,0.1)',
        borderWidth: 1, borderColor: 'rgba(90,142,196,0.25)',
        justifyContent: 'center', alignItems: 'center',
        marginBottom: 20,
    },
    heroTitle: {
        fontSize: 22, fontWeight: '700', color: C.white,
        letterSpacing: -0.2, marginBottom: 10, textAlign: 'center',
    },
    heroSub: {
        fontSize: 13, color: C.whiteSubtle, fontWeight: '300',
        letterSpacing: 0.2, lineHeight: 20, textAlign: 'center',
    },

    // Divider
    dividerRow: {
        flexDirection: 'row', alignItems: 'center',
        paddingHorizontal: 20, marginBottom: 20,
    },
    dividerLine: { flex: 1, height: 1, backgroundColor: C.navyBorder },
    dividerText: {
        fontSize: 9, color: C.whiteSubtle, fontWeight: '600',
        letterSpacing: 3.5, marginHorizontal: 14,
    },

    // Tiles
    tiles: { paddingHorizontal: 20, gap: 14 },
    tile: {
        borderWidth: 1,
        borderRadius: 16,
        overflow: 'hidden',
    },
    tileAccent: { height: 2, width: '100%' },
    tileInner: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 20,
        gap: 16,
    },
    tileIconBox: {
        width: 56, height: 56, borderRadius: 14,
        borderWidth: 1,
        justifyContent: 'center', alignItems: 'center',
    },
    tileText: { flex: 1 },
    tileTitle: { fontSize: 17, fontWeight: '700', marginBottom: 4 },
    tileSub: { fontSize: 12, color: C.whiteSubtle, lineHeight: 17, fontWeight: '300' },
    tileArrow: {
        width: 32, height: 32, borderRadius: 16,
        borderWidth: 1,
        backgroundColor: 'rgba(0,0,0,0.2)',
        justifyContent: 'center', alignItems: 'center',
    },

    // Footer
    footer: {
        position: 'absolute', bottom: 0, left: 0, right: 0,
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
        gap: 6, paddingVertical: 16,
        borderTopWidth: 1, borderTopColor: C.navyBorder,
    },
    footerText: { fontSize: 9.5, color: C.whiteSubtle, letterSpacing: 0.5, opacity: 0.7 },
});

export default AdminPortalScreen;
