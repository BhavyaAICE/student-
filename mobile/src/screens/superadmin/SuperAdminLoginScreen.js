import React, { useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TextInput,
    TouchableOpacity,
    StatusBar,
    KeyboardAvoidingView,
    Platform,
    ActivityIndicator,
    ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import { superAdminLogin, saveAdminSession } from '../../services/api';

const SuperAdminLoginScreen = ({ navigation }) => {
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleLogin = async () => {
        if (!password.trim()) {
            setError('Please enter the admin password');
            return;
        }

        setLoading(true);
        setError('');

        try {
            const response = await superAdminLogin(password);
            if (response.status === 'success' && response.session_token) {
                await saveAdminSession(response.session_token);
                navigation.replace('SuperAdminTabs');
            } else {
                setError('Authentication failed. Please try again.');
            }
        } catch (err) {
            console.error('Super Admin login error:', err);
            setError(err.response?.data?.detail || 'Invalid credentials or connection error.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <View style={styles.root}>
            <StatusBar barStyle="light-content" backgroundColor="#0A0610" />
            <LinearGradient
                colors={['#0A0610', '#1A0A2E', '#16213E']}
                style={StyleSheet.absoluteFillObject}
            />

            <SafeAreaView style={styles.container}>
                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                    style={styles.keyboardView}
                >
                    <ScrollView
                        contentContainerStyle={styles.scrollContent}
                        showsVerticalScrollIndicator={false}
                        bounces={false}
                    >
                        {/* Back Button */}
                        <TouchableOpacity
                            style={styles.backButton}
                            onPress={() => navigation.goBack()}
                        >
                            <Text style={styles.backText}>← Back</Text>
                        </TouchableOpacity>

                        {/* Header */}
                        <View style={styles.header}>
                            {/* Shield Badge */}
                            <View style={styles.shieldContainer}>
                                <LinearGradient
                                    colors={['#EB3349', '#F45C43']}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 1 }}
                                    style={styles.shieldGradient}
                                >
                                    <Text style={styles.shieldIcon}>🛡️</Text>
                                </LinearGradient>
                                {/* Pulse ring */}
                                <View style={styles.pulseRing} />
                            </View>

                            <Text style={styles.title}>Administration</Text>
                            <Text style={styles.titleAccent}>Portal</Text>

                            <View style={styles.securityBadge}>
                                <View style={styles.secDot} />
                                <Text style={styles.secText}>Secured Access • Level 4</Text>
                            </View>
                        </View>

                        {/* Login Form */}
                        <View style={styles.formContainer}>
                            <View style={styles.formCard}>
                                <Text style={styles.formTitle}>Authentication Required</Text>
                                <Text style={styles.formSubtitle}>
                                    Enter your administrator credentials
                                </Text>

                                <View style={styles.inputWrapper}>
                                    <Text style={styles.inputLabel}>Password</Text>
                                    <View style={[styles.inputContainer, error ? styles.inputError : null]}>
                                        <Text style={styles.inputIcon}>🔑</Text>
                                        <TextInput
                                            style={styles.input}
                                            placeholder="Enter admin password"
                                            placeholderTextColor="#4A4A6A"
                                            value={password}
                                            onChangeText={(text) => {
                                                setPassword(text);
                                                setError('');
                                            }}
                                            autoCapitalize="none"
                                            autoCorrect={false}
                                            secureTextEntry
                                            editable={!loading}
                                        />
                                    </View>
                                    {error ? <Text style={styles.errorText}>⚠ {error}</Text> : null}
                                </View>

                                <TouchableOpacity
                                    style={[styles.loginButton, loading && styles.loginButtonDisabled]}
                                    onPress={handleLogin}
                                    disabled={loading}
                                    activeOpacity={0.8}
                                >
                                    <LinearGradient
                                        colors={['#EB3349', '#F45C43']}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 0 }}
                                        style={styles.loginGradient}
                                    >
                                        {loading ? (
                                            <ActivityIndicator color="#FFFFFF" />
                                        ) : (
                                            <View style={styles.loginContent}>
                                                <Text style={styles.loginText}>Access Portal</Text>
                                                <Text style={styles.loginArrow}>→</Text>
                                            </View>
                                        )}
                                    </LinearGradient>
                                </TouchableOpacity>
                            </View>

                            {/* Warning Banner */}
                            <View style={styles.warningBanner}>
                                <LinearGradient
                                    colors={['rgba(235, 51, 73, 0.08)', 'rgba(244, 92, 67, 0.04)']}
                                    style={styles.warningGradient}
                                >
                                    <Text style={styles.warningIcon}>🔒</Text>
                                    <View style={styles.warningTextBlock}>
                                        <Text style={styles.warningTitle}>Restricted Access</Text>
                                        <Text style={styles.warningDesc}>
                                            This portal is for authorized administrators only.
                                            All actions are logged and monitored.
                                        </Text>
                                    </View>
                                </LinearGradient>
                            </View>
                        </View>
                    </ScrollView>
                </KeyboardAvoidingView>
            </SafeAreaView>
        </View>
    );
};

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: '#0A0610' },
    container: { flex: 1 },
    keyboardView: { flex: 1 },
    scrollContent: { flexGrow: 1, paddingBottom: 40 },

    backButton: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
    backText: { color: '#8B9DC3', fontSize: 16, fontWeight: '500' },

    // Header
    header: {
        alignItems: 'center',
        paddingTop: spacing.xxl,
        paddingBottom: spacing.lg,
    },
    shieldContainer: {
        marginBottom: 20,
        position: 'relative',
    },
    shieldGradient: {
        width: 88,
        height: 88,
        borderRadius: 28,
        justifyContent: 'center',
        alignItems: 'center',
        ...shadows.xl,
    },
    shieldIcon: { fontSize: 44 },
    pulseRing: {
        position: 'absolute',
        top: -6,
        left: -6,
        right: -6,
        bottom: -6,
        borderRadius: 34,
        borderWidth: 2,
        borderColor: 'rgba(235, 51, 73, 0.2)',
    },
    title: {
        fontSize: 32,
        fontWeight: '800',
        color: '#EAEEF6',
        letterSpacing: -0.5,
    },
    titleAccent: {
        fontSize: 32,
        fontWeight: '800',
        color: '#EB3349',
        letterSpacing: -0.5,
        marginTop: -4,
    },
    securityBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(235, 51, 73, 0.1)',
        borderRadius: 16,
        paddingHorizontal: 14,
        paddingVertical: 5,
        marginTop: 14,
        borderWidth: 1,
        borderColor: 'rgba(235, 51, 73, 0.2)',
    },
    secDot: {
        width: 6, height: 6, borderRadius: 3,
        backgroundColor: '#EB3349',
        marginRight: 8,
    },
    secText: {
        fontSize: 11,
        color: '#EB3349',
        fontWeight: '600',
        letterSpacing: 0.3,
    },

    // Form
    formContainer: {
        flex: 1,
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.xl,
    },
    formCard: {
        backgroundColor: 'rgba(26, 10, 46, 0.6)',
        borderRadius: 20,
        padding: 24,
        borderWidth: 1,
        borderColor: 'rgba(235, 51, 73, 0.1)',
        ...shadows.md,
    },
    formTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#EAEEF6',
        marginBottom: 4,
    },
    formSubtitle: {
        fontSize: 13,
        color: '#5A6B85',
        marginBottom: 24,
    },

    inputWrapper: { marginBottom: 20 },
    inputLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: '#8B9DC3',
        marginBottom: 8,
        letterSpacing: 0.5,
        textTransform: 'uppercase',
    },
    inputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(22, 33, 62, 0.8)',
        borderRadius: 14,
        borderWidth: 1.5,
        borderColor: 'rgba(255,255,255,0.06)',
        paddingHorizontal: 16,
    },
    inputIcon: { fontSize: 18, marginRight: 12 },
    input: {
        flex: 1,
        paddingVertical: 16,
        fontSize: 16,
        color: '#EAEEF6',
    },
    inputError: {
        borderColor: '#EB3349',
    },
    errorText: {
        color: '#EB3349',
        fontSize: 13,
        marginTop: 8,
        fontWeight: '500',
    },

    loginButton: {
        borderRadius: 14,
        overflow: 'hidden',
        ...shadows.lg,
    },
    loginButtonDisabled: { opacity: 0.7 },
    loginGradient: {
        paddingVertical: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    loginContent: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    loginText: {
        color: '#FFFFFF',
        fontSize: 17,
        fontWeight: '700',
        marginRight: 8,
    },
    loginArrow: {
        color: '#FFFFFF',
        fontSize: 20,
        fontWeight: '300',
    },

    // Warning
    warningBanner: {
        marginTop: 20,
        borderRadius: 16,
        overflow: 'hidden',
    },
    warningGradient: {
        flexDirection: 'row',
        padding: 16,
        borderWidth: 1,
        borderColor: 'rgba(235, 51, 73, 0.1)',
        borderRadius: 16,
    },
    warningIcon: { fontSize: 24, marginRight: 12, marginTop: 2 },
    warningTextBlock: { flex: 1 },
    warningTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: '#EB3349',
        marginBottom: 4,
    },
    warningDesc: {
        fontSize: 12,
        color: '#5A6B85',
        lineHeight: 17,
    },
});

export default SuperAdminLoginScreen;
