import React, { useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TextInput,
    TouchableOpacity,
    StatusBar,
    SafeAreaView,
    KeyboardAvoidingView,
    Platform,
    ActivityIndicator,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import { teacherLogin, saveTeacherSession } from '../../services/api';

const TeacherLoginScreen = ({ navigation }) => {
    const [token, setToken] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleLogin = async () => {
        if (!token.trim()) {
            setError('Please enter your access token');
            return;
        }

        setLoading(true);
        setError('');

        try {
            const response = await teacherLogin(token.trim());

            if (response.status === 'success') {
                await saveTeacherSession(token.trim(), {
                    teacherId: response.teacher_id,
                    name: response.name,
                    email: response.email,
                    isBatchAdmin: response.is_batch_admin,
                    batchSection: response.batch_admin_section,
                    batchYear: response.batch_admin_year,
                    batchBranchName: response.batch_admin_branch_name,
                });

                navigation.replace('TeacherTabs');
            }
        } catch (err) {
            console.error('Login error:', err);
            if (err.response?.status === 401) {
                setError('Invalid or expired token. Please contact admin.');
            } else if (err.response?.status === 404) {
                setError('Token not found. Please check and try again.');
            } else {
                setError('Unable to login. Please check your connection.');
            }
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
                    <Text style={styles.icon}>👨‍🏫</Text>
                    <Text style={styles.title}>Teacher Portal</Text>
                    <Text style={styles.subtitle}>Enter your access token to continue</Text>
                </View>

                {/* Login Form */}
                <View style={styles.formContainer}>
                    <View style={styles.inputContainer}>
                        <Text style={styles.label}>Access Token</Text>
                        <TextInput
                            style={[styles.input, error ? styles.inputError : null]}
                            placeholder="Enter your token..."
                            placeholderTextColor={colors.textMuted}
                            value={token}
                            onChangeText={(text) => {
                                setToken(text);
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
                            colors={colors.teacherGradient}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={styles.loginGradient}
                        >
                            {loading ? (
                                <ActivityIndicator color="#FFFFFF" />
                            ) : (
                                <Text style={styles.loginText}>Login</Text>
                            )}
                        </LinearGradient>
                    </TouchableOpacity>

                    {/* Info */}
                    <View style={styles.infoContainer}>
                        <Text style={styles.infoText}>
                            🔐 Your token was provided by the admin during registration
                        </Text>
                    </View>
                </View>

                {/* Footer */}
                <View style={styles.footer}>
                    <Text style={styles.footerText}>
                        Don't have a token? Contact the administrator
                    </Text>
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
        color: colors.teacher,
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
    infoContainer: {
        marginTop: spacing.lg,
        padding: spacing.md,
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        borderLeftWidth: 4,
        borderLeftColor: colors.teacher,
    },
    infoText: {
        ...typography.bodySmall,
        color: colors.textSecondary,
    },
    footer: {
        paddingVertical: spacing.lg,
        alignItems: 'center',
        paddingHorizontal: spacing.lg,
    },
    footerText: {
        ...typography.caption,
        color: colors.textMuted,
        textAlign: 'center',
    },
});

export default TeacherLoginScreen;
