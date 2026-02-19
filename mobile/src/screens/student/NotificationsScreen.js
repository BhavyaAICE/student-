import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    RefreshControl,
    StatusBar,
    SafeAreaView,
    ActivityIndicator,
    TouchableOpacity,
    Linking,
    Alert,
    Image,
    Modal,
} from 'react-native';
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import { getStudentSession, getStudentNotifications, BASE_URL, Storage } from '../../services/api';

const NotificationsScreen = ({ navigation }) => {
    const [notifications, setNotifications] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [expandedId, setExpandedId] = useState(null);
    const [imagePreview, setImagePreview] = useState(null);

    useEffect(() => {
        loadNotifications();
    }, []);

    const loadNotifications = async () => {
        try {
            const session = await getStudentSession();
            const response = await getStudentNotifications(session.collegeId);
            const notifs = response.notifications || [];
            setNotifications(notifs);
            // Mark as seen — store latest timestamp so badge clears
            if (notifs.length > 0) {
                await Storage.setItemAsync('student_notif_last_seen', notifs[0].created_at || '');
            }
        } catch (error) {
            console.error('Error loading notifications:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    const onRefresh = () => {
        setRefreshing(true);
        loadNotifications();
    };

    const handlePress = (notification) => {
        if (notification.document_path && notification.document_path.startsWith('rate:')) {
            const classId = notification.document_path.split(':')[1];
            const match = notification.message?.match(/Attendance marked for (.+?)\./);
            const subjectName = match ? match[1] : 'Class Session';
            navigation.navigate('FacultyRating', {
                classId: parseInt(classId),
                subjectName: subjectName,
            });
            return;
        }
        // Toggle expanded state for attachment viewing
        setExpandedId(expandedId === notification.id ? null : notification.id);
    };

    const parseAttachments = (documentPath) => {
        if (!documentPath || documentPath.startsWith('rate:')) return [];
        try {
            const paths = JSON.parse(documentPath);
            return paths.map(p => {
                const filename = p.split('/').pop();
                const ext = filename.split('.').pop().toLowerCase();
                const isImage = ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext);
                // Convert file path to downloadable URL
                const url = `${BASE_URL}/notification-files/${p.replace(/^uploads\//, '')}`;
                return { filename, ext, isImage, url, path: p };
            });
        } catch {
            return [];
        }
    };

    const handleDownload = (url, filename) => {
        Linking.openURL(url).catch(() => {
            Alert.alert('Error', `Could not open ${filename}`);
        });
    };

    const getFileIcon = (ext) => {
        if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) return '🖼️';
        if (['pdf'].includes(ext)) return '📄';
        if (['doc', 'docx'].includes(ext)) return '📝';
        return '📎';
    };

    const formatDate = (dateString) => {
        const date = new Date(dateString);
        const now = new Date();
        const diff = (now - date) / 1000;

        if (diff < 60) return 'Just now';
        if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
        if (diff < 86400) return `${Math.floor(diff / 3600)} hours ago`;
        return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    };

    const getNotificationIcon = (type) => {
        switch (type) {
            case 'attendance': return '✅';
            case 'assignment': return '📚';
            case 'marks': return '📊';
            case 'announcement': return '📢';
            default: return '🔔';
        }
    };

    if (loading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={colors.primary} />
            </View>
        );
    }

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor={colors.background} />

            {/* Image Preview Modal */}
            <Modal visible={!!imagePreview} transparent animationType="fade">
                <TouchableOpacity
                    style={styles.modalOverlay}
                    activeOpacity={1}
                    onPress={() => setImagePreview(null)}
                >
                    <View style={styles.modalContent}>
                        {imagePreview && (
                            <Image
                                source={{ uri: imagePreview }}
                                style={styles.previewImage}
                                resizeMode="contain"
                            />
                        )}
                        <TouchableOpacity
                            style={styles.modalClose}
                            onPress={() => setImagePreview(null)}
                        >
                            <Text style={styles.modalCloseText}>✕ Close</Text>
                        </TouchableOpacity>
                    </View>
                </TouchableOpacity>
            </Modal>

            <ScrollView
                style={styles.scrollView}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={onRefresh}
                        tintColor={colors.primary}
                    />
                }
            >
                {/* Header */}
                <View style={styles.header}>
                    <Text style={styles.title}>🔔 Notifications</Text>
                    <Text style={styles.subtitle}>Stay updated with announcements</Text>
                </View>

                {/* Notifications List */}
                {notifications.length === 0 ? (
                    <View style={styles.emptyContainer}>
                        <Text style={styles.emptyIcon}>📭</Text>
                        <Text style={styles.emptyText}>No notifications yet</Text>
                        <Text style={styles.emptySubtext}>
                            You'll receive updates about attendance, assignments, and announcements here
                        </Text>
                    </View>
                ) : (
                    notifications.map((notification) => {
                        const attachments = parseAttachments(notification.document_path);
                        const isExpanded = expandedId === notification.id;

                        return (
                            <TouchableOpacity
                                key={notification.id}
                                style={styles.notificationCard}
                                onPress={() => handlePress(notification)}
                                activeOpacity={0.7}
                            >
                                <View style={styles.notificationIcon}>
                                    <Text style={styles.iconText}>
                                        {getNotificationIcon(notification.type)}
                                    </Text>
                                </View>
                                <View style={styles.notificationContent}>
                                    <View style={styles.notificationHeader}>
                                        <Text style={styles.notificationTitle}>{notification.title}</Text>
                                        <Text style={styles.notificationTime}>
                                            {formatDate(notification.created_at)}
                                        </Text>
                                    </View>
                                    <Text style={[styles.notificationMessage, isExpanded && { numberOfLines: undefined }]}
                                        numberOfLines={isExpanded ? undefined : 2}
                                    >
                                        {notification.message}
                                    </Text>

                                    {/* Attachment badge */}
                                    {attachments.length > 0 && (
                                        <View style={styles.attachmentBadge}>
                                            <Text style={styles.attachmentText}>
                                                📎 {attachments.length} attachment{attachments.length !== 1 ? 's' : ''} — tap to {isExpanded ? 'hide' : 'view'}
                                            </Text>
                                        </View>
                                    )}

                                    {/* Expanded attachment list */}
                                    {isExpanded && attachments.length > 0 && (
                                        <View style={styles.attachmentList}>
                                            {attachments.map((att, idx) => (
                                                <View key={idx}>
                                                    {att.isImage && (
                                                        <TouchableOpacity
                                                            onPress={() => setImagePreview(att.url)}
                                                            style={styles.imagePreviewThumb}
                                                        >
                                                            <Image
                                                                source={{ uri: att.url }}
                                                                style={styles.thumbImage}
                                                                resizeMode="cover"
                                                            />
                                                        </TouchableOpacity>
                                                    )}
                                                    <TouchableOpacity
                                                        style={styles.attachmentItem}
                                                        onPress={() => handleDownload(att.url, att.filename)}
                                                    >
                                                        <Text style={styles.attachIcon}>{getFileIcon(att.ext)}</Text>
                                                        <Text style={styles.attachFilename} numberOfLines={1}>{att.filename}</Text>
                                                        <Text style={styles.downloadText}>Open ↗</Text>
                                                    </TouchableOpacity>
                                                </View>
                                            ))}
                                        </View>
                                    )}
                                </View>
                            </TouchableOpacity>
                        );
                    })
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
    subtitle: {
        ...typography.bodySmall,
        color: colors.textSecondary,
        marginTop: 4,
    },
    notificationCard: {
        flexDirection: 'row',
        marginHorizontal: spacing.lg,
        marginBottom: spacing.sm,
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        ...shadows.sm,
    },
    notificationIcon: {
        width: 44,
        height: 44,
        borderRadius: borderRadius.full,
        backgroundColor: colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: spacing.md,
    },
    iconText: {
        fontSize: 20,
    },
    notificationContent: {
        flex: 1,
    },
    notificationHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 4,
    },
    notificationTitle: {
        ...typography.body,
        fontWeight: '600',
        color: colors.text,
        flex: 1,
    },
    notificationTime: {
        ...typography.caption,
        color: colors.textMuted,
        marginLeft: spacing.sm,
    },
    notificationMessage: {
        ...typography.bodySmall,
        color: colors.textSecondary,
    },
    attachmentBadge: {
        alignSelf: 'flex-start',
        marginTop: spacing.sm,
        backgroundColor: colors.surface,
        paddingHorizontal: spacing.sm,
        paddingVertical: 4,
        borderRadius: borderRadius.sm,
    },
    attachmentText: {
        ...typography.caption,
        color: colors.primary,
        fontWeight: '600',
    },
    // Expanded attachment list
    attachmentList: {
        marginTop: spacing.sm,
        gap: spacing.sm,
    },
    attachmentItem: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.surface,
        borderRadius: borderRadius.sm,
        padding: spacing.sm,
    },
    attachIcon: {
        fontSize: 18,
        marginRight: spacing.sm,
    },
    attachFilename: {
        flex: 1,
        ...typography.caption,
        color: colors.text,
        fontWeight: '500',
    },
    downloadText: {
        ...typography.caption,
        color: colors.primary,
        fontWeight: '700',
        marginLeft: spacing.sm,
    },
    // Image thumbnail preview
    imagePreviewThumb: {
        borderRadius: borderRadius.sm,
        overflow: 'hidden',
        marginBottom: 4,
    },
    thumbImage: {
        width: '100%',
        height: 150,
        borderRadius: borderRadius.sm,
    },
    // Full-screen image preview modal
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.9)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalContent: {
        width: '100%',
        height: '100%',
        justifyContent: 'center',
        alignItems: 'center',
    },
    previewImage: {
        width: '90%',
        height: '70%',
    },
    modalClose: {
        position: 'absolute',
        top: 60,
        right: 20,
        backgroundColor: 'rgba(255,255,255,0.2)',
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 20,
    },
    modalCloseText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '600',
    },
    emptyContainer: {
        alignItems: 'center',
        paddingVertical: spacing.xxl,
        paddingHorizontal: spacing.lg,
    },
    emptyIcon: {
        fontSize: 64,
        marginBottom: spacing.md,
    },
    emptyText: {
        ...typography.h3,
        color: colors.textSecondary,
    },
    emptySubtext: {
        ...typography.bodySmall,
        color: colors.textMuted,
        marginTop: spacing.sm,
        textAlign: 'center',
    },
    footer: {
        height: 100,
    },
});

export default NotificationsScreen;
