import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    StatusBar,
    SafeAreaView,
    Alert,
    ActivityIndicator,
    Modal,
    Platform
} from 'react-native';
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import { getBranches, getStudents, transferStudents, getBranchSections } from '../../services/api';

const YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year'];

const BranchAllocationScreen = ({ navigation }) => {
    // State
    const [loading, setLoading] = useState(false);
    const [transferring, setTransferring] = useState(false);
    const [branches, setBranches] = useState([]);

    // Selection State
    const [sourceBranch, setSourceBranch] = useState(null);
    const [sourceYear, setSourceYear] = useState('1st Year');
    const [sourceSection, setSourceSection] = useState(null);
    const [sourceSections, setSourceSections] = useState([]);
    const [targetBranch, setTargetBranch] = useState(null);
    const [targetYear, setTargetYear] = useState('2nd Year');
    const [targetSection, setTargetSection] = useState(null);
    const [targetSections, setTargetSections] = useState([]);

    // Data State
    const [students, setStudents] = useState([]);
    const [selectedStudents, setSelectedStudents] = useState([]);
    const [showSourceBranchModal, setShowSourceBranchModal] = useState(false);
    const [showTargetBranchModal, setShowTargetBranchModal] = useState(false);
    const [showSourceSectionModal, setShowSourceSectionModal] = useState(false);
    const [showTargetSectionModal, setShowTargetSectionModal] = useState(false);

    useEffect(() => {
        fetchMetadata();
    }, []);

    // Fetch source sections when source branch or year changes
    useEffect(() => {
        if (sourceBranch) {
            fetchSections(sourceBranch.id, sourceYear, 'source');
        } else {
            setSourceSections([]);
            setSourceSection(null);
        }
    }, [sourceBranch, sourceYear]);

    // Fetch target sections when target branch or year changes
    useEffect(() => {
        if (targetBranch) {
            fetchSections(targetBranch.id, targetYear, 'target');
        } else {
            setTargetSections([]);
            setTargetSection(null);
        }
    }, [targetBranch, targetYear]);

    const fetchMetadata = async () => {
        try {
            setLoading(true);
            const branchData = await getBranches();
            setBranches(branchData.branches);
        } catch (error) {
            console.error(error);
            Alert.alert('Error', 'Failed to load branches');
        } finally {
            setLoading(false);
        }
    };

    const fetchSections = async (branchId, year, type) => {
        try {
            const res = await getBranchSections(branchId);
            const allSections = res.sections || res || [];
            // Filter sections by matching year
            const filtered = allSections.filter(s => s.study_year === year);
            const sectionNames = [...new Set(filtered.map(s => s.name || s.section))].sort();
            if (type === 'source') {
                setSourceSections(sectionNames);
                setSourceSection(null);
            } else {
                setTargetSections(sectionNames);
                setTargetSection(null);
            }
        } catch (error) {
            console.error('Failed to load sections:', error);
        }
    };

    const fetchStudents = async () => {
        if (!sourceBranch) {
            Alert.alert('Error', 'Please select a source branch');
            return;
        }

        try {
            setLoading(true);
            const filters = {
                branchId: sourceBranch.id,
                year: sourceYear,
            };
            if (sourceSection) filters.section = sourceSection;
            const response = await getStudents(filters);
            setStudents(response.students);
            setSelectedStudents([]);
        } catch (error) {
            console.error(error);
            Alert.alert('Error', 'Failed to load students');
        } finally {
            setLoading(false);
        }
    };

    const handleSelectAll = () => {
        if (selectedStudents.length === students.length) {
            setSelectedStudents([]);
        } else {
            setSelectedStudents(students.map(s => s.id));
        }
    };

    const toggleStudentSelection = (id) => {
        if (selectedStudents.includes(id)) {
            setSelectedStudents(selectedStudents.filter(sid => sid !== id));
        } else {
            setSelectedStudents([...selectedStudents, id]);
        }
    };

    const handleTransfer = () => {
        if (selectedStudents.length === 0) {
            Alert.alert('Error', 'Please select at least one student');
            return;
        }
        if (!targetBranch) {
            Alert.alert('Error', 'Please select a target branch');
            return;
        }
        if (!targetSection) {
            Alert.alert('Error', 'Please select a target section');
            return;
        }

        Alert.alert(
            'Confirm Transfer',
            `Move ${selectedStudents.length} student(s) to:\n\n${targetBranch.name}\n${targetYear} — Section ${targetSection}`,
            [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Confirm', style: 'destructive', onPress: executeTransfer }
            ]
        );
    };

    const executeTransfer = async () => {
        try {
            setTransferring(true);
            const response = await transferStudents(
                selectedStudents,
                targetBranch.id,
                targetYear,
                targetSection
            );

            if (response.status === 'success') {
                const d = response.data_cleaned || {};
                Alert.alert(
                    '✅ Transfer Complete',
                    `${response.message}\n\nData cleaned:\n• ${d.attendance_records || 0} attendance records\n• ${d.marks_entries || 0} marks entries\n• ${d.leave_applications || 0} leave applications`
                );
                fetchStudents(); // Refresh list
            }
        } catch (error) {
            console.error(error);
            Alert.alert('Error', 'Failed to transfer students');
        } finally {
            setTransferring(false);
        }
    };

    const BranchSelector = ({ label, selected, onPress, placeholder }) => (
        <TouchableOpacity style={styles.selector} onPress={onPress}>
            <Text style={styles.selectorLabel}>{label}</Text>
            <Text style={[styles.selectorValue, !selected && styles.placeholder]}>
                {selected ? selected.name : placeholder}
            </Text>
            <Text style={styles.selectorIcon}>▼</Text>
        </TouchableOpacity>
    );

    const SectionSelector = ({ label, selected, onPress, placeholder, sections }) => (
        <TouchableOpacity
            style={[styles.selector, sections.length === 0 && { opacity: 0.5 }]}
            onPress={sections.length > 0 ? onPress : null}
            disabled={sections.length === 0}
        >
            <Text style={styles.selectorLabel}>{label}</Text>
            <Text style={[styles.selectorValue, !selected && styles.placeholder]}>
                {selected || (sections.length === 0 ? 'Select branch first' : placeholder)}
            </Text>
            <Text style={styles.selectorIcon}>▼</Text>
        </TouchableOpacity>
    );

    const YearSelector = ({ label, selected, onSelect }) => (
        <View style={styles.yearSelectorContainer}>
            <Text style={styles.selectorLabel}>{label}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.yearScroll}>
                {YEARS.map(year => (
                    <TouchableOpacity
                        key={year}
                        style={[styles.yearChip, selected === year && styles.yearChipSelected]}
                        onPress={() => onSelect(year)}
                    >
                        <Text style={[styles.yearChipText, selected === year && styles.yearChipTextSelected]}>
                            {year}
                        </Text>
                    </TouchableOpacity>
                ))}
            </ScrollView>
        </View>
    );

    const BranchModal = ({ visible, onClose, title, onSelect }) => (
        <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
            <View style={styles.modalOverlay}>
                <View style={styles.modalContent}>
                    <Text style={styles.modalTitle}>{title}</Text>
                    <ScrollView>
                        {branches.map(b => (
                            <TouchableOpacity
                                key={b.id}
                                style={styles.modalItem}
                                onPress={() => { onSelect(b); onClose(); }}
                            >
                                <Text style={styles.modalItemText}>{b.name} ({b.code})</Text>
                            </TouchableOpacity>
                        ))}
                    </ScrollView>
                    <TouchableOpacity style={styles.closeButton} onPress={onClose}>
                        <Text style={styles.closeButtonText}>Close</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </Modal>
    );

    const SectionModal = ({ visible, onClose, title, sections, onSelect }) => (
        <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
            <View style={styles.modalOverlay}>
                <View style={styles.modalContent}>
                    <Text style={styles.modalTitle}>{title}</Text>
                    <ScrollView>
                        {sections.map(s => (
                            <TouchableOpacity
                                key={s}
                                style={styles.modalItem}
                                onPress={() => { onSelect(s); onClose(); }}
                            >
                                <Text style={styles.modalItemText}>Section {s}</Text>
                            </TouchableOpacity>
                        ))}
                    </ScrollView>
                    <TouchableOpacity style={styles.closeButton} onPress={onClose}>
                        <Text style={styles.closeButtonText}>Close</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </Modal>
    );

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor={colors.background} />

            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}>
                    <Text style={styles.backText}>← Back</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Student Transfer</Text>
            </View>

            <View style={styles.configContainer}>
                {/* Source Configuration */}
                <View style={[styles.configCard, { borderColor: colors.primary }]}>
                    <Text style={[styles.configTitle, { color: colors.primary }]}>FROM (Source)</Text>
                    <BranchSelector
                        label="Branch"
                        selected={sourceBranch}
                        onPress={() => setShowSourceBranchModal(true)}
                        placeholder="Select Source Branch"
                    />
                    <YearSelector label="Year" selected={sourceYear} onSelect={setSourceYear} />
                    <SectionSelector
                        label="Section"
                        selected={sourceSection}
                        onPress={() => setShowSourceSectionModal(true)}
                        placeholder="All Sections"
                        sections={sourceSections}
                    />
                    <TouchableOpacity style={styles.fetchButton} onPress={fetchStudents}>
                        <Text style={styles.fetchButtonText}>Fetch Students</Text>
                    </TouchableOpacity>
                </View>

                {/* Target Arrow */}
                <View style={styles.arrowContainer}>
                    <Text style={styles.arrowText}>⬇ Move To ⬇</Text>
                </View>

                {/* Target Configuration */}
                <View style={[styles.configCard, { borderColor: colors.secondary }]}>
                    <Text style={[styles.configTitle, { color: colors.secondary }]}>TO (Target)</Text>
                    <BranchSelector
                        label="Branch"
                        selected={targetBranch}
                        onPress={() => setShowTargetBranchModal(true)}
                        placeholder="Select Target Branch"
                    />
                    <YearSelector label="Year" selected={targetYear} onSelect={setTargetYear} />
                    <SectionSelector
                        label="Section"
                        selected={targetSection}
                        onPress={() => setShowTargetSectionModal(true)}
                        placeholder="Select Section"
                        sections={targetSections}
                    />
                </View>
            </View>

            {/* Students List */}
            <View style={styles.listHeader}>
                <Text style={styles.listCount}>
                    {students.length > 0 ? `${students.length} Students Found` : 'No students fetched'}
                </Text>
                {students.length > 0 && (
                    <TouchableOpacity onPress={handleSelectAll}>
                        <Text style={styles.selectAllText}>
                            {selectedStudents.length === students.length ? 'Deselect All' : 'Select All'}
                        </Text>
                    </TouchableOpacity>
                )}
            </View>

            <ScrollView style={styles.studentList}>
                {loading && <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 20 }} />}

                {!loading && students.map(student => (
                    <TouchableOpacity
                        key={student.id}
                        style={[
                            styles.studentCard,
                            selectedStudents.includes(student.id) && styles.studentCardSelected
                        ]}
                        onPress={() => toggleStudentSelection(student.id)}
                    >
                        <View style={[
                            styles.checkbox,
                            selectedStudents.includes(student.id) && styles.checkboxSelected
                        ]}>
                            {selectedStudents.includes(student.id) && <Text style={styles.checkmark}>✓</Text>}
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.studentName}>{student.name}</Text>
                            <Text style={styles.studentId}>{student.college_id}</Text>
                        </View>
                        {student.section && (
                            <View style={styles.sectionBadge}>
                                <Text style={styles.sectionBadgeText}>Sec {student.section}</Text>
                            </View>
                        )}
                    </TouchableOpacity>
                ))}
                <View style={{ height: 100 }} />
            </ScrollView>

            {/* Footer Action */}
            {selectedStudents.length > 0 && (
                <View style={styles.footer}>
                    <TouchableOpacity
                        style={[styles.transferButton, transferring && { opacity: 0.6 }]}
                        onPress={handleTransfer}
                        disabled={transferring}
                    >
                        {transferring ? (
                            <ActivityIndicator color="#FFF" />
                        ) : (
                            <Text style={styles.transferButtonText}>
                                Transfer {selectedStudents.length} Student{selectedStudents.length > 1 ? 's' : ''}
                            </Text>
                        )}
                    </TouchableOpacity>
                </View>
            )}

            {/* Modals */}
            <BranchModal visible={showSourceBranchModal} onClose={() => setShowSourceBranchModal(false)}
                title="Select Source Branch" onSelect={setSourceBranch} />
            <BranchModal visible={showTargetBranchModal} onClose={() => setShowTargetBranchModal(false)}
                title="Select Target Branch" onSelect={setTargetBranch} />
            <SectionModal visible={showSourceSectionModal} onClose={() => setShowSourceSectionModal(false)}
                title="Select Source Section" sections={sourceSections} onSelect={setSourceSection} />
            <SectionModal visible={showTargetSectionModal} onClose={() => setShowTargetSectionModal(false)}
                title="Select Target Section" sections={targetSections} onSelect={setTargetSection} />
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: spacing.md,
        paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight + 10 : spacing.md,
        backgroundColor: colors.surface,
        ...shadows.sm,
        zIndex: 10
    },
    backText: {
        color: colors.primary,
        fontSize: 16,
        padding: spacing.sm,
    },
    headerTitle: {
        ...typography.h2,
        flex: 1,
        textAlign: 'center',
        marginRight: 40,
    },
    configContainer: {
        padding: spacing.md,
        backgroundColor: colors.surface,
        borderBottomLeftRadius: borderRadius.lg,
        borderBottomRightRadius: borderRadius.lg,
        ...shadows.sm,
        zIndex: 5
    },
    configCard: {
        backgroundColor: colors.background,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        borderLeftWidth: 4,
    },
    configTitle: {
        ...typography.caption,
        fontWeight: '700',
        marginBottom: spacing.xs,
        textTransform: 'uppercase',
    },
    selector: {
        backgroundColor: colors.surface,
        padding: spacing.sm,
        borderRadius: borderRadius.sm,
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: spacing.sm,
        borderWidth: 1,
        borderColor: colors.border,
    },
    selectorLabel: {
        ...typography.caption,
        color: colors.textSecondary,
        width: 60,
    },
    selectorValue: {
        ...typography.body,
        flex: 1,
        fontWeight: '600',
    },
    placeholder: {
        color: colors.textMuted,
        fontWeight: '400',
    },
    selectorIcon: {
        color: colors.textMuted,
        fontSize: 12,
    },
    yearSelectorContainer: {
        marginBottom: spacing.sm,
    },
    yearScroll: {
        flexDirection: 'row',
    },
    yearChip: {
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.xs,
        backgroundColor: colors.surface,
        borderRadius: borderRadius.full,
        marginRight: spacing.sm,
        borderWidth: 1,
        borderColor: colors.border,
    },
    yearChipSelected: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    yearChipText: {
        fontSize: 12,
        color: colors.textSecondary,
    },
    yearChipTextSelected: {
        color: '#FFFFFF',
        fontWeight: '600',
    },
    fetchButton: {
        backgroundColor: colors.primary,
        padding: spacing.sm,
        borderRadius: borderRadius.md,
        alignItems: 'center',
        marginTop: spacing.xs,
    },
    fetchButtonText: {
        color: '#FFFFFF',
        fontWeight: '600',
        fontSize: 14,
    },
    arrowContainer: {
        alignItems: 'center',
        marginVertical: spacing.xs,
    },
    arrowText: {
        fontSize: 12,
        color: colors.textMuted,
        fontWeight: '700',
        backgroundColor: colors.surface,
        paddingHorizontal: spacing.sm,
        paddingVertical: 2,
        borderRadius: borderRadius.full,
    },
    listHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.md,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    listCount: {
        ...typography.caption,
        color: colors.textSecondary,
    },
    selectAllText: {
        ...typography.caption,
        color: colors.primary,
        fontWeight: '700',
    },
    studentList: {
        flex: 1,
        padding: spacing.md,
    },
    studentCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.surface,
        padding: spacing.md,
        borderRadius: borderRadius.md,
        marginBottom: spacing.sm,
        borderWidth: 1,
        borderColor: 'transparent',
    },
    studentCardSelected: {
        borderColor: colors.primary,
        backgroundColor: 'rgba(99, 102, 241, 0.15)',
    },
    checkbox: {
        width: 24,
        height: 24,
        borderRadius: 4,
        borderWidth: 2,
        borderColor: colors.textMuted,
        marginRight: spacing.md,
        justifyContent: 'center',
        alignItems: 'center',
    },
    checkboxSelected: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    checkmark: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '700',
    },
    studentName: {
        ...typography.body,
        fontWeight: '600',
    },
    studentId: {
        ...typography.caption,
        color: colors.textSecondary,
    },
    sectionBadge: {
        backgroundColor: 'rgba(99, 102, 241, 0.15)',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    sectionBadgeText: {
        fontSize: 11,
        color: colors.primary,
        fontWeight: '600',
    },
    footer: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        padding: spacing.lg,
        backgroundColor: colors.surface,
        borderTopWidth: 1,
        borderTopColor: colors.border,
    },
    transferButton: {
        backgroundColor: colors.secondary,
        padding: spacing.md,
        borderRadius: borderRadius.lg,
        alignItems: 'center',
        ...shadows.md,
    },
    transferButtonText: {
        color: '#FFFFFF',
        fontSize: 18,
        fontWeight: '700',
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: spacing.xl,
    },
    modalContent: {
        width: '100%',
        backgroundColor: colors.surface,
        borderRadius: borderRadius.lg,
        padding: spacing.lg,
        maxHeight: '80%',
    },
    modalTitle: {
        ...typography.h3,
        marginBottom: spacing.md,
        textAlign: 'center',
    },
    modalItem: {
        padding: spacing.md,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    modalItemText: {
        ...typography.body,
    },
    closeButton: {
        marginTop: spacing.md,
        padding: spacing.md,
        backgroundColor: colors.textMuted,
        borderRadius: borderRadius.md,
        alignItems: 'center',
    },
    closeButtonText: {
        color: '#FFFFFF',
        fontWeight: '600',
    }
});

export default BranchAllocationScreen;
