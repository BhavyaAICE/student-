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
    Alert,
    ActivityIndicator,
} from 'react-native';
import { Picker } from '@react-native-picker/picker';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { useFocusEffect } from '@react-navigation/native';
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import { sendNotification, getNotifications, deleteNotification, getBranches, getSections } from '../../services/api';

const YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year'];

const SendNotificationsScreen = ({ navigation }) => {
    const [loading, setLoading] = useState(false);
    const [loadingData, setLoadingData] = useState(true);
    const [activeTab, setActiveTab] = useState('compose'); // 'compose' | 'history'
    const [sentNotifications, setSentNotifications] = useState([]);
    const [loadingHistory, setLoadingHistory] = useState(false);
    const [deletingId, setDeletingId] = useState(null);

    // Form fields
    const [title, setTitle] = useState('');
    const [message, setMessage] = useState('');

    // Targeting
    const [targetType, setTargetType] = useState('all');
    const [selectedBranch, setSelectedBranch] = useState('');
    const [selectedYear, setSelectedYear] = useState('');
    const [selectedSection, setSelectedSection] = useState('');

    // Data
    const [branches, setBranches] = useState([]);
    const [availableSections, setAvailableSections] = useState([]);

    // Attachments
    const [attachments, setAttachments] = useState([]);

    useEffect(() => {
        loadBranches();
        loadHistory();
    }, []);

    const loadHistory = async () => {
        setLoadingHistory(true);
        try {
            const data = await getNotifications();
            setSentNotifications(data.notifications || []);
        } catch (error) {
            console.error('Error loading notification history:', error);
        } finally {
            setLoadingHistory(false);
        }
    };

    const handleDelete = async (notificationId) => {
        Alert.alert(
            'Delete Notification',
            'This will permanently remove this notification from the entire system. Students and teachers will no longer see it.\n\nThis cannot be undone.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete Permanently',
                    style: 'destructive',
                    onPress: async () => {
                        setDeletingId(notificationId);
                        try {
                            await deleteNotification(notificationId);
                            setSentNotifications(prev => prev.filter(n => n.id !== notificationId));
                            Alert.alert('Deleted', 'Notification removed from the system.');
                        } catch (error) {
                            console.error('Error deleting notification:', error);
                            Alert.alert('Error', 'Failed to delete notification.');
                        } finally {
                            setDeletingId(null);
                        }
                    }
                }
            ]
        );
    };

    const formatTimeAgo = (isoString) => {
        const diff = Date.now() - new Date(isoString).getTime();
        const mins = Math.floor(diff / 60000);
        if (mins < 1) return 'Just now';
        if (mins < 60) return `${mins}m ago`;
        const hrs = Math.floor(mins / 60);
        if (hrs < 24) return `${hrs}h ago`;
        const days = Math.floor(hrs / 24);
        if (days < 7) return `${days}d ago`;
        return new Date(isoString).toLocaleDateString();
    };

    const getTargetLabel = (type) => {
        const map = { all: '🌐 Everyone', students: '🎓 Students', teachers: '👨‍🏫 Teachers', branch: '🏛️ Branch', year: '📅 Year', section: '📋 Section' };
        return map[type] || type;
    };

    useEffect(() => {
        if (selectedBranch && selectedYear) {
            loadSections();
        } else {
            setAvailableSections([]);
            setSelectedSection('');
        }
    }, [selectedBranch, selectedYear]);

    const loadBranches = async () => {
        try {
            const data = await getBranches();
            setBranches(data.branches || []);
        } catch (error) {
            console.error('Error loading branches:', error);
        } finally {
            setLoadingData(false);
        }
    };

    const loadSections = async () => {
        try {
            const data = await getSections(selectedBranch, selectedYear);
            setAvailableSections(data.sections || []);
        } catch (error) {
            console.error('Error loading sections:', error);
            setAvailableSections([]);
        }
    };

    const handleTargetTypeChange = (type) => {
        setTargetType(type);
        // Reset filters when type changes
        setSelectedBranch('');
        setSelectedYear('');
        setSelectedSection('');
    };

    const pickImages = async () => {
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            allowsMultipleSelection: true,
            quality: 0.8,
        });

        if (!result.canceled && result.assets) {
            const newFiles = result.assets.map(asset => ({
                uri: asset.uri,
                name: asset.fileName || `image_${Date.now()}.jpg`,
                mimeType: 'image/jpeg',
                type: 'image',
                size: asset.fileSize
            }));
            setAttachments([...attachments, ...newFiles]);
        }
    };

    const pickDocuments = async () => {
        const result = await DocumentPicker.getDocumentAsync({
            type: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
            multiple: true,
        });

        if (!result.canceled && result.assets) {
            const newFiles = result.assets.map(asset => ({
                uri: asset.uri,
                name: asset.name,
                mimeType: asset.mimeType,
                type: 'document',
                size: asset.size
            }));
            setAttachments([...attachments, ...newFiles]);
        }
    };

    const removeAttachment = (index) => {
        setAttachments(attachments.filter((_, i) => i !== index));
    };

    const getFileIcon = (file) => {
        if (file.type === 'image') return '🖼️';
        if (file.mimeType?.includes('pdf')) return '📄';
        return '📎';
    };

    const formatFileSize = (bytes) => {
        if (!bytes) return 'Unknown size';
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    };

    const handleSend = async () => {
        if (!title.trim() || !message.trim()) {
            Alert.alert('Error', 'Title and message are required');
            return;
        }

        // Validation based on target type
        if (targetType === 'branch' && !selectedBranch) {
            Alert.alert('Error', 'Please select a branch');
            return;
        }
        if (targetType === 'year' && !selectedYear) {
            Alert.alert('Error', 'Please select a year');
            return;
        }
        if (targetType === 'section' && (!selectedBranch || !selectedYear || !selectedSection)) {
            Alert.alert('Error', 'Please select branch, year, and section');
            return;
        }

        setLoading(true);
        try {
            const payload = {
                title,
                message,
                target_type: targetType,
                attachments: attachments,  // Include attachments
            };

            // Add filters based on target type
            if (targetType === 'branch') {
                payload.branch_id = parseInt(selectedBranch);
            } else if (targetType === 'year') {
                payload.target_year = selectedYear;
                if (selectedBranch) payload.branch_id = parseInt(selectedBranch);
            } else if (targetType === 'section') {
                payload.branch_id = parseInt(selectedBranch);
                payload.target_year = selectedYear;
                payload.target_section = selectedSection;
            }

            await sendNotification(payload);
            Alert.alert('Success', 'Notification sent successfully!');
            // Reset form
            setTitle('');
            setMessage('');
            setAttachments([]);
            // Refresh history
            loadHistory();
            setActiveTab('history');
        } catch (error) {
            console.error('Error sending notification:', error);
            Alert.alert('Error', 'Failed to send notification. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const getPreviewTarget = () => {
        switch (targetType) {
            case 'all':
                return 'Everyone (Students + Teachers)';
            case 'students':
                return 'All Students';
            case 'teachers':
                return 'All Teachers';
            case 'branch':
                const branch = branches.find(b => b.id == selectedBranch);
                return `All students in ${branch?.name || 'selected branch'}`;
            case 'year':
                const branchForYear = branches.find(b => b.id == selectedBranch);
                return selectedBranch ?
                    `${selectedYear} students in ${branchForYear?.name}` :
                    `All ${selectedYear} students (all branches)`;
            case 'section':
                const branchForSec = branches.find(b => b.id == selectedBranch);
                return `${branchForSec?.name || ''} ${selectedYear} Section ${selectedSection}`;
            default:
                return 'No target selected';
        }
    };

    if (loadingData) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={colors.admin} />
                <Text style={styles.loadingText}>Loading...</Text>
            </View>
        );
    }

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor={colors.background} />

            <ScrollView style={styles.scrollView}>
                {/* Header */}
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => navigation.goBack()}>
                        <Text style={styles.backText}>← Back</Text>
                    </TouchableOpacity>
                    <Text style={styles.title}>📢 Notifications</Text>
                    <Text style={styles.subtitle}>Send & manage announcements</Text>
                </View>

                {/* Tabs */}
                <View style={styles.tabContainer}>
                    <TouchableOpacity
                        style={[styles.tab, activeTab === 'compose' && styles.tabActive]}
                        onPress={() => setActiveTab('compose')}
                    >
                        <Text style={[styles.tabText, activeTab === 'compose' && styles.tabTextActive]}>
                            ✏️ Compose
                        </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.tab, activeTab === 'history' && styles.tabActive]}
                        onPress={() => setActiveTab('history')}
                    >
                        <Text style={[styles.tabText, activeTab === 'history' && styles.tabTextActive]}>
                            📋 Sent ({sentNotifications.length})
                        </Text>
                    </TouchableOpacity>
                </View>

                {activeTab === 'compose' ? (
                    /* =================== COMPOSE TAB =================== */
                    <View style={styles.formContainer}>
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Title *</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="Notification title"
                                placeholderTextColor={colors.textMuted}
                                value={title}
                                onChangeText={setTitle}
                            />
                        </View>

                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Message *</Text>
                            <TextInput
                                style={[styles.input, styles.textArea]}
                                placeholder="Enter your message here..."
                                placeholderTextColor={colors.textMuted}
                                value={message}
                                onChangeText={setMessage}
                                multiline
                                numberOfLines={5}
                                textAlignVertical="top"
                            />
                        </View>

                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Target Audience *</Text>
                            <View style={styles.pickerWrapper}>
                                <Picker
                                    selectedValue={targetType}
                                    onValueChange={handleTargetTypeChange}
                                    style={styles.picker}
                                    dropdownIconColor={colors.text}
                                >
                                    <Picker.Item label="🌐 All Users" value="all" color={colors.text} />
                                    <Picker.Item label="🎓 All Students" value="students" color={colors.text} />
                                    <Picker.Item label="👨‍🏫 All Teachers" value="teachers" color={colors.text} />
                                    <Picker.Item label="🏛️ Specific Branch" value="branch" color={colors.text} />
                                    <Picker.Item label="📅 Specific Year" value="year" color={colors.text} />
                                    <Picker.Item label="📋 Specific Section" value="section" color={colors.text} />
                                </Picker>
                            </View>
                        </View>

                        {(targetType === 'branch' || targetType === 'year' || targetType === 'section') && (
                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>
                                    Branch {targetType === 'section' ? '*' : '(Optional)'}
                                </Text>
                                <View style={styles.pickerWrapper}>
                                    <Picker
                                        selectedValue={selectedBranch}
                                        onValueChange={setSelectedBranch}
                                        style={styles.picker}
                                        dropdownIconColor={colors.text}
                                    >
                                        <Picker.Item label="Select Branch" value="" color={colors.textMuted} />
                                        {targetType === 'year' && (
                                            <Picker.Item label="All Branches" value="" color={colors.text} />
                                        )}
                                        {branches.map(branch => (
                                            <Picker.Item
                                                key={branch.id}
                                                label={`${branch.name} (${branch.code})`}
                                                value={branch.id.toString()}
                                                color={colors.text}
                                            />
                                        ))}
                                    </Picker>
                                </View>
                            </View>
                        )}

                        {(targetType === 'year' || targetType === 'section') && (
                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Year *</Text>
                                <View style={styles.pickerWrapper}>
                                    <Picker
                                        selectedValue={selectedYear}
                                        onValueChange={setSelectedYear}
                                        style={styles.picker}
                                        dropdownIconColor={colors.text}
                                    >
                                        <Picker.Item label="Select Year" value="" color={colors.textMuted} />
                                        {YEARS.map(year => (
                                            <Picker.Item key={year} label={year} value={year} color={colors.text} />
                                        ))}
                                    </Picker>
                                </View>
                            </View>
                        )}

                        {targetType === 'section' && selectedBranch && selectedYear && (
                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Section *</Text>
                                <View style={styles.pickerWrapper}>
                                    <Picker
                                        selectedValue={selectedSection}
                                        onValueChange={setSelectedSection}
                                        style={styles.picker}
                                        dropdownIconColor={colors.text}
                                    >
                                        <Picker.Item label="Select Section" value="" color={colors.textMuted} />
                                        {availableSections.map(section => (
                                            <Picker.Item
                                                key={section}
                                                label={`Section ${section}`}
                                                value={section}
                                                color={colors.text}
                                            />
                                        ))}
                                    </Picker>
                                </View>
                            </View>
                        )}

                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Attachments (Optional)</Text>
                            <View style={styles.attachmentButtons}>
                                <TouchableOpacity style={styles.attachButton} onPress={pickImages}>
                                    <Text style={styles.attachButtonText}>📷 Add Images</Text>
                                </TouchableOpacity>
                                <TouchableOpacity style={styles.attachButton} onPress={pickDocuments}>
                                    <Text style={styles.attachButtonText}>📎 Add Documents</Text>
                                </TouchableOpacity>
                            </View>

                            {attachments.length > 0 && (
                                <View style={styles.fileList}>
                                    {attachments.map((file, index) => (
                                        <View key={index} style={styles.fileItem}>
                                            <Text style={styles.fileIcon}>{getFileIcon(file)}</Text>
                                            <View style={styles.fileInfo}>
                                                <Text style={styles.fileName} numberOfLines={1}>{file.name}</Text>
                                                <Text style={styles.fileSize}>{formatFileSize(file.size)}</Text>
                                            </View>
                                            <TouchableOpacity onPress={() => removeAttachment(index)}>
                                                <Text style={styles.removeButton}>✕</Text>
                                            </TouchableOpacity>
                                        </View>
                                    ))}
                                </View>
                            )}
                        </View>

                        <View style={styles.previewCard}>
                            <Text style={styles.previewLabel}>📱 Preview</Text>
                            <View style={styles.previewContent}>
                                <Text style={styles.previewTitle}>{title || 'Notification Title'}</Text>
                                <Text style={styles.previewMessage}>{message || 'Your message will appear here...'}</Text>
                                <Text style={styles.previewTarget}>
                                    📍 To: {getPreviewTarget()}
                                </Text>
                            </View>
                        </View>

                        <TouchableOpacity
                            style={[styles.sendButton, loading && styles.sendButtonDisabled]}
                            onPress={handleSend}
                            disabled={loading}
                        >
                            {loading ? (
                                <ActivityIndicator color="#FFFFFF" />
                            ) : (
                                <Text style={styles.sendButtonText}>📤 Send Notification</Text>
                            )}
                        </TouchableOpacity>
                    </View>
                ) : (
                    /* =================== SENT HISTORY TAB =================== */
                    <View style={styles.formContainer}>
                        {loadingHistory ? (
                            <View style={styles.emptyContainer}>
                                <ActivityIndicator size="large" color={colors.admin} />
                                <Text style={styles.emptyText}>Loading history...</Text>
                            </View>
                        ) : sentNotifications.length === 0 ? (
                            <View style={styles.emptyContainer}>
                                <Text style={styles.emptyIcon}>📭</Text>
                                <Text style={styles.emptyText}>No notifications sent yet</Text>
                                <Text style={styles.emptySubtext}>
                                    Sent notifications will appear here
                                </Text>
                            </View>
                        ) : (
                            sentNotifications.map((notif) => (
                                <View key={notif.id} style={styles.historyCard}>
                                    <View style={styles.historyHeader}>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.historyTitle}>{notif.title}</Text>
                                            <Text style={styles.historyMeta}>
                                                {getTargetLabel(notif.target_type)} • {formatTimeAgo(notif.created_at)}
                                            </Text>
                                        </View>
                                        <TouchableOpacity
                                            style={styles.deleteButton}
                                            onPress={() => handleDelete(notif.id)}
                                            disabled={deletingId === notif.id}
                                        >
                                            {deletingId === notif.id ? (
                                                <ActivityIndicator size="small" color="#EF4444" />
                                            ) : (
                                                <Text style={styles.deleteButtonText}>🗑️</Text>
                                            )}
                                        </TouchableOpacity>
                                    </View>
                                    <Text style={styles.historyMessage} numberOfLines={3}>
                                        {notif.message}
                                    </Text>
                                    {notif.attachments && notif.attachments.length > 0 && (
                                        <Text style={styles.historyAttachments}>
                                            📎 {notif.attachments.length} attachment{notif.attachments.length !== 1 ? 's' : ''}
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
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: colors.background,
    },
    loadingText: {
        marginTop: spacing.md,
        color: colors.textSecondary,
        ...typography.body,
    },
    scrollView: {
        flex: 1,
    },
    header: {
        padding: spacing.lg,
        paddingTop: spacing.xl,
    },
    backText: {
        color: colors.textSecondary,
        fontSize: 16,
        marginBottom: spacing.sm,
    },
    title: {
        ...typography.h1,
    },
    subtitle: {
        ...typography.bodySmall,
        color: colors.textSecondary,
        marginTop: 4,
    },
    formContainer: {
        paddingHorizontal: spacing.lg,
    },
    inputGroup: {
        marginBottom: spacing.md,
    },
    label: {
        ...typography.bodySmall,
        color: colors.textSecondary,
        marginBottom: spacing.sm,
        fontWeight: '600',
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
        minHeight: 120,
    },
    pickerWrapper: {
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        borderWidth: 1,
        borderColor: colors.surface,
        overflow: 'hidden',
    },
    picker: {
        color: colors.text,
        height: 50,
    },
    previewCard: {
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        marginTop: spacing.md,
        ...shadows.sm,
    },
    previewLabel: {
        ...typography.caption,
        color: colors.textMuted,
        marginBottom: spacing.sm,
        fontWeight: '600',
    },
    previewContent: {
        backgroundColor: colors.surface,
        borderRadius: borderRadius.sm,
        padding: spacing.md,
    },
    previewTitle: {
        ...typography.body,
        fontWeight: '600',
        color: colors.text,
        marginBottom: 4,
    },
    previewMessage: {
        ...typography.bodySmall,
        color: colors.textSecondary,
        marginBottom: spacing.sm,
    },
    previewTarget: {
        ...typography.caption,
        color: colors.primary,
        fontWeight: '600',
    },
    sendButton: {
        backgroundColor: '#0891B2',
        borderRadius: borderRadius.md,
        paddingVertical: spacing.lg,
        alignItems: 'center',
        marginTop: spacing.lg,
        ...shadows.md,
    },
    sendButtonDisabled: {
        opacity: 0.7,
    },
    sendButtonText: {
        color: '#FFFFFF',
        fontSize: 18,
        fontWeight: '700',
    },
    footer: {
        height: 100,
    },
    attachmentButtons: {
        flexDirection: 'row',
        gap: spacing.sm,
        marginBottom: spacing.sm,
    },
    attachButton: {
        flex: 1,
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        paddingVertical: spacing.md,
        paddingHorizontal: spacing.sm,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: colors.surface,
        borderStyle: 'dashed',
    },
    attachButtonText: {
        color: colors.text,
        fontSize: 14,
        fontWeight: '600',
    },
    fileList: {
        marginTop: spacing.sm,
        gap: spacing.sm,
    },
    fileItem: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.card,
        borderRadius: borderRadius.sm,
        padding: spacing.sm,
        borderWidth: 1,
        borderColor: colors.surface,
    },
    fileIcon: {
        fontSize: 24,
        marginRight: spacing.sm,
    },
    fileInfo: {
        flex: 1,
    },
    fileName: {
        color: colors.text,
        fontSize: 14,
        fontWeight: '500',
    },
    fileSize: {
        color: colors.textMuted,
        fontSize: 12,
        marginTop: 2,
    },
    removeButton: {
        color: colors.error,
        fontSize: 20,
        fontWeight: '600',
        paddingHorizontal: spacing.sm,
    },
    // Tab styles
    tabContainer: {
        flexDirection: 'row',
        marginHorizontal: spacing.lg,
        marginBottom: spacing.md,
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        padding: 4,
    },
    tab: {
        flex: 1,
        paddingVertical: spacing.sm + 2,
        alignItems: 'center',
        borderRadius: borderRadius.sm,
    },
    tabActive: {
        backgroundColor: '#0891B2',
    },
    tabText: {
        color: colors.textSecondary,
        fontSize: 14,
        fontWeight: '600',
    },
    tabTextActive: {
        color: '#FFFFFF',
    },
    // History styles
    historyCard: {
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        marginBottom: spacing.sm,
        borderWidth: 1,
        borderColor: colors.surface,
    },
    historyHeader: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        marginBottom: spacing.sm,
    },
    historyTitle: {
        ...typography.body,
        fontWeight: '700',
        color: colors.text,
    },
    historyMeta: {
        ...typography.caption,
        color: colors.textMuted,
        marginTop: 2,
    },
    historyMessage: {
        ...typography.bodySmall,
        color: colors.textSecondary,
        lineHeight: 20,
    },
    historyAttachments: {
        ...typography.caption,
        color: colors.primary,
        marginTop: spacing.sm,
        fontWeight: '600',
    },
    deleteButton: {
        padding: spacing.sm,
        marginLeft: spacing.sm,
    },
    deleteButtonText: {
        fontSize: 20,
    },
    // Empty state
    emptyContainer: {
        alignItems: 'center',
        paddingVertical: spacing.xl * 2,
    },
    emptyIcon: {
        fontSize: 48,
        marginBottom: spacing.md,
    },
    emptyText: {
        ...typography.body,
        color: colors.textSecondary,
        fontWeight: '600',
    },
    emptySubtext: {
        ...typography.caption,
        color: colors.textMuted,
        marginTop: 4,
    },
});

export default SendNotificationsScreen;
