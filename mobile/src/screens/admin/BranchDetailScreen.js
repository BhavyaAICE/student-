import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    StatusBar,
    SafeAreaView,
    Modal,
    TextInput,
    Alert,
    ActivityIndicator,
} from 'react-native';
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';

const YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year'];

import { createBranchSections, getBranchSections, deleteSection, getSectionStudentCounts } from '../../services/api';

const BranchDetailScreen = ({ route, navigation }) => {
    const { branch } = route.params;
    const [sections, setSections] = useState({});
    const [studentCounts, setStudentCounts] = useState({}); // { '1st Year-A': 45, '1st Year-B': 42 }
    const [nonActiveCount, setNonActiveCount] = useState(0); // Alumni/Archived students still linked
    const [modalVisible, setModalVisible] = useState(false);
    const [selectedYear, setSelectedYear] = useState(null);
    const [sectionCount, setSectionCount] = useState('');
    const [expandedYear, setExpandedYear] = useState(null);
    const [loading, setLoading] = useState(false);

    const fetchSections = async () => {
        try {
            const response = await getBranchSections(branch.id);
            if (response.status === 'success') {
                setSections(response.sections);
            }
        } catch (error) {
            console.error(error);
            Alert.alert('Error', 'Failed to load sections');
        }
    };

    const fetchStudentCounts = async () => {
        try {
            const response = await getSectionStudentCounts(branch.id);
            if (response.counts) {
                setStudentCounts(response.counts);
            }
            setNonActiveCount(response.non_active_count || 0);
        } catch (error) {
            console.error('Error loading student counts:', error);
        }
    };

    useEffect(() => {
        fetchSections();
        fetchStudentCounts();
    }, [branch]);

    const handleYearTap = (year) => {
        const yearSections = sections[year] || [];

        if (yearSections.length > 0) {
            // Toggle expand/collapse
            setExpandedYear(expandedYear === year ? null : year);
        } else {
            // Open modal to create sections
            setSelectedYear(year);
            setSectionCount('');
            setModalVisible(true);
        }
    };

    const handleCreateSections = async () => {
        const count = parseInt(sectionCount);
        if (!count || count < 1 || count > 10) {
            Alert.alert('Error', 'Please enter a number between 1 and 10');
            return;
        }

        try {
            setLoading(true);
            const response = await createBranchSections(branch.id, selectedYear, count);

            if (response.status === 'success') {
                await fetchSections(); // Reload from server
                await fetchStudentCounts(); // Reload student counts
                setModalVisible(false);
                setExpandedYear(selectedYear); // Auto-expand after creation
                Alert.alert('Success', `Created ${response.sections.length} sections`);
            }
        } catch (error) {
            console.error(error);
            Alert.alert('Error', 'Failed to create sections');
        } finally {
            setLoading(false);
        }
    };

    const handleSectionTap = (year, section) => {
        // Navigate to section detail or student list
        Alert.alert(
            `${branch.code} - ${year} - Section ${section}`,
            `Students in this section: ${studentCounts[`${year}-${section}`] || 0}\n\nWhen students are registered with this branch/year/section, they will appear here.`,
            [{ text: 'OK' }]
        );
    };

    const handleDeleteSection = (sectionId, sectionName, year) => {
        Alert.alert(
            'Delete Section',
            `Are you sure you want to delete Section ${sectionName}?\n\nThis will only work if there are no students in this section.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await deleteSection(sectionId);
                            Alert.alert('Success', 'Section deleted successfully');
                            await fetchSections();
                        } catch (error) {
                            console.error('Delete error:', error);
                            Alert.alert(
                                'Error',
                                error.response?.data?.detail || 'Failed to delete section. It may contain students.'
                            );
                        }
                    },
                },
            ]
        );
    };

    const getYearColor = (year) => {
        switch (year) {
            case '1st Year': return '#10B981';
            case '2nd Year': return '#6366F1';
            case '3rd Year': return '#F59E0B';
            case '4th Year': return '#EF4444';
            default: return colors.primary;
        }
    };

    const getYearEmoji = (year) => {
        switch (year) {
            case '1st Year': return '🌱';
            case '2nd Year': return '📚';
            case '3rd Year': return '💡';
            case '4th Year': return '🎓';
            default: return '📖';
        }
    };

    const getTotalStudentsForYear = (year) => {
        const yearSections = sections[year] || [];
        return yearSections.reduce((sum, sec) => sum + (studentCounts[`${year}-${typeof sec === 'object' ? sec.name : sec}`] || 0), 0);
    };

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor={colors.background} />

            <ScrollView style={styles.scrollView}>
                {/* Header */}
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => navigation.goBack()}>
                        <Text style={styles.backText}>← Back</Text>
                    </TouchableOpacity>
                    <View style={styles.branchBadge}>
                        <Text style={styles.branchCode}>{branch.code}</Text>
                    </View>
                    <Text style={styles.title}>{branch.name}</Text>
                    <Text style={styles.subtitle}>Tap a year to manage sections</Text>
                </View>

                {/* Year Cards with Sections */}
                <View style={styles.yearList}>
                    {YEARS.map((year) => {
                        const yearSections = sections[year] || [];
                        const hasData = yearSections.length > 0;
                        const isExpanded = expandedYear === year;
                        const totalStudents = getTotalStudentsForYear(year);

                        return (
                            <View key={year} style={styles.yearContainer}>
                                {/* Year Header Card */}
                                <TouchableOpacity
                                    style={[styles.yearCard, { borderColor: getYearColor(year) }]}
                                    onPress={() => handleYearTap(year)}
                                >
                                    <View style={[styles.yearIcon, { backgroundColor: getYearColor(year) }]}>
                                        <Text style={styles.yearEmoji}>{getYearEmoji(year)}</Text>
                                    </View>
                                    <View style={styles.yearInfo}>
                                        <Text style={styles.yearTitle}>{year}</Text>
                                        {hasData ? (
                                            <Text style={styles.yearMeta}>
                                                {yearSections.length} Sections • {totalStudents} Students
                                            </Text>
                                        ) : (
                                            <Text style={styles.yearMetaMuted}>Tap to add sections</Text>
                                        )}
                                    </View>
                                    <View style={[styles.yearIndicator, { backgroundColor: getYearColor(year) }]}>
                                        <Text style={styles.indicatorText}>
                                            {hasData ? (isExpanded ? '▼' : '▶') : '+'}
                                        </Text>
                                    </View>
                                </TouchableOpacity>

                                {/* Section Boxes (shown when expanded) */}
                                {hasData && isExpanded && (
                                    <View style={styles.sectionsGrid}>
                                        {yearSections.map((section) => {
                                            const secName = typeof section === 'object' ? section.name : section;
                                            const secId = typeof section === 'object' ? section.id : 0;
                                            const count = studentCounts[`${year}-${secName}`] || 0;
                                            return (
                                                <TouchableOpacity
                                                    key={secId || secName}
                                                    style={[styles.sectionBox, { borderColor: getYearColor(year) }]}
                                                    onPress={() => handleSectionTap(year, secName)}
                                                    onLongPress={() => handleDeleteSection(secId, secName, year)}
                                                >
                                                    <View style={[styles.sectionBadge, { backgroundColor: getYearColor(year) }]}>
                                                        <Text style={styles.sectionLetter}>{secName}</Text>
                                                    </View>
                                                    <Text style={styles.sectionName}>Section {secName}</Text>
                                                    <Text style={styles.sectionCount}>{count} students</Text>
                                                    <Text style={styles.deleteHint}>Long press to delete</Text>
                                                </TouchableOpacity>
                                            );
                                        })}

                                        {/* Add More Sections Button */}
                                        <TouchableOpacity
                                            style={styles.addSectionBox}
                                            onPress={() => {
                                                setSelectedYear(year);
                                                setSectionCount('');
                                                setModalVisible(true);
                                            }}
                                        >
                                            <Text style={styles.addSectionIcon}>+</Text>
                                            <Text style={styles.addSectionText}>Add More</Text>
                                        </TouchableOpacity>
                                    </View>
                                )}
                            </View>
                        );
                    })}
                </View>

                {/* Alumni/Archived Warning */}
                {nonActiveCount > 0 && (
                    <View style={[styles.infoCard, { borderLeftColor: '#F59E0B' }]}>
                        <Text style={styles.infoTitle}>⚠️ {nonActiveCount} Alumni/Archived Students</Text>
                        <Text style={styles.infoText}>
                            There are {nonActiveCount} alumni or archived students still linked to this branch.
                            They will be automatically unlinked if you delete this branch.
                        </Text>
                    </View>
                )}

                {/* Info Card */}
                <View style={styles.infoCard}>
                    <Text style={styles.infoTitle}>📌 How it works</Text>
                    <Text style={styles.infoText}>
                        1. Create sections for each year{'\n'}
                        2. When registering students, select Branch → Year → Section{'\n'}
                        3. Students will automatically appear in their section box
                    </Text>
                </View>

                <View style={styles.footer} />
            </ScrollView>

            {/* Section Creation Modal */}
            <Modal
                visible={modalVisible}
                animationType="slide"
                transparent={true}
                onRequestClose={() => setModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalEmoji}>{getYearEmoji(selectedYear)}</Text>
                        <Text style={styles.modalTitle}>{selectedYear}</Text>
                        <Text style={styles.modalSubtitle}>
                            How many sections do you want to create?
                        </Text>

                        <View style={styles.inputContainer}>
                            <TextInput
                                style={styles.input}
                                placeholder="e.g., 3"
                                placeholderTextColor={colors.textMuted}
                                value={sectionCount}
                                onChangeText={setSectionCount}
                                keyboardType="number-pad"
                                maxLength={2}
                            />
                            <Text style={styles.inputHint}>
                                {sectionCount ? `Will create: ${Array.from({ length: Math.min(parseInt(sectionCount) || 0, 10) }, (_, i) => String.fromCharCode(65 + i)).join(', ') || 'None'}` : 'Enter 1-10'}
                            </Text>
                        </View>

                        <View style={styles.previewCard}>
                            <Text style={styles.previewTitle}>Preview:</Text>
                            <Text style={styles.previewText}>
                                {branch.code} → {selectedYear} → Section {sectionCount ? Array.from({ length: Math.min(parseInt(sectionCount) || 0, 10) }, (_, i) => String.fromCharCode(65 + i)).join(', ') : '?'}
                            </Text>
                        </View>

                        <View style={styles.modalActions}>
                            <TouchableOpacity
                                style={styles.cancelButton}
                                onPress={() => setModalVisible(false)}
                            >
                                <Text style={styles.cancelButtonText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.saveButton, { backgroundColor: getYearColor(selectedYear) }]}
                                onPress={handleCreateSections}
                            >
                                <Text style={styles.saveButtonText}>Create</Text>
                            </TouchableOpacity>
                        </View>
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
    scrollView: {
        flex: 1,
    },
    header: {
        padding: spacing.lg,
        paddingTop: spacing.xl,
        alignItems: 'center',
    },
    backText: {
        color: colors.textSecondary,
        fontSize: 16,
        alignSelf: 'flex-start',
        marginBottom: spacing.md,
    },
    branchBadge: {
        backgroundColor: colors.primary,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.sm,
        borderRadius: borderRadius.lg,
        marginBottom: spacing.sm,
    },
    branchCode: {
        color: '#FFFFFF',
        fontSize: 20,
        fontWeight: '700',
    },
    title: {
        ...typography.h1,
        textAlign: 'center',
    },
    subtitle: {
        ...typography.body,
        color: colors.textSecondary,
        marginTop: 4,
    },
    yearList: {
        padding: spacing.lg,
    },
    yearContainer: {
        marginBottom: spacing.md,
    },
    yearCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        borderWidth: 2,
        ...shadows.sm,
    },
    yearIcon: {
        width: 48,
        height: 48,
        borderRadius: borderRadius.md,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: spacing.md,
    },
    yearEmoji: {
        fontSize: 24,
    },
    yearInfo: {
        flex: 1,
    },
    yearTitle: {
        ...typography.h3,
        color: colors.text,
    },
    yearMeta: {
        ...typography.bodySmall,
        color: colors.secondary,
        marginTop: 2,
    },
    yearMetaMuted: {
        ...typography.bodySmall,
        color: colors.textMuted,
        fontStyle: 'italic',
        marginTop: 2,
    },
    yearIndicator: {
        width: 32,
        height: 32,
        borderRadius: 16,
        justifyContent: 'center',
        alignItems: 'center',
    },
    indicatorText: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '700',
    },
    sectionsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        paddingHorizontal: spacing.sm,
        paddingTop: spacing.sm,
        gap: spacing.sm,
    },
    sectionBox: {
        width: '30%',
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        alignItems: 'center',
        borderWidth: 2,
        ...shadows.sm,
    },
    sectionBadge: {
        width: 40,
        height: 40,
        borderRadius: 20,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: spacing.xs,
    },
    sectionLetter: {
        color: '#FFFFFF',
        fontSize: 18,
        fontWeight: '700',
    },
    sectionName: {
        ...typography.bodySmall,
        color: colors.text,
        fontWeight: '600',
    },
    sectionCount: {
        ...typography.caption,
        color: colors.textMuted,
        marginTop: 2,
    },
    deleteHint: {
        ...typography.caption,
        color: colors.error,
        fontSize: 10,
        marginTop: 4,
        fontStyle: 'italic',
    },
    addSectionBox: {
        width: '30%',
        backgroundColor: colors.surface,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        alignItems: 'center',
        borderWidth: 2,
        borderColor: colors.surface,
        borderStyle: 'dashed',
    },
    addSectionIcon: {
        fontSize: 24,
        color: colors.textMuted,
        marginBottom: spacing.xs,
    },
    addSectionText: {
        ...typography.caption,
        color: colors.textMuted,
    },
    infoCard: {
        margin: spacing.lg,
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        borderLeftWidth: 4,
        borderLeftColor: colors.primary,
    },
    infoTitle: {
        ...typography.body,
        fontWeight: '600',
        color: colors.text,
        marginBottom: spacing.sm,
    },
    infoText: {
        ...typography.bodySmall,
        color: colors.textSecondary,
        lineHeight: 22,
    },
    footer: {
        height: 100,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.8)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: spacing.lg,
    },
    modalContent: {
        width: '100%',
        backgroundColor: colors.card,
        borderRadius: borderRadius.xl,
        padding: spacing.xl,
        alignItems: 'center',
    },
    modalEmoji: {
        fontSize: 48,
        marginBottom: spacing.sm,
    },
    modalTitle: {
        ...typography.h1,
        textAlign: 'center',
    },
    modalSubtitle: {
        ...typography.body,
        color: colors.textSecondary,
        textAlign: 'center',
        marginTop: spacing.sm,
        marginBottom: spacing.lg,
    },
    inputContainer: {
        width: '100%',
        marginBottom: spacing.lg,
    },
    input: {
        backgroundColor: colors.surface,
        borderRadius: borderRadius.md,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.md,
        fontSize: 24,
        color: colors.text,
        textAlign: 'center',
        fontWeight: '700',
    },
    inputHint: {
        ...typography.bodySmall,
        color: colors.textMuted,
        textAlign: 'center',
        marginTop: spacing.sm,
    },
    previewCard: {
        width: '100%',
        backgroundColor: colors.surface,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        marginBottom: spacing.lg,
    },
    previewTitle: {
        ...typography.caption,
        color: colors.textMuted,
        marginBottom: 4,
    },
    previewText: {
        ...typography.body,
        color: colors.primary,
    },
    modalActions: {
        flexDirection: 'row',
        gap: spacing.md,
        width: '100%',
    },
    cancelButton: {
        flex: 1,
        padding: spacing.md,
        borderRadius: borderRadius.md,
        backgroundColor: colors.surface,
        alignItems: 'center',
    },
    cancelButtonText: {
        color: colors.textSecondary,
        fontSize: 16,
        fontWeight: '600',
    },
    saveButton: {
        flex: 1,
        padding: spacing.md,
        borderRadius: borderRadius.md,
        alignItems: 'center',
    },
    saveButtonText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '700',
    },
});

export default BranchDetailScreen;
