import React from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    StatusBar,
    Animated,
    Dimensions,
    ScrollView,
    Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, borderRadius, typography, shadows } from '../styles/theme';

const { width } = Dimensions.get('window');

const PortalSelectScreen = ({ navigation }) => {
    const fadeAnim = React.useRef(new Animated.Value(0)).current;
    const slideAnim = React.useRef(new Animated.Value(50)).current;
    const cardAnims = React.useRef([0, 1, 2, 3].map(() => new Animated.Value(0))).current;

    React.useEffect(() => {
        Animated.parallel([
            Animated.timing(fadeAnim, {
                toValue: 1,
                duration: 800,
                useNativeDriver: true,
            }),
            Animated.timing(slideAnim, {
                toValue: 0,
                duration: 600,
                useNativeDriver: true,
            }),
        ]).start();

        // Staggered animation for cards
        const staggeredAnimations = cardAnims.map((anim, index) =>
            Animated.timing(anim, {
                toValue: 1,
                duration: 400,
                delay: index * 100,
                useNativeDriver: true,
            })
        );
        Animated.stagger(100, staggeredAnimations).start();
    }, []);

    const portals = [
        {
            id: 'student',
            title: 'Student Portal',
            subtitle: 'Access your academic journey',
            icon: '🎓',
            gradient: colors.studentGradient || ['#4F46E5', '#818CF8'],
            lightBg: colors.studentLight,
            color: colors.student,
            route: 'StudentLogin',
        },
        {
            id: 'teacher',
            title: 'Teacher Portal',
            subtitle: 'Manage classes & students',
            icon: '👨‍🏫',
            gradient: colors.teacherGradient || ['#10B981', '#34D399'],
            lightBg: colors.teacherLight,
            color: colors.teacher,
            route: 'TeacherLogin',
        },
        {
            id: 'admin',
            title: 'Admin Portal',
            subtitle: 'Oversee operations',
            icon: '⚙️',
            gradient: colors.adminGradient || ['#F59E0B', '#FBBF24'],
            lightBg: colors.adminLight,
            color: colors.admin,
            route: 'AdminLogin',
        },

    ];

    return (
        <LinearGradient
            colors={colors.backgroundGradient || ['#0A0E1A', '#1a1f35']}
            style={styles.container}
        >
            <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
            <SafeAreaView style={styles.safeArea} edges={['top']}>
                <ScrollView
                    style={styles.scrollView}
                    contentContainerStyle={styles.scrollContent}
                    showsVerticalScrollIndicator={false}
                >
                    <View style={styles.content}>
                        {/* Premium Header */}
                        <Animated.View
                            style={[
                                styles.headerSection,
                                {
                                    opacity: fadeAnim,
                                    transform: [{ translateY: slideAnim }],
                                },
                            ]}
                        >
                            <Text style={styles.brandName}>Student Attendance System</Text>
                        </Animated.View>

                        {/* Portal Cards */}
                        <Animated.View
                            style={[
                                styles.portalsContainer,
                                {
                                    opacity: fadeAnim,
                                },
                            ]}
                        >
                            <View style={styles.portalsGrid}>
                                {portals.map((portal, index) => (
                                    <Animated.View
                                        key={portal.id}
                                        style={{
                                            opacity: cardAnims[index],
                                            transform: [{
                                                translateY: cardAnims[index].interpolate({
                                                    inputRange: [0, 1],
                                                    outputRange: [30, 0],
                                                }),
                                            }],
                                        }}
                                    >
                                        <TouchableOpacity
                                            onPress={() => navigation.navigate(portal.route)}
                                            activeOpacity={0.9}
                                            style={styles.cardTouchWrapper}
                                        >
                                            <LinearGradient
                                                colors={[portal.lightBg, 'rgba(255,255,255,0.02)']}
                                                start={{ x: 0, y: 0 }}
                                                end={{ x: 1, y: 1 }}
                                                style={styles.portalCard}
                                            >
                                                <View style={styles.portalCardContent}>
                                                    <LinearGradient
                                                        colors={portal.gradient}
                                                        style={styles.portalIconContainer}
                                                        start={{ x: 0, y: 0 }}
                                                        end={{ x: 1, y: 1 }}
                                                    >
                                                        <Text style={styles.portalIcon}>{portal.icon}</Text>
                                                    </LinearGradient>

                                                    <View style={styles.portalInfo}>
                                                        <Text style={styles.portalTitle}>{portal.title}</Text>
                                                        <Text style={styles.portalSubtitle}>{portal.subtitle}</Text>
                                                    </View>
                                                </View>
                                            </LinearGradient>
                                        </TouchableOpacity>
                                    </Animated.View>
                                ))}
                            </View>
                        </Animated.View>
                    </View>
                </ScrollView>
            </SafeAreaView>
        </LinearGradient>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    safeArea: {
        flex: 1,
    },
    scrollView: {
        flex: 1,
    },
    scrollContent: {
        flexGrow: 1,
        justifyContent: 'center',
        paddingBottom: 40,
        paddingTop: 20,
    },
    content: {
        paddingHorizontal: spacing.lg,
    },
    headerSection: {
        alignItems: 'center',
        paddingVertical: spacing.xl,
        marginBottom: spacing.md,
    },
    brandName: {
        fontSize: 24,
        fontWeight: '800',
        textAlign: 'center',
        marginBottom: spacing.sm,
        color: colors.text,
        letterSpacing: -0.5,
    },
    portalsContainer: {
        paddingBottom: spacing.lg,
    },
    portalsGrid: {
        gap: spacing.md,
    },
    cardTouchWrapper: {
        borderRadius: borderRadius.xl,
    },
    portalCard: {
        borderRadius: borderRadius.xl,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.12)',
        padding: spacing.sm,
    },
    portalCardContent: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: spacing.md,
        paddingHorizontal: spacing.md,
        borderRadius: borderRadius.lg,
    },
    portalIconContainer: {
        width: 52,
        height: 52,
        borderRadius: borderRadius.lg,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: spacing.md,
    },
    portalIcon: {
        fontSize: 26,
    },
    portalInfo: {
        flex: 1,
    },
    portalTitle: {
        marginBottom: 3,
        color: colors.text,
        fontSize: 18,
        fontWeight: '700',
    },
    portalSubtitle: {
        color: colors.textSecondary,
        fontSize: 13,
    },
});

export default PortalSelectScreen;
