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
} from 'react-native';
import { FontAwesome5, Ionicons } from '@expo/vector-icons';

const { width } = Dimensions.get('window');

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
    green: '#4ade80',
    selectedBg: '#0f2444',
    selectedBorder: '#5a8ec4',
};

// ─── Role definitions (3 top-level roles) ───
const roles = [
    {
        id: 'student',
        label: 'Student',
        description: 'View attendance, marks & assignments',
        icon: 'user-graduate',
        route: 'StudentLogin',
    },
    {
        id: 'teacher',
        label: 'Teacher',
        description: 'Mark attendance & manage classes',
        icon: 'chalkboard-teacher',
        route: 'TeacherLogin',
    },
    {
        id: 'admin',
        label: 'Admin / Staff',
        description: 'Admin or Super Admin portal access',
        icon: 'user-shield',
        route: 'AdminPortalSelect', // intermediate screen
    },
];

// ─── Single animated role row ───
const RoleRow = ({ role, selected, onPress }) => {
    const scaleAnim = useRef(new Animated.Value(1)).current;
    const entryAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        Animated.spring(entryAnim, {
            toValue: 1,
            delay: roles.indexOf(role) * 90 + 300,
            friction: 8,
            tension: 45,
            useNativeDriver: true,
        }).start();
    }, []);

    const handlePressIn = () =>
        Animated.spring(scaleAnim, { toValue: 0.97, useNativeDriver: true, friction: 8 }).start();
    const handlePressOut = () =>
        Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true, friction: 8 }).start();

    const translateY = entryAnim.interpolate({ inputRange: [0, 1], outputRange: [30, 0] });
    const opacity = entryAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 1] });

    return (
        <Animated.View style={{ opacity, transform: [{ translateY }, { scale: scaleAnim }] }}>
            <TouchableOpacity
                onPress={() => onPress(role)}
                onPressIn={handlePressIn}
                onPressOut={handlePressOut}
                activeOpacity={1}
            >
                <View style={[styles.roleRow, selected && styles.roleRowSelected]}>
                    {/* Left icon */}
                    <View style={[styles.iconBox, selected && styles.iconBoxSelected]}>
                        <FontAwesome5
                            name={role.icon}
                            size={18}
                            color={selected ? C.steelLight : C.whiteSubtle}
                        />
                    </View>

                    {/* Text */}
                    <View style={styles.roleText}>
                        <Text style={[styles.roleLabel, selected && styles.roleLabelSelected]}>
                            {role.label}
                        </Text>
                        <Text style={styles.roleDesc}>{role.description}</Text>
                    </View>

                    {/* Selection indicator */}
                    <View style={[styles.radioOuter, selected && styles.radioOuterSelected]}>
                        {selected && <View style={styles.radioInner} />}
                    </View>
                </View>
            </TouchableOpacity>
        </Animated.View>
    );
};

// ─── Main Screen ───
const PortalSelectScreen = ({ navigation }) => {
    const [selected, setSelected] = useState(null);
    const headerAnim = useRef(new Animated.Value(0)).current;
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const btnAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        Animated.parallel([
            Animated.timing(headerAnim, { toValue: 1, duration: 650, useNativeDriver: true }),
            Animated.timing(fadeAnim, { toValue: 1, duration: 600, delay: 150, useNativeDriver: true }),
        ]).start();
    }, []);

    // Animate button in on first selection
    useEffect(() => {
        if (selected) {
            Animated.spring(btnAnim, {
                toValue: 1,
                friction: 7,
                tension: 50,
                useNativeDriver: true,
            }).start();
        } else {
            Animated.timing(btnAnim, { toValue: 0, duration: 150, useNativeDriver: true }).start();
        }
    }, [!!selected]);

    const handleSelect = (role) => {
        setSelected(role.id === selected ? null : role.id);
    };

    const handleContinue = () => {
        const role = roles.find(r => r.id === selected);
        if (role) navigation.navigate(role.route);
    };

    const headerTranslate = headerAnim.interpolate({ inputRange: [0, 1], outputRange: [-20, 0] });
    const btnScale = btnAnim.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] });
    const btnOpacity = btnAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 1] });

    return (
        <View style={styles.root}>
            <StatusBar barStyle="light-content" backgroundColor={C.navyDeep} />
            <SafeAreaView style={styles.container}>

                {/* Top accent bar */}
                <View style={styles.topBar} />

                {/* Header */}
                <Animated.View style={[styles.headerBar, { opacity: fadeAnim }]}>
                    <View style={styles.headerLeft}>
                        <Image
                            source={require('../../../assets/college-logo.jpg')}
                            style={styles.headerLogo}
                        />
                        <View>
                            <Text style={styles.headerTitle}>Anand International College of Engineering</Text>
                            <Text style={styles.headerLabel}>STUDENT ATTENDANCE SYSTEM</Text>
                        </View>
                    </View>
                    <View style={styles.badge}>
                        <View style={styles.badgeDot} />
                        <Text style={styles.badgeText}>Powered by the Dawns</Text>
                    </View>
                </Animated.View>

                {/* Hero */}
                <Animated.View
                    style={[
                        styles.hero,
                        { opacity: headerAnim, transform: [{ translateY: headerTranslate }] },
                    ]}
                >
                    <View style={styles.logoRing}>
                        <Image
                            source={require('../../../assets/college-logo.jpg')}
                            style={styles.heroLogo}
                        />
                    </View>
                    <Text style={styles.heroTitle}>Welcome Back</Text>
                    <Text style={styles.heroSub}>Who are you? Select your role to continue.</Text>
                </Animated.View>

                {/* ─── Role List ─── */}
                <Animated.View style={[styles.rolesSection, { opacity: fadeAnim }]}>
                    <View style={styles.sectionLabel}>
                        <View style={styles.labelLine} />
                        <Text style={styles.labelText}>SELECT ROLE</Text>
                        <View style={styles.labelLine} />
                    </View>

                    <View style={styles.roleList}>
                        {roles.map(role => (
                            <RoleRow
                                key={role.id}
                                role={role}
                                selected={selected === role.id}
                                onPress={handleSelect}
                            />
                        ))}
                    </View>
                </Animated.View>

                {/* ─── Continue Button ─── */}
                <Animated.View
                    style={[styles.btnWrapper, { opacity: btnOpacity, transform: [{ scale: btnScale }] }]}
                    pointerEvents={selected ? 'auto' : 'none'}
                >
                    <TouchableOpacity
                        style={styles.continueBtn}
                        onPress={handleContinue}
                        activeOpacity={0.85}
                    >
                        <Text style={styles.continueBtnText}>Continue</Text>
                        <Ionicons name="arrow-forward" size={16} color={C.white} style={{ marginLeft: 8 }} />
                    </TouchableOpacity>
                </Animated.View>

                {/* Footer */}
                <Animated.View style={[styles.footer, { opacity: fadeAnim }]}>
                    <Ionicons name="lock-closed" size={10} color={C.steelBlue} />
                    <Text style={styles.footerText}>Secure Access · V2.0.0 · SAS PLATFORM</Text>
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
    headerBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: C.navyBorder,
        backgroundColor: 'rgba(6,14,26,0.94)',
    },
    headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
    headerLogo: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: C.navyBorder },
    headerTitle: { fontSize: 11, fontWeight: '700', color: C.white, letterSpacing: 0.1, flexShrink: 1 },
    headerLabel: { fontSize: 7.5, color: C.whiteSubtle, letterSpacing: 2, fontWeight: '500', marginTop: 2 },
    badge: {
        flexDirection: 'row', alignItems: 'center', gap: 5,
        paddingHorizontal: 10, paddingVertical: 4,
        borderRadius: 20, borderWidth: 1, borderColor: C.navyBorder,
        backgroundColor: 'rgba(13,26,45,0.6)',
        marginLeft: 8,
    },
    badgeDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: C.green },
    badgeText: { fontSize: 9, color: C.whiteMuted, fontWeight: '400' },

    // Hero
    hero: {
        alignItems: 'center',
        paddingTop: 28,
        paddingBottom: 20,
        paddingHorizontal: 24,
    },
    logoRing: {
        width: 80, height: 80, borderRadius: 40,
        borderWidth: 4, borderColor: 'rgba(13,26,45,0.85)',
        marginBottom: 18,
        shadowColor: C.steelBlue,
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.15, shadowRadius: 20, elevation: 4,
    },
    heroLogo: { width: 72, height: 72, borderRadius: 36 },
    heroTitle: { fontSize: 24, fontWeight: '700', color: C.white, letterSpacing: -0.3, marginBottom: 6 },
    heroSub: { fontSize: 13, color: C.whiteSubtle, fontWeight: '300', letterSpacing: 0.2, textAlign: 'center' },

    // Roles section
    rolesSection: { paddingHorizontal: 20, flex: 1 },
    sectionLabel: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
    labelLine: { flex: 1, height: 1, backgroundColor: C.navyBorder },
    labelText: { fontSize: 9, color: C.whiteSubtle, fontWeight: '600', letterSpacing: 3.5, marginHorizontal: 14 },
    roleList: { gap: 12 },

    // Role row card
    roleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: C.navyCard,
        borderWidth: 1,
        borderColor: C.navyBorder,
        borderRadius: 14,
        padding: 16,
        gap: 14,
    },
    roleRowSelected: {
        backgroundColor: C.selectedBg,
        borderColor: C.selectedBorder,
    },
    iconBox: {
        width: 46, height: 46, borderRadius: 12,
        backgroundColor: C.navyLighter,
        borderWidth: 1, borderColor: C.navyBorder,
        justifyContent: 'center', alignItems: 'center',
    },
    iconBoxSelected: {
        backgroundColor: 'rgba(90,142,196,0.15)',
        borderColor: 'rgba(90,142,196,0.4)',
    },
    roleText: { flex: 1 },
    roleLabel: { fontSize: 15, fontWeight: '700', color: C.whiteMuted, marginBottom: 3 },
    roleLabelSelected: { color: C.white },
    roleDesc: { fontSize: 11.5, color: C.whiteSubtle, lineHeight: 16, fontWeight: '300' },

    // Radio
    radioOuter: {
        width: 20, height: 20, borderRadius: 10,
        borderWidth: 2, borderColor: C.navyBorder,
        justifyContent: 'center', alignItems: 'center',
    },
    radioOuterSelected: { borderColor: C.steelLight },
    radioInner: {
        width: 10, height: 10, borderRadius: 5,
        backgroundColor: C.steelLight,
    },

    // Continue button
    btnWrapper: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 4 },
    continueBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: C.steelBlue,
        borderRadius: 14,
        paddingVertical: 15,
        shadowColor: C.steelBlue,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.4, shadowRadius: 12, elevation: 6,
    },
    continueBtnText: { fontSize: 15, fontWeight: '700', color: C.white, letterSpacing: 0.3 },

    // Footer
    footer: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
        gap: 6, paddingVertical: 14,
        borderTopWidth: 1, borderTopColor: C.navyBorder, marginTop: 4,
    },
    footerText: { fontSize: 9.5, color: C.whiteSubtle, letterSpacing: 0.5, opacity: 0.7 },
});

export default PortalSelectScreen;