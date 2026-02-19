import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    StatusBar,
    ActivityIndicator,
    Alert,
    Modal,
    TextInput,
    Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import { getBranches, getBranchSubjects, createSubject, copyBranchSubjects, deleteSubject, getAllSubjects, getTeachers } from '../../services/api';
import { useFocusEffect } from '@react-navigation/native';

const YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year'];

const ManageSubjectsScreen = ({ navigation }) => {
    // State
    const [loading, setLoading] = useState(false);
    const [branches, setBranches] = useState([]);

    const [selectedBranch, setSelectedBranch] = useState(null);
    const [selectedYear, setSelectedYear] = useState('1st Year');

    const [subjects, setSubjects] = useState([]);
    const [showBranchModal, setShowBranchModal] = useState(false);
    const [showAddModal, setShowAddModal] = useState(false);

    // Import Logic
    const [showImportModal, setShowImportModal] = useState(false);
    const [importSourceBranch, setImportSourceBranch] = useState(null);

    // Add Form State
    const [newSubjectName, setNewSubjectName] = useState('');
    const [newSubjectCode, setNewSubjectCode] = useState('');

    // Teacher Selection Filters
    const [teacherFilterBranch, setTeacherFilterBranch] = useState(null);
    const [teacherFilterYear, setTeacherFilterYear] = useState('1st Year');
    const [teacherFilterDropdownOpen, setTeacherFilterDropdownOpen] = useState(false);

    useEffect(() => {
        fetchBranches();
    }, []);

    // Refresh branches when screen comes into focus
    useFocusEffect(
        useCallback(() => {
            fetchBranches();
            fetchTeachers();
        }, [])
    );

    useEffect(() => {
        if (selectedBranch) {
            fetchSubjects();
        }
    }, [selectedBranch, selectedYear]);

    const fetchBranches = async () => {
        try {
            const data = await getBranches();
            setBranches(data.branches);
        } catch (error) {
            console.error(error);
            Alert.alert('Error', 'Failed to load branches');
        }
    };

    // Teachers Logic
    const [teachers, setTeachers] = useState([]);
    const [selectedTeacherId, setSelectedTeacherId] = useState(null);

    useEffect(() => {
        fetchTeachers();
    }, []);

    const fetchTeachers = async () => {
        try {
            const data = await getTeachers();
            setTeachers(data.teachers || []);
        } catch (error) {
            console.error(error);
        }
    };

    // Filter teachers by selected year AND branch (teachers can have multiple branches)
    // Dynamic filtering based on modal selection
    const availableTeachers = teachers.filter(t => {
        const branchMatch = !teacherFilterBranch || (t.branch_ids && t.branch_ids.includes(teacherFilterBranch.id));
        const yearMatch = !teacherFilterYear || (t.years && t.years.includes(teacherFilterYear));
        return branchMatch && yearMatch;
    });



    const fetchSubjects = async () => {
        try {
            setLoading(true);
            const data = await getBranchSubjects(selectedBranch.id, selectedYear);
            setSubjects(data.subjects);
        } catch (error) {
            console.error(error);
            Alert.alert('Error', 'Failed to load subjects');
        } finally {
            setLoading(false);
        }
    };

    const handleAddSubject = async (addAnother = false) => {
        if (!newSubjectName.trim() || !newSubjectCode.trim()) {
            Alert.alert('Error', 'Please enter Name and Code');
            return;
        }

        try {
            setLoading(true);
            const response = await createSubject(
                selectedBranch.id,
                newSubjectName,
                newSubjectCode,
                selectedYear,
                selectedTeacherId // Optional Teacher ID
            );

            if (response.status === 'success') {
                setNewSubjectName('');
                setNewSubjectCode('');
                setSelectedTeacherId(null);
                fetchSubjects(); // Reload

                if (addAnother) {
                    // Alert.alert('Success', 'Added! Next one...');
                } else {
                    setShowAddModal(false);
                    Alert.alert('Success', 'Subject created!');
                }
            }
        } catch (error) {
            console.error(error);
            Alert.alert('Error', 'Failed to create subject');
        } finally {
            setLoading(false);
        }
    };

    const handleImportSubjects = async () => {
        if (!importSourceBranch) {
            Alert.alert('Error', 'Select a source branch to import from');
            return;
        }

        try {
            setLoading(true);
            const response = await copyBranchSubjects(
                importSourceBranch.id,
                selectedBranch.id,
                selectedYear, // Source Year
                selectedYear  // Target Year
            );

            if (response.status === 'success') {
                setShowImportModal(false);
                fetchSubjects();
                Alert.alert('Success', response.message);
            } else {
                Alert.alert('Info', 'No new subjects to copy');
            }
        } catch (error) {
            console.error(error);
            Alert.alert('Error', 'Failed to import subjects');
        } finally {
            setLoading(false);
        }
    };

    const handleDeleteSubject = (subject) => {
        Alert.alert(
            'Delete Subject',
            `Are you sure you want to delete ${subject.name}?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            setLoading(true);
                            await deleteSubject(subject.id);
                            // Refresh list
                            fetchSubjects();
                            // Alert.alert('Success', 'Subject deleted');
                        } catch (error) {
                            Alert.alert('Error', 'Failed to delete subject');
                        } finally {
                            setLoading(false);
                        }
                    }
                }
            ]
        );
    };

    const BranchDropdown = () => (
        <TouchableOpacity
            style={styles.dropdown}
            onPress={() => setShowBranchModal(true)}
        >
            <View>
                <Text style={styles.dropdownLabel}>Select Branch</Text>
                <Text style={styles.dropdownValue}>
                    {selectedBranch ? selectedBranch.name : 'Tap to select...'}
                </Text>
            </View>
            <Text style={styles.dropdownIcon}>▼</Text>
        </TouchableOpacity>
    );

    const YearSelector = () => (
        <View style={styles.yearContainer}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {YEARS.map(year => (
                    <TouchableOpacity
                        key={year}
                        style={[styles.yearChip, selectedYear === year && styles.yearChipSelected]}
                        onPress={() => setSelectedYear(year)}
                    >
                        <Text style={[styles.yearText, selectedYear === year && styles.yearTextSelected]}>
                            {year}
                        </Text>
                    </TouchableOpacity>
                ))}
            </ScrollView>
        </View>
    );

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor={colors.background} />

            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}>
                    <Text style={styles.backText}>← Back</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Manage Subjects</Text>
                <View style={{ flexDirection: 'row' }}>
                    <TouchableOpacity disabled={!selectedBranch} onPress={() => setShowImportModal(true)} style={{ marginRight: 15 }}>
                        <Text style={[styles.addButton, !selectedBranch && { opacity: 0.5 }, { color: colors.primary }]}>Import</Text>
                    </TouchableOpacity>
                    <TouchableOpacity disabled={!selectedBranch} onPress={() => {
                        setTeacherFilterBranch(selectedBranch);
                        setTeacherFilterYear(selectedYear);
                        setShowAddModal(true);
                    }}>
                        <Text style={[styles.addButton, !selectedBranch && { opacity: 0.5 }]}>+ Add</Text>
                    </TouchableOpacity>
                </View>
            </View>

            <View style={styles.content}>
                <BranchDropdown />

                {selectedBranch && (
                    <>
                        <YearSelector />

                        <ScrollView style={styles.list}>
                            {loading && <ActivityIndicator color={colors.primary} style={{ marginTop: 20 }} />}

                            {!loading && subjects.length === 0 && (
                                <Text style={styles.emptyText}>No subjects found for {selectedYear}</Text>
                            )}

                            {subjects.map(subject => (
                                <View key={subject.id} style={styles.card}>
                                    <View style={styles.cardIcon}>
                                        <Text style={styles.cardIconText}>{subject.name[0]}</Text>
                                    </View>
                                    <View style={styles.cardContent}>
                                        <Text style={styles.cardTitle}>{subject.name}</Text>
                                        <Text style={styles.cardSubtitle}>{subject.code}</Text>
                                    </View>
                                    <TouchableOpacity onPress={() => handleDeleteSubject(subject)} style={{ padding: 10 }}>
                                        <Text style={{ color: colors.error, fontSize: 20 }}>🗑️</Text>
                                    </TouchableOpacity>
                                </View>
                            ))}
                            <View style={{ height: 100 }} />
                        </ScrollView>
                    </>
                )}
            </View>

            {/* Branch Modal */}
            <Modal
                visible={showBranchModal}
                animationType="slide"
                transparent={true}
                onRequestClose={() => setShowBranchModal(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>Select Department</Text>
                        <ScrollView>
                            {branches.map(b => (
                                <TouchableOpacity
                                    key={b.id}
                                    style={styles.modalItem}
                                    onPress={() => {
                                        setSelectedBranch(b);
                                        setShowBranchModal(false);
                                    }}
                                >
                                    <Text style={styles.modalItemText}>{b.name} ({b.code})</Text>
                                </TouchableOpacity>
                            ))}
                        </ScrollView>
                        <TouchableOpacity style={styles.closeButton} onPress={() => setShowBranchModal(false)}>
                            <Text style={styles.closeButtonText}>Close</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>

            {/* Import Modal */}
            <Modal
                visible={showImportModal}
                animationType="slide"
                transparent={true}
                onRequestClose={() => setShowImportModal(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>Import Subjects</Text>
                        <Text style={styles.modalSubtitle}>Copy from another branch ({selectedYear})</Text>
                        <ScrollView>
                            {branches.filter(b => b.id !== selectedBranch?.id).map(b => (
                                <TouchableOpacity
                                    key={b.id}
                                    style={[styles.modalItem, importSourceBranch?.id === b.id && { backgroundColor: colors.primary + '20' }]}
                                    onPress={() => setImportSourceBranch(b)}
                                >
                                    <Text style={styles.modalItemText}>{b.name} ({b.code})</Text>
                                    {importSourceBranch?.id === b.id && <Text style={{ color: colors.primary }}>✓</Text>}
                                </TouchableOpacity>
                            ))}
                        </ScrollView>

                        <TouchableOpacity
                            style={[styles.primaryButton, { marginTop: 10, opacity: importSourceBranch ? 1 : 0.5 }]}
                            disabled={!importSourceBranch}
                            onPress={handleImportSubjects}
                        >
                            {loading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.primaryButtonText}>Import Subjects</Text>}
                        </TouchableOpacity>

                        <TouchableOpacity style={styles.closeButton} onPress={() => setShowImportModal(false)}>
                            <Text style={styles.closeButtonText}>Cancel</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>

            {/* Add Subject Modal */}
            <Modal
                visible={showAddModal}
                animationType="slide"
                transparent={true}
                onRequestClose={() => setShowAddModal(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>Add Subject</Text>
                        <Text style={styles.modalSubtitle}>{selectedBranch?.code} - {selectedYear}</Text>

                        <TextInput
                            style={styles.input}
                            placeholder="Subject Name (e.g. Mathematics)"
                            placeholderTextColor={colors.textMuted}
                            value={newSubjectName}
                            onChangeText={setNewSubjectName}
                        />
                        <TextInput
                            style={styles.input}
                            placeholder="Subject Code (e.g. MATH101)"
                            placeholderTextColor={colors.textMuted}
                            value={newSubjectCode}
                            onChangeText={setNewSubjectCode}
                        />

                        <View style={{ marginBottom: 15 }}>
                            <Text style={{ marginBottom: 8, color: colors.textSecondary, fontSize: 14 }}>Assign Faculty (Optional)</Text>

                            {/* Faculty Filters */}
                            <View style={{ marginBottom: 10 }}>
                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                                    {/* Branch Filter */}
                                    <TouchableOpacity
                                        style={{
                                            flex: 1,
                                            marginRight: 5,
                                            padding: 8,
                                            borderWidth: 1,
                                            borderColor: colors.border,
                                            borderRadius: borderRadius.sm,
                                            flexDirection: 'row',
                                            justifyContent: 'space-between',
                                            alignItems: 'center'
                                        }}
                                        onPress={() => setTeacherFilterDropdownOpen(!teacherFilterDropdownOpen)}
                                    >
                                        <Text style={{ fontSize: 12, color: teacherFilterBranch ? colors.text : colors.textMuted }}>
                                            {teacherFilterBranch ? teacherFilterBranch.code : 'All Branches'}
                                        </Text>
                                        <Text style={{ fontSize: 10 }}>▼</Text>
                                    </TouchableOpacity>

                                    {/* Year Filter */}
                                    <View style={{ flex: 1.5, marginLeft: 5 }}>
                                        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                                            <TouchableOpacity
                                                style={{
                                                    paddingHorizontal: 8,
                                                    paddingVertical: 6,
                                                    backgroundColor: !teacherFilterYear ? colors.primary : colors.surface,
                                                    borderRadius: 12,
                                                    marginRight: 4,
                                                    borderWidth: 1,
                                                    borderColor: !teacherFilterYear ? colors.primary : colors.border
                                                }}
                                                onPress={() => setTeacherFilterYear(null)}
                                            >
                                                <Text style={{ fontSize: 10, color: !teacherFilterYear ? '#FFF' : colors.textSecondary }}>All</Text>
                                            </TouchableOpacity>
                                            {YEARS.map(y => (
                                                <TouchableOpacity
                                                    key={y}
                                                    style={{
                                                        paddingHorizontal: 8,
                                                        paddingVertical: 6,
                                                        backgroundColor: teacherFilterYear === y ? colors.primary : colors.surface,
                                                        borderRadius: 12,
                                                        marginRight: 4,
                                                        borderWidth: 1,
                                                        borderColor: teacherFilterYear === y ? colors.primary : colors.border
                                                    }}
                                                    onPress={() => setTeacherFilterYear(y)}
                                                >
                                                    <Text style={{ fontSize: 10, color: teacherFilterYear === y ? '#FFF' : colors.textSecondary }}>{y.replace(' Year', '')}</Text>
                                                </TouchableOpacity>
                                            ))}
                                        </ScrollView>
                                    </View>
                                </View>

                                {/* Simple Branch Dropdown in Modal */}
                                {teacherFilterDropdownOpen && (
                                    <View style={{
                                        position: 'absolute',
                                        top: 35,
                                        left: 0,
                                        right: 0,
                                        zIndex: 100,
                                        backgroundColor: colors.surface,
                                        borderWidth: 1,
                                        borderColor: colors.border,
                                        borderRadius: borderRadius.md,
                                        maxHeight: 150
                                    }}>
                                        <ScrollView nestedScrollEnabled={true}>
                                            <TouchableOpacity
                                                style={{ padding: 10, borderBottomWidth: 1, borderBottomColor: colors.border }}
                                                onPress={() => {
                                                    setTeacherFilterBranch(null);
                                                    setTeacherFilterDropdownOpen(false);
                                                }}
                                            >
                                                <Text style={{ fontSize: 12 }}>All Branches</Text>
                                            </TouchableOpacity>
                                            {branches.map(b => (
                                                <TouchableOpacity
                                                    key={b.id}
                                                    style={{ padding: 10, borderBottomWidth: 1, borderBottomColor: colors.border }}
                                                    onPress={() => {
                                                        setTeacherFilterBranch(b);
                                                        setTeacherFilterDropdownOpen(false);
                                                    }}
                                                >
                                                    <Text style={{ fontSize: 12 }}>{b.name} ({b.code})</Text>
                                                </TouchableOpacity>
                                            ))}
                                        </ScrollView>
                                    </View>
                                )}
                            </View>
                            <ScrollView style={{ maxHeight: 150, borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.md }}>
                                {availableTeachers.length === 0 ? (
                                    <Text style={{ padding: 10, color: colors.textMuted }}>
                                        No faculty found for {teacherFilterYear || 'selected filters'}
                                    </Text>
                                ) : (
                                    availableTeachers.map(t => (
                                        <TouchableOpacity
                                            key={t.id}
                                            style={{
                                                padding: 10,
                                                backgroundColor: selectedTeacherId === t.id ? colors.primary + '20' : 'transparent',
                                                borderBottomWidth: 1,
                                                borderBottomColor: colors.border
                                            }}
                                            onPress={() => setSelectedTeacherId(selectedTeacherId === t.id ? null : t.id)}
                                        >
                                            <Text style={{ color: selectedTeacherId === t.id ? colors.primary : colors.text }}>
                                                {t.name}
                                            </Text>
                                        </TouchableOpacity>
                                    ))
                                )}
                            </ScrollView>
                        </View>

                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 15 }}>
                            <TouchableOpacity
                                style={[styles.primaryButton, { flex: 1, marginRight: 5, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.primary }]}
                                onPress={() => handleAddSubject(true)}
                            >
                                <Text style={[styles.primaryButtonText, { color: colors.primary }]}>Save & Add Another</Text>
                            </TouchableOpacity>

                            <TouchableOpacity style={[styles.primaryButton, { flex: 1, marginLeft: 5 }]} onPress={() => handleAddSubject(false)}>
                                {loading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.primaryButtonText}>Save</Text>}
                            </TouchableOpacity>
                        </View>

                        <TouchableOpacity style={styles.closeButton} onPress={() => setShowAddModal(false)}>
                            <Text style={styles.closeButtonText}>Cancel</Text>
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
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        justifyContent: 'space-between',
        padding: spacing.md,
        paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight + 10 : spacing.md,
        backgroundColor: colors.surface,
        ...shadows.sm,
    },
    backText: {
        color: colors.primary,
        fontSize: 16,
    },
    headerTitle: {
        ...typography.h2,
        fontSize: 18,
    },
    addButton: {
        color: colors.secondary,
        fontSize: 16,
        fontWeight: '700',
    },
    content: {
        flex: 1,
        padding: spacing.md,
    },
    dropdown: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: colors.surface,
        padding: spacing.md,
        borderRadius: borderRadius.md,
        borderWidth: 1,
        borderColor: colors.border,
        marginBottom: spacing.md,
    },
    dropdownLabel: {
        ...typography.caption,
        color: colors.textSecondary,
    },
    dropdownValue: {
        ...typography.body,
        fontWeight: '600',
    },
    dropdownIcon: {
        color: colors.textMuted,
    },
    yearContainer: {
        marginBottom: spacing.md,
    },
    yearChip: {
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        backgroundColor: colors.surface,
        borderRadius: borderRadius.full,
        borderWidth: 1,
        borderColor: colors.border,
        marginRight: spacing.sm,
    },
    yearChipSelected: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    yearText: {
        fontSize: 12,
        color: colors.textSecondary,
    },
    yearTextSelected: {
        color: '#FFF',
        fontWeight: '600',
    },
    list: {
        flex: 1,
    },
    emptyText: {
        textAlign: 'center',
        color: colors.textMuted,
        marginTop: 40,
    },
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.surface,
        padding: spacing.md,
        borderRadius: borderRadius.md,
        marginBottom: spacing.sm,
        ...shadows.sm,
    },
    cardIcon: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: colors.secondary + '20',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: spacing.md,
    },
    cardIconText: {
        color: colors.secondary,
        fontSize: 18,
        fontWeight: '700',
    },
    cardContent: {
        flex: 1,
    },
    cardTitle: {
        ...typography.body,
        fontWeight: '600',
    },
    cardSubtitle: {
        ...typography.caption,
        color: colors.textSecondary,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        padding: spacing.lg,
    },
    modalContent: {
        backgroundColor: colors.surface,
        borderRadius: borderRadius.lg,
        padding: spacing.lg,
        maxHeight: '80%',
    },
    modalTitle: {
        ...typography.h3,
        marginBottom: spacing.xs,
        textAlign: 'center',
    },
    modalSubtitle: {
        textAlign: 'center',
        color: colors.textSecondary,
        marginBottom: spacing.lg,
    },
    modalItem: {
        padding: spacing.md,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    modalItemText: {
        fontSize: 16,
    },
    input: {
        backgroundColor: colors.background,
        padding: spacing.md,
        borderRadius: borderRadius.md,
        borderWidth: 1,
        borderColor: colors.border,
        color: colors.text,
        marginBottom: spacing.md,
    },
    primaryButton: {
        backgroundColor: colors.secondary,
        padding: spacing.md,
        borderRadius: borderRadius.md,
        alignItems: 'center',
        marginBottom: spacing.md,
    },
    primaryButtonText: {
        color: '#FFF',
        fontWeight: '600',
        fontSize: 16,
    },
    closeButton: {
        padding: spacing.md,
        alignItems: 'center',
    },
    closeButtonText: {
        color: colors.textMuted,
    }
});

export default ManageSubjectsScreen;
