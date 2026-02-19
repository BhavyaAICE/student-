import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    StatusBar,
    SafeAreaView,
    ActivityIndicator,
    Alert,
    Modal,
} from 'react-native';
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import { getTeacherProfile, getTeacherSession } from '../../services/api';
import api from '../../services/api';

const MarksClassSelectionScreen = ({ navigation }) => {
    const [loading, setLoading] = useState(true);
    const [classes, setClasses] = useState([]);
    const [sectionModal, setSectionModal] = useState(false);
    const [availableSections, setAvailableSections] = useState([]);
    const [selectedClass, setSelectedClass] = useState(null);
    const [loadingSections, setLoadingSections] = useState(false);

    useEffect(() => {
        loadClasses();
    }, []);

    const loadClasses = async () => {
        try {
            const session = await getTeacherSession();
            const profile = await getTeacherProfile(session.token);

            const uniqueClasses = [];
            if (profile.teacher && profile.teacher.subjects) {
                profile.teacher.subjects.forEach(sub => {
                    uniqueClasses.push({
                        subjectId: sub.id,
                        subjectName: sub.name,
                        subjectCode: sub.code,
                        year: sub.study_year,
                        section: sub.section,
                        branch: sub.branch_name,
                        branchId: sub.branch_id,
                    });
                });
            }

            setClasses(uniqueClasses);
        } catch (error) {
            console.error('Error loading classes:', error);
            Alert.alert('Error', 'Failed to load assigned classes.');
        } finally {
            setLoading(false);
        }
    };

    const handleClassPress = async (cls) => {
        const section = cls.section;
        // If subject has a valid section, go directly
        if (section && section !== 'None' && section !== 'null' && section !== 'none' && section !== '') {
            navigation.navigate('EnterMarksDetail', {
                subjectId: cls.subjectId,
                subjectName: cls.subjectName,
                year: cls.year,
                section: section,
                branch: cls.branch
            });
            return;
        }

        // Subject has no section — fetch available sections from students in that branch/year
        setSelectedClass(cls);
        setLoadingSections(true);
        setSectionModal(true);

        try {
            const session = await getTeacherSession();
            const response = await api.get('/teacher/sections-for-subject', {
                params: {
                    subject_id: cls.subjectId,
                    study_year: cls.year,
                },
                headers: { Authorization: `Bearer ${session.token}` }
            });

            if (response.data && response.data.sections) {
                const sections = response.data.sections;
                if (sections.length === 1) {
                    // Only one section — auto-navigate directly
                    setSectionModal(false);
                    navigation.navigate('EnterMarksDetail', {
                        subjectId: cls.subjectId,
                        subjectName: cls.subjectName,
                        year: cls.year,
                        section: sections[0],
                        branch: cls.branch
                    });
                    return;
                }
                setAvailableSections(sections);
            } else {
                setAvailableSections([]);
            }
        } catch (error) {
            console.error('Error fetching sections:', error);
            setAvailableSections([]);
            Alert.alert('Error', 'Failed to load sections.');
        } finally {
            setLoadingSections(false);
        }
    };

    const handleSectionSelect = (section) => {
        setSectionModal(false);
        if (selectedClass) {
            navigation.navigate('EnterMarksDetail', {
                subjectId: selectedClass.subjectId,
                subjectName: selectedClass.subjectName,
                year: selectedClass.year,
                section: section,
                branch: selectedClass.branch
            });
        }
    };

    if (loading) {
        return (
            <View style={[styles.container, styles.center]}>
                <ActivityIndicator size="large" color={colors.teacher} />
            </View>
        );
    }

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor={colors.background} />

            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}>
                    <Text style={styles.backText}>← Back</Text>
                </TouchableOpacity>
                <Text style={styles.title}>📊 Enter Marks</Text>
                <Text style={styles.subtitle}>Select a Class</Text>
            </View>

            <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
                {classes.length === 0 ? (
                    <View style={styles.emptyState}>
                        <Text style={styles.emptyText}>No classes assigned.</Text>
                    </View>
                ) : (
                    classes.map((cls, index) => (
                        <TouchableOpacity
                            key={`${cls.subjectId}-${index}`}
                            style={styles.card}
                            onPress={() => handleClassPress(cls)}
                        >
                            <View style={styles.cardHeader}>
                                <Text style={styles.subjectName}>{cls.subjectName}</Text>
                                <View style={styles.badge}>
                                    <Text style={styles.badgeText}>{cls.subjectCode}</Text>
                                </View>
                            </View>

                            <View style={styles.divider} />

                            <View style={styles.cardDetails}>
                                <View style={styles.detailRow}>
                                    <Text style={styles.detailLabel}>Branch:</Text>
                                    <Text style={styles.detailValue}>{cls.branch}</Text>
                                </View>
                                <View style={styles.detailRow}>
                                    <Text style={styles.detailLabel}>Year:</Text>
                                    <Text style={styles.detailValue}>{cls.year}</Text>
                                </View>
                                <View style={styles.detailRow}>
                                    <Text style={styles.detailLabel}>Section:</Text>
                                    <Text style={styles.detailValue}>
                                        {cls.section && cls.section !== 'None' && cls.section !== 'null' ? cls.section : 'All (Tap to choose)'}
                                    </Text>
                                </View>
                            </View>
                        </TouchableOpacity>
                    ))
                )}
            </ScrollView>

            {/* Section Picker Modal */}
            <Modal
                visible={sectionModal}
                transparent={true}
                animationType="fade"
                onRequestClose={() => setSectionModal(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>Select Section</Text>
                        <Text style={styles.modalSubtitle}>
                            {selectedClass?.subjectName} • {selectedClass?.year}
                        </Text>

                        {loadingSections ? (
                            <ActivityIndicator size="large" color={colors.teacher} style={{ marginVertical: 30 }} />
                        ) : availableSections.length === 0 ? (
                            <Text style={styles.noSectionsText}>No sections found for this class.</Text>
                        ) : (
                            <View style={styles.sectionGrid}>
                                {availableSections.map(section => (
                                    <TouchableOpacity
                                        key={section}
                                        style={styles.sectionButton}
                                        onPress={() => handleSectionSelect(section)}
                                    >
                                        <Text style={styles.sectionButtonText}>Section {section}</Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        )}

                        <TouchableOpacity
                            style={styles.cancelButton}
                            onPress={() => setSectionModal(false)}
                        >
                            <Text style={styles.cancelButtonText}>Cancel</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    center: {
        justifyContent: 'center',
        alignItems: 'center',
    },
    header: {
        padding: spacing.lg,
        paddingTop: spacing.xl,
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(255,255,255,0.1)',
    },
    backText: {
        color: colors.textSecondary,
        fontSize: 16,
        marginBottom: spacing.sm,
    },
    title: {
        ...typography.h1,
        marginBottom: spacing.xs,
    },
    subtitle: {
        ...typography.body,
        color: colors.textSecondary,
    },
    scrollView: {
        flex: 1,
    },
    scrollContent: {
        padding: spacing.lg,
    },
    card: {
        backgroundColor: colors.card,
        borderRadius: borderRadius.lg,
        padding: spacing.lg,
        marginBottom: spacing.md,
        ...shadows.md,
        borderLeftWidth: 4,
        borderLeftColor: colors.teacher,
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: spacing.md,
    },
    subjectName: {
        ...typography.h3,
        flex: 1,
        color: colors.text,
    },
    badge: {
        backgroundColor: 'rgba(52, 152, 219, 0.2)',
        paddingHorizontal: spacing.sm,
        paddingVertical: 2,
        borderRadius: borderRadius.sm,
    },
    badgeText: {
        color: '#3498db',
        fontWeight: '700',
        fontSize: 12,
    },
    divider: {
        height: 1,
        backgroundColor: colors.surface,
        marginBottom: spacing.md,
    },
    cardDetails: {
        gap: spacing.sm,
    },
    detailRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    detailLabel: {
        color: colors.textMuted,
        fontSize: 14,
    },
    detailValue: {
        color: colors.text,
        fontWeight: '600',
        fontSize: 14,
    },
    emptyState: {
        alignItems: 'center',
        marginTop: 50,
    },
    emptyText: {
        color: colors.textMuted,
    },
    // Modal styles
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.7)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalContent: {
        backgroundColor: colors.card,
        borderRadius: borderRadius.lg,
        padding: spacing.xl,
        width: '85%',
        maxWidth: 400,
    },
    modalTitle: {
        ...typography.h2,
        textAlign: 'center',
        marginBottom: spacing.xs,
    },
    modalSubtitle: {
        ...typography.body,
        color: colors.textSecondary,
        textAlign: 'center',
        marginBottom: spacing.lg,
    },
    noSectionsText: {
        color: colors.textMuted,
        textAlign: 'center',
        marginVertical: spacing.lg,
    },
    sectionGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        gap: spacing.md,
        marginBottom: spacing.lg,
    },
    sectionButton: {
        backgroundColor: colors.teacher,
        paddingVertical: spacing.md,
        paddingHorizontal: spacing.xl,
        borderRadius: borderRadius.md,
        minWidth: 120,
        alignItems: 'center',
    },
    sectionButtonText: {
        color: '#FFF',
        fontWeight: '700',
        fontSize: 16,
    },
    cancelButton: {
        paddingVertical: spacing.md,
        alignItems: 'center',
    },
    cancelButtonText: {
        color: colors.textSecondary,
        fontSize: 16,
    },
});

export default MarksClassSelectionScreen;
