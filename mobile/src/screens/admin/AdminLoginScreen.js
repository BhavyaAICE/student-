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
import { Ionicons, FontAwesome5 } from '@expo/vector-icons';
import { adminLogin, saveAdminSession } from '../../services/api';

const C = {
    navyDeep: '#060e1a',
    navyCard: '#0d1a2d',
    navyBorder: '#162844',
    steelBlue: '#3d6a9e',
    steelLight: '#5a8ec4',
    white: '#ffffff',
    whiteMuted: '#c8d6e5',
    whiteSubtle: '#8a9bb5',
    green: '#4ade80',
    error: '#ef4444',
    warning: '#f59e0b',
};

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
            setError(
                err.response?.data?.detail ||
                'Invalid password or connection error.'
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor={C.navyDeep} />

            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={styles.keyboardView}
            >
                {/* Back */}
                <TouchableOpacity
                    style={styles.backButton}
                    onPress={() => navigation.goBack()}
                >
                    <Ionicons name="arrow-back" size={20} color={C.whiteMuted} />
                    <Text style={styles.backText}>Back</Text>
                </TouchableOpacity>

                {/* Header */}
                <View style={styles.header}>
                    <View style={styles.iconCircle}>
                        <FontAwesome5 name="user-shield" size={28} color={C.white} />
                    </View>

                    <Text style={styles.title}>Admin Portal</Text>
                    <Text style={styles.subtitle}>
                        Enter admin password to continue
                    </Text>
                </View>

                {/* Form */}
                <View style={styles.formContainer}>
                    <Text style={styles.label}>Admin Password</Text>

                    <View style={[
                        styles.inputWrapper,
                        error && styles.inputError
                    ]}>
                        <Ionicons
                            name="lock-closed-outline"
                            size={18}
                            color={C.whiteSubtle}
                            style={{ marginRight: 10 }}
                        />
                        <TextInput
                            style={styles.input}
                            placeholder="Enter admin password"
                            placeholderTextColor={C.whiteSubtle}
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

                    {error ? (
                        <Text style={styles.errorText}>{error}</Text>
                    ) : null}

                    {/* Button */}
                    <TouchableOpacity
                        style={styles.loginButton}
                        onPress={handleLogin}
                        disabled={loading}
                        activeOpacity={0.9}
                    >
                        <LinearGradient
                            colors={[C.steelBlue, C.steelLight]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={styles.loginGradient}
                        >
                            {loading ? (
                                <ActivityIndicator color="#fff" />
                            ) : (
                                <>
                                    <Text style={styles.loginText}>
                                        Access Admin Panel
                                    </Text>
                                    <Ionicons
                                        name="arrow-forward"
                                        size={18}
                                        color="#fff"
                                        style={{ marginLeft: 6 }}
                                    />
                                </>
                            )}
                        </LinearGradient>
                    </TouchableOpacity>

                    {/* Warning Box */}
                    <View style={styles.warningBox}>
                        <Ionicons
                            name="alert-circle-outline"
                            size={18}
                            color={C.warning}
                            style={{ marginRight: 8 }}
                        />
                        <Text style={styles.warningText}>
                            Admin access is restricted. Unauthorized access is prohibited.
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
        backgroundColor: C.navyDeep,
    },
    keyboardView: {
        flex: 1,
    },

    backButton: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingTop: 20,
        gap: 6,
    },
    backText: {
        color: C.whiteMuted,
        fontSize: 15,
    },

    header: {
        alignItems: 'center',
        paddingTop: 50,
        paddingHorizontal: 24,
    },
    iconCircle: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: C.navyCard,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: C.navyBorder,
        marginBottom: 20,
    },
    title: {
        fontSize: 28,
        fontWeight: '700',
        color: C.steelLight,
        marginBottom: 8,
    },
    subtitle: {
        fontSize: 14,
        color: C.whiteSubtle,
        textAlign: 'center',
    },

    formContainer: {
        flex: 1,
        paddingHorizontal: 24,
        paddingTop: 40,
    },

    label: {
        color: C.whiteMuted,
        marginBottom: 8,
        fontSize: 13,
        letterSpacing: 1,
    },

    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: C.navyCard,
        borderRadius: 12,
        paddingHorizontal: 16,
        borderWidth: 1,
        borderColor: C.navyBorder,
        height: 55,
    },

    input: {
        flex: 1,
        color: C.white,
        fontSize: 16,
    },

    inputError: {
        borderColor: C.error,
    },

    errorText: {
        color: C.error,
        marginTop: 8,
        fontSize: 13,
    },

    loginButton: {
        marginTop: 30,
        borderRadius: 12,
        overflow: 'hidden',
    },

    loginGradient: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        paddingVertical: 16,
    },

    loginText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '700',
    },

    warningBox: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 25,
        backgroundColor: C.navyCard,
        padding: 14,
        borderRadius: 12,
        borderLeftWidth: 4,
        borderLeftColor: C.warning,
    },

    warningText: {
        color: C.whiteSubtle,
        fontSize: 13,
        flex: 1,
    },
});

export default AdminLoginScreen;