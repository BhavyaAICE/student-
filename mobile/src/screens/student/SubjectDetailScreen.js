import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, StatusBar, ActivityIndicator, Image, Alert, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import { getSubjectAssignments, getSubjectMaterials, BASE_URL } from '../../services/api';

const SubjectDetailScreen = ({ route, navigation }) => {
    const { subjectId, subjectName, collegeId } = route.params;
    const [activeTab, setActiveTab] = useState('assignments');
    const [assignments, setAssignments] = useState([]);
    const [materials, setMaterials] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        try {
            const [assignRes, materialRes] = await Promise.all([
                getSubjectAssignments(collegeId, subjectId),
                getSubjectMaterials(collegeId, subjectId),
            ]);
            console.log('[SubjectDetail] Assignments:', JSON.stringify(assignRes));
            if (assignRes.assignments?.length === 0 && assignRes.student_debug) {
                const d = assignRes.student_debug;
                Alert.alert(
                    'Debug: Zero Assignments',
                    `Student Year: "${d.study_year}"\nStudent Section: "${d.section}"\nSubject ID: ${d.subject_id}\n\nCheck if this matches the assignment.`
                );
            }

            setAssignments(assignRes.assignments || []);
            setMaterials(materialRes.materials || []);
        } catch (error) {
            console.error('Error loading subject data:', error);
        } finally {
            setLoading(false);
        }
    };

    const formatDate = (dateString) => {
        if (!dateString) return 'No due date';
        const date = new Date(dateString);
        return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    };

    const isDueSoon = (dueDate) => {
        if (!dueDate) return false;
        const due = new Date(dueDate);
        const now = new Date();
        const diff = (due - now) / (1000 * 60 * 60 * 24);
        return diff <= 3 && diff >= 0;
    };

    const isOverdue = (dueDate) => {
        if (!dueDate) return false;
        return new Date(dueDate) < new Date();
    };

    const handleDownload = (imageUrl) => {
        const fullUrl = `${BASE_URL}${imageUrl}`;
        Linking.openURL(fullUrl).catch(() => {
            Alert.alert('Error', 'Could not open the image for download.');
        });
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

            <ScrollView style={styles.scrollView}>
                {/* Header */}
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => navigation.goBack()}>
                        <Text style={styles.backText}>← Back</Text>
                    </TouchableOpacity>
                    <Text style={styles.title}>{subjectName}</Text>
                </View>

                {/* Tabs */}
                <View style={styles.tabs}>
                    <TouchableOpacity
                        style={[styles.tab, activeTab === 'assignments' && styles.tabActive]}
                        onPress={() => setActiveTab('assignments')}
                    >
                        <Text style={[styles.tabText, activeTab === 'assignments' && styles.tabTextActive]}>
                            📚 Assignments ({assignments.length})
                        </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.tab, activeTab === 'materials' && styles.tabActive]}
                        onPress={() => setActiveTab('materials')}
                    >
                        <Text style={[styles.tabText, activeTab === 'materials' && styles.tabTextActive]}>
                            📄 Materials ({materials.length})
                        </Text>
                    </TouchableOpacity>
                </View>

                {/* Content */}
                {activeTab === 'assignments' ? (
                    assignments.length === 0 ? (
                        <View style={styles.emptyContainer}>
                            <Text style={styles.emptyIcon}>📚</Text>
                            <Text style={styles.emptyText}>No assignments yet</Text>
                        </View>
                    ) : (
                        assignments.map((assignment) => (
                            <View key={assignment.id} style={styles.card}>
                                <View style={styles.cardHeader}>
                                    <Text style={styles.cardTitle}>{assignment.title}</Text>
                                    {isDueSoon(assignment.due_date) && (
                                        <View style={styles.badge}>
                                            <Text style={styles.badgeText}>Due Soon</Text>
                                        </View>
                                    )}
                                    {isOverdue(assignment.due_date) && (
                                        <View style={[styles.badge, styles.badgeError]}>
                                            <Text style={styles.badgeText}>Overdue</Text>
                                        </View>
                                    )}
                                </View>
                                {assignment.description && (
                                    <Text style={styles.cardDescription}>{assignment.description}</Text>
                                )}
                                {assignment.image_url && (
                                    <View style={styles.imageContainer}>
                                        <Image
                                            source={{ uri: `${BASE_URL}${assignment.image_url}` }}
                                            style={styles.assignmentImage}
                                        />
                                    </View>
                                )}
                                <View style={styles.cardFooter}>
                                    <Text style={styles.cardDate}>
                                        📅 Due: {formatDate(assignment.due_date)}
                                    </Text>
                                </View>
                                {assignment.image_url && (
                                    <TouchableOpacity
                                        style={styles.downloadButton}
                                        onPress={() => handleDownload(assignment.image_url)}
                                        activeOpacity={0.7}
                                    >
                                        <Text style={styles.downloadButtonText}>⬇️ Download Assignment</Text>
                                    </TouchableOpacity>
                                )}
                            </View>
                        ))
                    )
                ) : (
                    materials.length === 0 ? (
                        <View style={styles.emptyContainer}>
                            <Text style={styles.emptyIcon}>📄</Text>
                            <Text style={styles.emptyText}>No materials yet</Text>
                        </View>
                    ) : (
                        materials.map((material) => (
                            <TouchableOpacity key={material.id} style={styles.card}>
                                <View style={styles.cardHeader}>
                                    <Text style={styles.cardTitle}>{material.title}</Text>
                                    <View style={styles.fileType}>
                                        <Text style={styles.fileTypeText}>
                                            {material.file_type?.toUpperCase() || 'FILE'}
                                        </Text>
                                    </View>
                                </View>
                                {material.description && (
                                    <Text style={styles.cardDescription}>{material.description}</Text>
                                )}
                                <View style={styles.cardFooter}>
                                    <Text style={styles.cardDate}>
                                        📅 Uploaded: {formatDate(material.created_at)}
                                    </Text>
                                    <Text style={styles.downloadText}>Tap to download →</Text>
                                </View>
                            </TouchableOpacity>
                        ))
                    )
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
    backText: {
        color: colors.textSecondary,
        fontSize: 16,
        marginBottom: spacing.sm,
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
        fontSize: 14,
    },
    tabTextActive: {
        color: '#FFFFFF',
    },
    card: {
        marginHorizontal: spacing.lg,
        marginBottom: spacing.sm,
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        ...shadows.sm,
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
    },
    cardTitle: {
        ...typography.body,
        fontWeight: '600',
        color: colors.text,
        flex: 1,
    },
    badge: {
        backgroundColor: colors.warning,
        paddingHorizontal: spacing.sm,
        paddingVertical: 2,
        borderRadius: borderRadius.sm,
        marginLeft: spacing.sm,
    },
    badgeError: {
        backgroundColor: colors.error,
    },
    badgeText: {
        color: '#FFFFFF',
        fontSize: 10,
        fontWeight: '700',
    },
    fileType: {
        backgroundColor: colors.surface,
        paddingHorizontal: spacing.sm,
        paddingVertical: 2,
        borderRadius: borderRadius.sm,
        marginLeft: spacing.sm,
    },
    fileTypeText: {
        color: colors.primary,
        fontSize: 10,
        fontWeight: '700',
    },
    cardDescription: {
        ...typography.bodySmall,
        color: colors.textSecondary,
        marginTop: spacing.sm,
    },
    cardFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: spacing.md,
        paddingTop: spacing.sm,
        borderTopWidth: 1,
        borderTopColor: colors.surface,
    },
    cardDate: {
        ...typography.caption,
        color: colors.textMuted,
    },
    downloadText: {
        ...typography.caption,
        color: colors.primary,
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
    footer: {
        height: 100,
    },
    imageContainer: {
        marginTop: spacing.md,
        borderRadius: borderRadius.md,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: colors.surface,
    },
    assignmentImage: {
        width: '100%',
        height: 200,
        backgroundColor: colors.surface,
    },
    downloadButton: {
        marginTop: spacing.sm,
        backgroundColor: colors.primary + '25',
        paddingVertical: 10,
        paddingHorizontal: spacing.md,
        borderRadius: borderRadius.md,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: colors.primary + '40',
    },
    downloadButtonText: {
        color: colors.primary,
        fontSize: 14,
        fontWeight: '700',
    },
});

export default SubjectDetailScreen;
