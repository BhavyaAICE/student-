
import React, { useEffect, useRef } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    StatusBar,
    Dimensions,
    ScrollView,
    Animated,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';

const { width, height } = Dimensions.get('window');

// ─── Portal Data (routes remain unchanged) ───
const portals = [
    {
        id: 'student',
        title: 'Student',
        subtitle: 'View attendance, marks & assignments',
        icon: '🎓',
        gradient: ['#667EEA', '#764BA2'],
        accentColor: '#667EEA',
        decorIcon: '📚',
        route: 'StudentLogin',
    },
    {
        id: 'teacher',
        title: 'Teacher',
        subtitle: 'Mark attendance & manage classes',
        icon: '👨‍🏫',
        gradient: ['#11998E', '#38EF7D'],
        accentColor: '#11998E',
        decorIcon: '📝',
        route: 'TeacherLogin',
    },
    {
        id: 'admin',
        title: 'Admin',
        subtitle: 'Manage students, teachers & timetable',
        icon: '⚙️',
        gradient: ['#F2994A', '#F2C94C'],
        accentColor: '#F2994A',
        decorIcon: '🏛️',
        route: 'AdminLogin',
    },
    {
        id: 'superadmin',
        title: 'Administration',
        subtitle: 'Complete system control & analytics',
        icon: '🛡️',
        gradient: ['#EB3349', '#F45C43'],
        accentColor: '#EB3349',
        decorIcon: '📊',
        route: 'SuperAdminLogin',
    },
];

// ─── Floating Particle ───
const FloatingParticle = ({ delay, startX, startY, size, color }) => {
    const anim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        Animated.loop(
            Animated.sequence([
                Animated.delay(delay),
                Animated.timing(anim, {
                    toValue: 1,
                    duration: 4000 + Math.random() * 2000,
                    useNativeDriver: true,
                }),
                Animated.timing(anim, {
                    toValue: 0,
                    duration: 4000 + Math.random() * 2000,
                    useNativeDriver: true,
                }),
            ])
        ).start();
    }, []);

    const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [0, -30] });
    const opacity = anim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.15, 0.4, 0.15] });
    const scale = anim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.8, 1.2, 0.8] });

    return (
        <Animated.View
            style={{
                position: 'absolute',
                left: startX,
                top: startY,
                width: size,
                height: size,
                borderRadius: size / 2,
                backgroundColor: color,
                opacity,
                transform: [{ translateY }, { scale }],
            }}
            pointerEvents="none"
        />
    );
};

// ─── Animated Portal Card ───
const PortalCard = ({ portal, index, onPress }) => {
    const entryAnim = useRef(new Animated.Value(0)).current;
    const scaleAnim = useRef(new Animated.Value(1)).current;

    useEffect(() => {
        Animated.spring(entryAnim, {
            toValue: 1,
            delay: 300 + index * 120,
            friction: 8,
            tension: 40,
            useNativeDriver: true,
        }).start();
    }, []);

    const translateY = entryAnim.interpolate({ inputRange: [0, 1], outputRange: [60, 0] });
    const opacity = entryAnim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0.5, 1] });

    const handlePressIn = () => {
        Animated.spring(scaleAnim, { toValue: 0.96, useNativeDriver: true, friction: 8 }).start();
    };
    const handlePressOut = () => {
        Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true, friction: 8 }).start();
    };

    return (
        <Animated.View style={{ opacity, transform: [{ translateY }, { scale: scaleAnim }], marginBottom: 16 }}>
            <TouchableOpacity
                onPress={() => onPress(portal)}
                onPressIn={handlePressIn}
                onPressOut={handlePressOut}
                activeOpacity={1}
            >
                <View style={cardStyles.outer}>
                    <LinearGradient
                        colors={portal.gradient}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={cardStyles.gradient}
                    >
                        {/* Decorative background circle */}
                        <View style={cardStyles.decorCircle}>
                            <Text style={cardStyles.decorEmoji}>{portal.decorIcon}</Text>
                        </View>

                        {/* Content */}
                        <View style={cardStyles.content}>
                            <View style={cardStyles.iconContainer}>
                                <Text style={cardStyles.icon}>{portal.icon}</Text>
                            </View>
                            <View style={cardStyles.textBlock}>
                                <Text style={cardStyles.title}>{portal.title}</Text>
                                <Text style={cardStyles.subtitle}>{portal.subtitle}</Text>
                            </View>
                            <View style={cardStyles.arrowContainer}>
                                <Text style={cardStyles.arrow}>›</Text>
                            </View>
                        </View>

                        {/* Bottom accent line */}
                        <View style={cardStyles.accentLine} />
                    </LinearGradient>
                </View>
            </TouchableOpacity>
        </Animated.View>
    );
};

// ─── Main Screen ───
const PortalSelectScreen = ({ navigation }) => {
    const headerAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        Animated.timing(headerAnim, {
            toValue: 1,
            duration: 900,
            useNativeDriver: true,
        }).start();
    }, []);

    const handlePortalSelect = (portal) => {
        navigation.navigate(portal.route);
    };

    const headerOpacity = headerAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 1] });
    const headerTranslate = headerAnim.interpolate({ inputRange: [0, 1], outputRange: [-30, 0] });

    return (
        <View style={styles.root}>
            <StatusBar barStyle="light-content" backgroundColor="#060B18" />

            {/* Background gradient */}
            <LinearGradient
                colors={['#060B18', '#0D1B2A', '#1B2838']}
                style={StyleSheet.absoluteFillObject}
            />

            {/* Floating particles */}
            <FloatingParticle delay={0} startX={width * 0.1} startY={height * 0.08} size={6} color="#667EEA" />
            <FloatingParticle delay={600} startX={width * 0.85} startY={height * 0.12} size={4} color="#38EF7D" />
            <FloatingParticle delay={300} startX={width * 0.5} startY={height * 0.05} size={5} color="#F2994A" />
            <FloatingParticle delay={900} startX={width * 0.25} startY={height * 0.15} size={3} color="#EB3349" />
            <FloatingParticle delay={1200} startX={width * 0.7} startY={height * 0.06} size={7} color="#764BA2" />
            <FloatingParticle delay={400} startX={width * 0.15} startY={height * 0.2} size={4} color="#F45C43" />
            <FloatingParticle delay={800} startX={width * 0.9} startY={height * 0.18} size={5} color="#11998E" />

            <SafeAreaView style={styles.container}>
                <ScrollView
                    contentContainerStyle={styles.scrollContent}
                    showsVerticalScrollIndicator={false}
                    bounces={true}
                    overScrollMode="always"
                >
                    {/* Header */}
                    <Animated.View style={[styles.header, { opacity: headerOpacity, transform: [{ translateY: headerTranslate }] }]}>
                        {/* Logo badge */}
                        <View style={styles.logoBadge}>
                            <LinearGradient
                                colors={['#667EEA', '#764BA2']}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 1 }}
                                style={styles.logoGradient}
                            >
                                <Text style={styles.logoEmoji}>📱</Text>
                            </LinearGradient>
                        </View>

                        <Text style={styles.heroTitle}>Student Attendance</Text>
                        <Text style={styles.heroTitleAccent}>System</Text>

                        {/* Subtitle with glass pill */}
                        <View style={styles.subtitlePill}>
                            <View style={styles.pillDot} />
                            <Text style={styles.subtitlePillText}>Powered by Face Recognition</Text>
                        </View>

                        <Text style={styles.heroDescription}>
                            Select your portal to access{'\n'}the management system
                        </Text>
                    </Animated.View>

                    {/* Divider */}
                    <View style={styles.divider}>
                        <View style={styles.dividerLine} />
                        <Text style={styles.dividerText}>PORTALS</Text>
                        <View style={styles.dividerLine} />
                    </View>

                    {/* Portal Cards */}
                    <View style={styles.cardsContainer}>
                        {portals.map((portal, index) => (
                            <PortalCard
                                key={portal.id}
                                portal={portal}
                                index={index}
                                onPress={handlePortalSelect}
                            />
                        ))}
                    </View>

                    {/* Footer */}
                    <View style={styles.footer}>
                        <View style={styles.footerDivider} />
                        <View style={styles.footerBadge}>
                            <Text style={styles.footerBadgeText}>🔒 Secure Access</Text>
                        </View>
                        <Text style={styles.versionText}>v2.0.0 • SAS Platform</Text>
                    </View>
                </ScrollView>
            </SafeAreaView>
        </View>
    );
};

// ─── Card Styles ───
const cardStyles = StyleSheet.create({
    outer: {
        borderRadius: 20,
        overflow: 'hidden',
        ...shadows.lg,
    },
    gradient: {
        paddingVertical: 22,
        paddingHorizontal: 20,
        position: 'relative',
        overflow: 'hidden',
    },
    decorCircle: {
        position: 'absolute',
        right: -15,
        top: -15,
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: 'rgba(255,255,255,0.1)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    decorEmoji: {
        fontSize: 28,
        opacity: 0.5,
        marginTop: 12,
        marginRight: 10,
    },
    content: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    iconContainer: {
        width: 52,
        height: 52,
        borderRadius: 16,
        backgroundColor: 'rgba(255,255,255,0.2)',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 16,
    },
    icon: {
        fontSize: 28,
    },
    textBlock: {
        flex: 1,
    },
    title: {
        fontSize: 20,
        fontWeight: '800',
        color: '#FFFFFF',
        letterSpacing: 0.3,
        marginBottom: 3,
    },
    subtitle: {
        fontSize: 13,
        color: 'rgba(255,255,255,0.8)',
        fontWeight: '500',
        lineHeight: 18,
    },
    arrowContainer: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: 'rgba(255,255,255,0.2)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    arrow: {
        fontSize: 22,
        color: '#FFFFFF',
        fontWeight: '300',
        marginTop: -2,
    },
    accentLine: {
        position: 'absolute',
        bottom: 0,
        left: 20,
        right: 20,
        height: 2,
        backgroundColor: 'rgba(255,255,255,0.2)',
        borderRadius: 1,
    },
});

// ─── Screen Styles ───
const styles = StyleSheet.create({
    root: {
        flex: 1,
        backgroundColor: '#060B18',
    },
    container: {
        flex: 1,
    },
    scrollContent: {
        paddingBottom: 40,
    },

    // Header
    header: {
        alignItems: 'center',
        paddingTop: spacing.xl,
        paddingHorizontal: spacing.lg,
        paddingBottom: spacing.md,
    },
    logoBadge: {
        marginBottom: 20,
        ...shadows.lg,
    },
    logoGradient: {
        width: 72,
        height: 72,
        borderRadius: 22,
        justifyContent: 'center',
        alignItems: 'center',
    },
    logoEmoji: {
        fontSize: 36,
    },
    heroTitle: {
        fontSize: 34,
        fontWeight: '800',
        color: '#EAEEF6',
        letterSpacing: -1,
        textAlign: 'center',
    },
    heroTitleAccent: {
        fontSize: 34,
        fontWeight: '800',
        color: '#667EEA',
        letterSpacing: -1,
        marginTop: -6,
        textAlign: 'center',
    },
    subtitlePill: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(102, 126, 234, 0.12)',
        borderRadius: 20,
        paddingHorizontal: 16,
        paddingVertical: 6,
        marginTop: 14,
        borderWidth: 1,
        borderColor: 'rgba(102, 126, 234, 0.2)',
    },
    pillDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: '#38EF7D',
        marginRight: 8,
    },
    subtitlePillText: {
        fontSize: 12,
        color: '#8B9DC3',
        fontWeight: '600',
        letterSpacing: 0.3,
    },
    heroDescription: {
        fontSize: 15,
        color: '#5A6B85',
        textAlign: 'center',
        marginTop: 14,
        lineHeight: 22,
        fontWeight: '400',
    },

    // Divider
    divider: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: spacing.xl,
        marginTop: 24,
        marginBottom: 20,
    },
    dividerLine: {
        flex: 1,
        height: 1,
        backgroundColor: 'rgba(255,255,255,0.06)',
    },
    dividerText: {
        fontSize: 11,
        color: '#4A5568',
        fontWeight: '700',
        letterSpacing: 2,
        marginHorizontal: 16,
    },

    // Cards
    cardsContainer: {
        paddingHorizontal: spacing.lg,
    },

    // Footer
    footer: {
        alignItems: 'center',
        paddingTop: 28,
        paddingBottom: 20,
    },
    footerDivider: {
        width: 40,
        height: 3,
        borderRadius: 2,
        backgroundColor: 'rgba(255,255,255,0.06)',
        marginBottom: 16,
    },
    footerBadge: {
        backgroundColor: 'rgba(56, 239, 125, 0.08)',
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 6,
        borderWidth: 1,
        borderColor: 'rgba(56, 239, 125, 0.15)',
        marginBottom: 10,
    },
    footerBadgeText: {
        fontSize: 12,
        color: '#38EF7D',
        fontWeight: '600',
    },
    versionText: {
        fontSize: 11,
        color: '#3A4556',
        fontWeight: '500',
        letterSpacing: 0.5,
    },
});

export default PortalSelectScreen;
