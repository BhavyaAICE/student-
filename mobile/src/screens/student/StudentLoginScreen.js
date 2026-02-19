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
    Alert,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import { studentLogin, saveStudentSession } from '../../services/api';

const StudentLoginScreen = ({ navigation }) => {
    const [collegeId, setCollegeId] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleLogin = async () => {
        if (!collegeId.trim()) {
            setError('Please enter your College ID');
            return;
        }

        setLoading(true);
        setError('');

        try {
            const response = await studentLogin(collegeId.toLowerCase().trim());

            if (response.status === 'success') {
                // Save session
                await saveStudentSession({
                    studentId: response.student_id,
                    name: response.name,
                    collegeId: response.college_id,
                    section: response.section,
                    studyYear: response.study_year,
                    batchYear: response.batch_year,
                    token: response.token,
                });

                // Navigate to student dashboard
                navigation.replace('StudentTabs');
            }
        } catch (err) {
            console.error('Login error:', err);
            if (err.response?.status === 404) {
                setError('Student not found. Please contact your batch admin.');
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
                    <Text style={styles.icon}>🎓</Text>
                    <Text style={styles.title}>Student Portal</Text>
                    <Text style={styles.subtitle}>Enter your College ID to continue</Text>
                </View>

                {/* Login Form */}
                <View style={styles.formContainer}>
                    <View style={styles.inputContainer}>
                        <Text style={styles.label}>College ID</Text>
                        <TextInput
                            style={[styles.input, error ? styles.inputError : null]}
                            placeholder="e.g., 24cs008"
                            placeholderTextColor={colors.textMuted}
                            value={collegeId}
                            onChangeText={(text) => {
                                setCollegeId(text);
                                setError('');
                            }}
                            autoCapitalize="none"
                            autoCorrect={false}
                            keyboardType="default"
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
                            colors={colors.studentGradient}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={styles.loginGradient}
                        >
                            {loading ? (
                                <ActivityIndicator color="#FFFFFF" />
                            ) : (
                                <Text style={styles.loginText}>Continue</Text>
                            )}
                        </LinearGradient>
                    </TouchableOpacity>

                    {/* Info */}
                    <View style={styles.infoContainer}>
                        <Text style={styles.infoText}>
                            💡 Your College ID was assigned during registration
                        </Text>
                    </View>
                </View>

                {/* Footer */}
                <View style={styles.footer}>
                    <Text style={styles.footerText}>
                        Not registered yet? Contact your Batch Admin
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
        color: colors.student,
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
        borderLeftColor: colors.info,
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

export default StudentLoginScreen;
