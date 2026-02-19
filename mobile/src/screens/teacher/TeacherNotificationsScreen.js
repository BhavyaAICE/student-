/**
 * Teacher Notifications Screen
 * Displays notifications for teachers including timetable updates, announcements,
 * and supports viewing/downloading attachments.
 */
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
import { getTeacherSession, getTeacherNotifications, BASE_URL, Storage } from '../../services/api';

const colors = {
    primary: '#4F46E5',
    background: '#F8FAFC',
    card: '#FFFFFF',
    surface: '#F1F5F9',
    text: '#1E293B',
    textSecondary: '#64748B',
    textMuted: '#94A3B8',
    border: '#E2E8F0',
    unread: '#EEF2FF',
};

const spacing = {
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    xxl: 48,
};

const TeacherNotificationsScreen = () => {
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
            const session = await getTeacherSession();
            if (session && session.data) {
                const response = await getTeacherNotifications(session.data.teacherId, session.token);
                const notifs = response.notifications || [];
                setNotifications(notifs);
                // Mark as seen — store latest timestamp so badge clears
                if (notifs.length > 0) {
                    await Storage.setItemAsync('teacher_notif_last_seen', notifs[0].created_at || '');
                }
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

    const parseAttachments = (documentPath) => {
        if (!documentPath) return [];
        try {
            const paths = JSON.parse(documentPath);
            return paths.map(p => {
                const filename = p.split('/').pop();
                const ext = filename.split('.').pop().toLowerCase();
                const isImage = ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext);
                const url = `${BASE_URL}/notification-files/${p.replace(/^uploads\//, '')}`;
                return { filename, ext, isImage, url, path: p };
            });
        } catch {
            return [];
        }
    };

    const handlePress = (notification) => {
        setExpandedId(expandedId === notification.id ? null : notification.id);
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
        if (!dateString) return '';
        const date = new Date(dateString);
        const now = new Date();
        const diff = (now - date) / 1000;

        if (diff < 60) return 'Just now';
        if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
        if (diff < 86400) return `${Math.floor(diff / 3600)} hours ago`;
        return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    };

    const getNotificationIcon = (title) => {
        if (title.toLowerCase().includes('timetable')) return '📅';
        if (title.toLowerCase().includes('class')) return '📚';
        if (title.toLowerCase().includes('assignment')) return '📝';
        if (title.toLowerCase().includes('attendance')) return '✅';
        if (title.toLowerCase().includes('leave')) return '🏖️';
        return '🔔';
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
            <StatusBar barStyle="dark-content" backgroundColor={colors.background} />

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
                            You'll receive updates about timetable changes and announcements here
                        </Text>
                    </View>
                ) : (
                    notifications.map((notification) => {
                        const attachments = parseAttachments(notification.document_path);
                        const isExpanded = expandedId === notification.id;

                        return (
                            <TouchableOpacity
                                key={notification.id}
                                style={[
                                    styles.notificationCard,
                                    !notification.is_read && styles.unreadCard
                                ]}
                                onPress={() => handlePress(notification)}
                                activeOpacity={0.7}
                            >
                                <View style={styles.notificationIcon}>
                                    <Text style={styles.iconText}>
                                        {getNotificationIcon(notification.title)}
                                    </Text>
                                </View>
                                <View style={styles.notificationContent}>
                                    <View style={styles.notificationHeader}>
                                        <Text style={styles.notificationTitle}>{notification.title}</Text>
                                        <Text style={styles.notificationTime}>
                                            {formatDate(notification.created_at)}
                                        </Text>
                                    </View>
                                    <Text style={styles.notificationMessage}
                                        numberOfLines={isExpanded ? undefined : 2}
                                    >
                                        {notification.message}
                                    </Text>

                                    {/* Attachment badge */}
                                    {attachments.length > 0 && (
                                        <View style={styles.attachmentBadge}>
                                            <Text style={styles.attachmentBadgeText}>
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
                                                        <Text style={styles.attachFileIcon}>{getFileIcon(att.ext)}</Text>
                                                        <Text style={styles.attachFilename} numberOfLines={1}>{att.filename}</Text>
                                                        <Text style={styles.downloadText}>Open ↗</Text>
                                                    </TouchableOpacity>
                                                </View>
                                            ))}
                                        </View>
                                    )}
                                </View>
                                {!notification.is_read && <View style={styles.unreadDot} />}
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
        fontSize: 28,
        fontWeight: 'bold',
        color: colors.text,
    },
    subtitle: {
        fontSize: 14,
        color: colors.textSecondary,
        marginTop: 4,
    },
    notificationCard: {
        flexDirection: 'row',
        marginHorizontal: spacing.lg,
        marginBottom: spacing.sm,
        backgroundColor: colors.card,
        borderRadius: 12,
        padding: spacing.md,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 1,
        borderWidth: 1,
        borderColor: colors.border,
    },
    unreadCard: {
        backgroundColor: colors.unread,
        borderColor: colors.primary,
    },
    notificationIcon: {
        width: 44,
        height: 44,
        borderRadius: 22,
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
        fontSize: 15,
        fontWeight: '600',
        color: colors.text,
        flex: 1,
    },
    notificationTime: {
        fontSize: 12,
        color: colors.textMuted,
        marginLeft: spacing.sm,
    },
    notificationMessage: {
        fontSize: 13,
        color: colors.textSecondary,
        lineHeight: 18,
    },
    unreadDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: colors.primary,
        position: 'absolute',
        top: 12,
        right: 12,
    },
    // Attachment styles
    attachmentBadge: {
        alignSelf: 'flex-start',
        marginTop: spacing.sm,
        backgroundColor: colors.surface,
        paddingHorizontal: spacing.sm,
        paddingVertical: 4,
        borderRadius: 6,
    },
    attachmentBadgeText: {
        fontSize: 12,
        color: colors.primary,
        fontWeight: '600',
    },
    attachmentList: {
        marginTop: spacing.sm,
        gap: spacing.sm,
    },
    attachmentItem: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.surface,
        borderRadius: 6,
        padding: spacing.sm,
    },
    attachFileIcon: {
        fontSize: 18,
        marginRight: spacing.sm,
    },
    attachFilename: {
        flex: 1,
        fontSize: 12,
        color: colors.text,
        fontWeight: '500',
    },
    downloadText: {
        fontSize: 12,
        color: colors.primary,
        fontWeight: '700',
        marginLeft: spacing.sm,
    },
    imagePreviewThumb: {
        borderRadius: 6,
        overflow: 'hidden',
        marginBottom: 4,
    },
    thumbImage: {
        width: '100%',
        height: 150,
        borderRadius: 6,
    },
    // Modal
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
        fontSize: 18,
        fontWeight: '600',
        color: colors.textSecondary,
    },
    emptySubtext: {
        fontSize: 14,
        color: colors.textMuted,
        marginTop: spacing.sm,
        textAlign: 'center',
    },
    footer: {
        height: 100,
    },
});

export default TeacherNotificationsScreen;
