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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import { adminLogin, saveAdminSession } from '../../services/api';

const ADMIN_PASSWORD = 'THEDAWN';

const AdminLoginScreen = ({ navigation }) => {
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
            const response = await adminLogin(password);
            if (response.status === 'success' && response.session_token) {
                await saveAdminSession(response.session_token);
                navigation.replace('AdminTabs');
            } else {
                setError('Login failed. Please try again.');
            }
        } catch (err) {
            console.error('Admin login error:', err);
            setError(err.response?.data?.detail || 'Invalid password or connection error.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor={colors.background} />
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={styles.keyboardView}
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
                    <Text style={styles.icon}>⚙️</Text>
                    <Text style={styles.title}>Admin Portal</Text>
                    <Text style={styles.subtitle}>Enter admin password to continue</Text>
                </View>

                {/* Login Form */}
                <View style={styles.formContainer}>
                    <View style={styles.inputContainer}>
                        <Text style={styles.label}>Password</Text>
                        <TextInput
                            style={[styles.input, error ? styles.inputError : null]}
                            placeholder="Enter admin password"
                            placeholderTextColor={colors.textMuted}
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
                        {error ? <Text style={styles.errorText}>{error}</Text> : null}
                    </View>

                    <TouchableOpacity
                        style={[styles.loginButton, loading && styles.loginButtonDisabled]}
                        onPress={handleLogin}
                        disabled={loading}
                        activeOpacity={0.8}
                    >
                        <LinearGradient
                            colors={colors.adminGradient}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={styles.loginGradient}
                        >
                            {loading ? (
                                <ActivityIndicator color="#FFFFFF" />
                            ) : (
                                <Text style={styles.loginText}>Access Admin Panel</Text>
                            )}
                        </LinearGradient>
                    </TouchableOpacity>

                    {/* Warning */}
                    <View style={styles.warningContainer}>
                        <Text style={styles.warningText}>
                            ⚠️ Admin access is restricted. Unauthorized access is prohibited.
                        </Text>
                    </View>
                </View>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    keyboardView: {
        flex: 1,
    },
    backButton: {
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.lg,
    },
    backText: {
        color: colors.textSecondary,
        fontSize: 16,
    },
    header: {
        alignItems: 'center',
        paddingTop: spacing.xxl,
        paddingHorizontal: spacing.lg,
    },
    icon: {
        fontSize: 64,
        marginBottom: spacing.md,
    },
    title: {
        ...typography.h1,
        color: colors.admin,
        marginBottom: spacing.sm,
    },
    subtitle: {
        ...typography.body,
        color: colors.textSecondary,
        textAlign: 'center',
    },
    formContainer: {
        flex: 1,
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.xxl,
    },
    inputContainer: {
        marginBottom: spacing.lg,
    },
    label: {
        ...typography.bodySmall,
        color: colors.textSecondary,
        marginBottom: spacing.sm,
    },
    input: {
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.md,
        fontSize: 18,
        color: colors.text,
        borderWidth: 2,
        borderColor: colors.surface,
    },
    inputError: {
        borderColor: colors.error,
    },
    errorText: {
        color: colors.error,
        fontSize: 14,
        marginTop: spacing.sm,
    },
    loginButton: {
        borderRadius: borderRadius.md,
        overflow: 'hidden',
        ...shadows.md,
    },
    loginButtonDisabled: {
        opacity: 0.7,
    },
    loginGradient: {
        paddingVertical: spacing.lg,
        alignItems: 'center',
        justifyContent: 'center',
    },
    loginText: {
        color: '#FFFFFF',
        fontSize: 18,
        fontWeight: '700',
    },
    warningContainer: {
        marginTop: spacing.lg,
        padding: spacing.md,
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        borderLeftWidth: 4,
        borderLeftColor: colors.warning,
    },
    warningText: {
        ...typography.bodySmall,
        color: colors.textSecondary,
    },
});

export default AdminLoginScreen;
