import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TextInput,
    TouchableOpacity,
    StatusBar,
    SafeAreaView,
    ActivityIndicator,
    Alert,
    Image,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import { getStudentSession, applyLeave, getLeaveApplications } from '../../services/api';

const LeaveApplyScreen = ({ navigation }) => {
    const [activeTab, setActiveTab] = useState('apply');
    const [reason, setReason] = useState('');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [certificate, setCertificate] = useState(null);
    const [loading, setLoading] = useState(false);
    const [applications, setApplications] = useState([]);
    const [applicationsLoading, setApplicationsLoading] = useState(true);
    const [student, setStudent] = useState(null);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        try {
            const session = await getStudentSession();
            setStudent(session);
            const response = await getLeaveApplications(session.collegeId);
            setApplications(response.applications || []);
        } catch (error) {
            console.error('Error loading applications:', error);
        } finally {
            setApplicationsLoading(false);
        }
    };

    const pickCertificate = async () => {
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: true,
            quality: 0.8,
        });

        if (!result.canceled && result.assets[0]) {
            setCertificate(result.assets[0]);
        }
    };

    const handleSubmit = async () => {
        if (!reason.trim()) {
            Alert.alert('Error', 'Please enter a reason for leave');
            return;
        }
        if (!startDate || !endDate) {
            Alert.alert('Error', 'Please enter start and end dates');
            return;
        }

        setLoading(true);
        try {
            await applyLeave(student.collegeId, {
                reason,
                startDate,
                endDate,
                certificate: certificate?.uri,
            });
            Alert.alert('Success', 'Leave application submitted successfully');
            setReason('');
            setStartDate('');
            setEndDate('');
            setCertificate(null);
            setActiveTab('history');
            loadData();
        } catch (error) {
            Alert.alert('Error', 'Failed to submit leave application');
        } finally {
            setLoading(false);
        }
    };

    const getStatusColor = (status) => {
        switch (status) {
            case 'approved': return colors.success;
            case 'rejected': return colors.error;
            default: return colors.warning;
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor={colors.background} />

            <ScrollView style={styles.scrollView}>
                {/* Header */}
                <View style={styles.header}>
                    <Text style={styles.title}>📝 Leave Application</Text>
                </View>

                {/* Tabs */}
                <View style={styles.tabs}>
                    <TouchableOpacity
                        style={[styles.tab, activeTab === 'apply' && styles.tabActive]}
                        onPress={() => setActiveTab('apply')}
                    >
                        <Text style={[styles.tabText, activeTab === 'apply' && styles.tabTextActive]}>
                            Apply Leave
                        </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.tab, activeTab === 'history' && styles.tabActive]}
                        onPress={() => setActiveTab('history')}
                    >
                        <Text style={[styles.tabText, activeTab === 'history' && styles.tabTextActive]}>
                            History ({applications.length})
                        </Text>
                    </TouchableOpacity>
                </View>

                {activeTab === 'apply' ? (
                    <View style={styles.formContainer}>
                        {/* Info Box */}
                        <View style={styles.infoBox}>
                            <Text style={styles.infoText}>
                                💡 Your application will be sent to your Batch Admin. Once approved, your attendance for these dates will be automatically marked.
                            </Text>
                        </View>

                        {/* Reason */}
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Reason for Leave *</Text>
                            <TextInput
                                style={[styles.input, styles.textArea]}
                                placeholder="Explain your reason in detail..."
                                placeholderTextColor={colors.textMuted}
                                value={reason}
                                onChangeText={setReason}
                                multiline
                                numberOfLines={6}
                                textAlignVertical="top"
                            />
                        </View>

                        {/* Dates */}
                        <View style={styles.dateRow}>
                            <View style={styles.dateInput}>
                                <Text style={styles.label}>Start Date *</Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder="YYYY-MM-DD"
                                    placeholderTextColor={colors.textMuted}
                                    value={startDate}
                                    onChangeText={setStartDate}
                                />
                            </View>
                            <View style={styles.dateInput}>
                                <Text style={styles.label}>End Date *</Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder="YYYY-MM-DD"
                                    placeholderTextColor={colors.textMuted}
                                    value={endDate}
                                    onChangeText={setEndDate}
                                />
                            </View>
                        </View>

                        {/* Certificate Upload */}
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Supporting Document (Optional)</Text>
                            <TouchableOpacity style={styles.uploadButton} onPress={pickCertificate}>
                                {certificate ? (
                                    <View style={styles.uploadedContainer}>
                                        <Image source={{ uri: certificate.uri }} style={styles.uploadedImage} />
                                        <Text style={styles.uploadedText}>Certificate attached ✓</Text>
                                    </View>
                                ) : (
                                    <>
                                        <Text style={styles.uploadIcon}>📎</Text>
                                        <Text style={styles.uploadText}>Tap to upload medical certificate or other proof</Text>
                                    </>
                                )}
                            </TouchableOpacity>
                        </View>

                        {/* Submit Button */}
                        <TouchableOpacity
                            style={[styles.submitButton, loading && styles.submitButtonDisabled]}
                            onPress={handleSubmit}
                            disabled={loading}
                        >
                            {loading ? (
                                <ActivityIndicator color="#FFFFFF" />
                            ) : (
                                <Text style={styles.submitText}>Submit Application</Text>
                            )}
                        </TouchableOpacity>
                    </View>
                ) : (
                    <View style={styles.historyContainer}>
                        {applicationsLoading ? (
                            <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 40 }} />
                        ) : applications.length === 0 ? (
                            <View style={styles.emptyContainer}>
                                <Text style={styles.emptyIcon}>📋</Text>
                                <Text style={styles.emptyText}>No applications yet</Text>
                            </View>
                        ) : (
                            applications.map((app) => (
                                <View key={app.id} style={styles.applicationCard}>
                                    <View style={styles.appHeader}>
                                        <Text style={styles.appDates}>
                                            {app.start_date} → {app.end_date}
                                        </Text>
                                        <View style={[styles.statusBadge, { backgroundColor: getStatusColor(app.status) }]}>
                                            <Text style={styles.statusText}>{app.status.toUpperCase()}</Text>
                                        </View>
                                    </View>
                                    <Text style={styles.appReason} numberOfLines={2}>
                                        {app.reason}
                                    </Text>
                                    {app.admin_remarks && (
                                        <Text style={styles.appRemarks}>
                                            Remarks: {app.admin_remarks}
                                        </Text>
                                    )}
                                </View>
                            ))
                        )}
                    </View>
                )}

                <View style={styles.footer} />
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    scrollView: {
        flex: 1,
    },
    header: {
        padding: spacing.lg,
        paddingTop: spacing.xl,
    },
    title: {
        ...typography.h1,
    },
    tabs: {
        flexDirection: 'row',
        paddingHorizontal: spacing.lg,
        gap: spacing.sm,
        marginBottom: spacing.md,
    },
    tab: {
        flex: 1,
        paddingVertical: spacing.md,
        alignItems: 'center',
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
    },
    tabActive: {
        backgroundColor: colors.primary,
    },
    tabText: {
        color: colors.textSecondary,
        fontWeight: '600',
    },
    tabTextActive: {
        color: '#FFFFFF',
    },
    formContainer: {
        paddingHorizontal: spacing.lg,
    },
    infoBox: {
        backgroundColor: colors.card,
        padding: spacing.md,
        borderRadius: borderRadius.md,
        borderLeftWidth: 4,
        borderLeftColor: colors.info,
        marginBottom: spacing.lg,
    },
    infoText: {
        ...typography.bodySmall,
        color: colors.textSecondary,
    },
    inputGroup: {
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
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.md,
        fontSize: 16,
        color: colors.text,
        borderWidth: 1,
        borderColor: colors.surface,
    },
    textArea: {
        height: 150,
        paddingTop: spacing.md,
    },
    dateRow: {
        flexDirection: 'row',
        gap: spacing.md,
        marginBottom: spacing.lg,
    },
    dateInput: {
        flex: 1,
    },
    uploadButton: {
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        padding: spacing.lg,
        alignItems: 'center',
        borderWidth: 2,
        borderColor: colors.surface,
        borderStyle: 'dashed',
    },
    uploadIcon: {
        fontSize: 32,
        marginBottom: spacing.sm,
    },
    uploadText: {
        ...typography.bodySmall,
        color: colors.textMuted,
        textAlign: 'center',
    },
    uploadedContainer: {
        alignItems: 'center',
    },
    uploadedImage: {
        width: 100,
        height: 100,
        borderRadius: borderRadius.sm,
        marginBottom: spacing.sm,
    },
    uploadedText: {
        color: colors.success,
        fontWeight: '600',
    },
    submitButton: {
        backgroundColor: colors.primary,
        borderRadius: borderRadius.md,
        paddingVertical: spacing.lg,
        alignItems: 'center',
        ...shadows.md,
    },
    submitButtonDisabled: {
        opacity: 0.7,
    },
    submitText: {
        color: '#FFFFFF',
        fontSize: 18,
        fontWeight: '700',
    },
    historyContainer: {
        paddingHorizontal: spacing.lg,
    },
    applicationCard: {
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        marginBottom: spacing.sm,
        ...shadows.sm,
    },
    appHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: spacing.sm,
    },
    appDates: {
        ...typography.body,
        fontWeight: '600',
        color: colors.text,
    },
    statusBadge: {
        paddingHorizontal: spacing.sm,
        paddingVertical: 2,
        borderRadius: borderRadius.sm,
    },
    statusText: {
        color: '#FFFFFF',
        fontSize: 10,
        fontWeight: '700',
    },
    appReason: {
        ...typography.bodySmall,
        color: colors.textSecondary,
    },
    appRemarks: {
        ...typography.caption,
        color: colors.textMuted,
        marginTop: spacing.sm,
        fontStyle: 'italic',
    },
    emptyContainer: {
        alignItems: 'center',
        paddingVertical: spacing.xxl,
    },
    emptyIcon: {
        fontSize: 64,
        marginBottom: spacing.md,
    },
    emptyText: {
        ...typography.h3,
        color: colors.textSecondary,
    },
    footer: {
        height: 100,
    },
});

export default LeaveApplyScreen;
