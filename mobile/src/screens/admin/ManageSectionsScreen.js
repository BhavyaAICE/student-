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
    ActivityIndicator,
} from 'react-native';
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import { getBranches, getStudents, getSectionStudentCounts, getTeachers, getSectionBatchAdmin, assignBatchAdmin, getSections, getSectionAnalytics } from '../../services/api';

const YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year'];

const BAR_COLORS = { mid1: '#6366F1', mid2: '#EC4899', attendance: '#22C55E' };

const ManageSectionsScreen = ({ navigation }) => {
    const [loading, setLoading] = useState(true);
    const [branches, setBranches] = useState([]);
    const [students, setStudents] = useState([]);
    const [subjects, setSubjects] = useState([]);

    // Selected filters
    const [selectedBranch, setSelectedBranch] = useState(null);
    const [selectedYear, setSelectedYear] = useState(null);
    const [selectedSection, setSelectedSection] = useState(null);

    // Modals
    const [branchModalVisible, setBranchModalVisible] = useState(false);
    const [yearModalVisible, setYearModalVisible] = useState(false);
    const [sectionModalVisible, setSectionModalVisible] = useState(false);

    // Data for selected section
    const [sectionStudents, setSectionStudents] = useState([]);
    const [sectionSubjects, setSectionSubjects] = useState([]);
    const [loadingSection, setLoadingSection] = useState(false);
    const [analytics, setAnalytics] = useState(null);

    const [availableSections, setAvailableSections] = useState([]);

    useEffect(() => {
        if (selectedBranch && selectedYear) {
            loadSections();
        }
    }, [selectedBranch, selectedYear]);

    const loadSections = async () => {
        try {
            const data = await getSections(selectedBranch.id, selectedYear);
            setAvailableSections(data.sections || []);
            // Reset section if not in new list
            if (selectedSection && data.sections && !data.sections.includes(selectedSection)) {
                setSelectedSection(null);
            }
        } catch (error) {
            console.error('Error loading sections:', error);
            setAvailableSections([]);
        }
    };

    // Batch Admin Logic
    const [sectionAdmin, setSectionAdmin] = useState(null);
    const [allTeachers, setAllTeachers] = useState([]);
    const [assignAdminModalVisible, setAssignAdminModalVisible] = useState(false);
    const [selectedAdminId, setSelectedAdminId] = useState(null);

    useEffect(() => {
        loadBranches();
        loadTeachers();
    }, []);

    const loadTeachers = async () => {
        try {
            const data = await getTeachers();
            setAllTeachers(data.teachers || []);
        } catch (error) {
            console.error('Error loading teachers:', error);
        }
    };

    const availableTeachers = allTeachers.filter(t => t.years && t.years.includes(selectedYear));


    useEffect(() => {
        if (selectedBranch && selectedYear && selectedSection) {
            loadSectionData();
        }
    }, [selectedBranch, selectedYear, selectedSection]);

    const loadBranches = async () => {
        try {
            const response = await getBranches();
            setBranches(response.branches || []);
        } catch (error) {
            console.error('Error loading branches:', error);
        } finally {
            setLoading(false);
        }
    };

    const loadSectionData = async () => {
        setLoadingSection(true);
        try {
            const [studentsRes, analyticsRes, batchAdminRes] = await Promise.all([
                getStudents({
                    branchId: selectedBranch.id,
                    year: selectedYear,
                    section: selectedSection
                }),
                getSectionAnalytics(selectedBranch.id, selectedYear, selectedSection),
                getSectionBatchAdmin(selectedBranch.id, selectedYear, selectedSection)
            ]);
            setSectionStudents(studentsRes.students || []);
            setAnalytics(analyticsRes.analytics || null);
            setSectionAdmin(batchAdminRes.admin || null);
        } catch (error) {
            console.error('Error loading section data:', error);
            setSectionStudents([]);
            setAnalytics(null);
            setSectionAdmin(null);
        } finally {
            setLoadingSection(false);
        }
    };

    const resetSelection = () => {
        setSelectedBranch(null);
        setSelectedYear(null);
        setSelectedSection(null);
        setSectionStudents([]);
        setSectionSubjects([]);
        setSectionAdmin(null);
        setAnalytics(null);
    };

    const handleAssignAdmin = async () => {
        if (!selectedAdminId) return;
        setLoading(true);
        try {
            await assignBatchAdmin(selectedBranch.id, selectedYear, selectedSection, selectedAdminId);
            // Alert.alert("Success", "Batch Admin Assigned!");
            setAssignAdminModalVisible(false);
            loadSectionData(); // Reload to show new admin
        } catch (error) {
            console.error(error);
            // Alert.alert("Error", "Failed to assign admin");
        } finally {
            setLoading(false);
        }
    };

    if (loading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={colors.admin} />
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
                    <Text style={styles.title}>📚 Manage Sections</Text>
                    <Text style={styles.subtitle}>View students & subjects by section</Text>
                </View>

                {/* Filters */}
                <View style={styles.filtersCard}>
                    <Text style={styles.filterTitle}>🔍 Select Section</Text>

                    {/* Branch Selector */}
                    <TouchableOpacity
                        style={styles.selector}
                        onPress={() => setBranchModalVisible(true)}
                    >
                        <Text style={styles.selectorLabel}>Branch</Text>
                        <View style={styles.selectorValue}>
                            <Text style={selectedBranch ? styles.selectorText : styles.selectorPlaceholder}>
                                {selectedBranch ? `${selectedBranch.code} - ${selectedBranch.name}` : 'Select Branch'}
                            </Text>
                            <Text style={styles.selectorArrow}>▼</Text>
                        </View>
                    </TouchableOpacity>

                    {/* Year Selector */}
                    <TouchableOpacity
                        style={[styles.selector, !selectedBranch && styles.selectorDisabled]}
                        onPress={() => selectedBranch && setYearModalVisible(true)}
                        disabled={!selectedBranch}
                    >
                        <Text style={styles.selectorLabel}>Year</Text>
                        <View style={styles.selectorValue}>
                            <Text style={selectedYear ? styles.selectorText : styles.selectorPlaceholder}>
                                {selectedYear || 'Select Year'}
                            </Text>
                            <Text style={styles.selectorArrow}>▼</Text>
                        </View>
                    </TouchableOpacity>

                    {/* Section Selector */}
                    <TouchableOpacity
                        style={[styles.selector, !selectedYear && styles.selectorDisabled]}
                        onPress={() => selectedYear && setSectionModalVisible(true)}
                        disabled={!selectedYear}
                    >
                        <Text style={styles.selectorLabel}>Section</Text>
                        <View style={styles.selectorValue}>
                            <Text style={selectedSection ? styles.selectorText : styles.selectorPlaceholder}>
                                {selectedSection ? `Section ${selectedSection}` : 'Select Section'}
                            </Text>
                            <Text style={styles.selectorArrow}>▼</Text>
                        </View>
                    </TouchableOpacity>

                    {selectedBranch && (
                        <TouchableOpacity style={styles.resetButton} onPress={resetSelection}>
                            <Text style={styles.resetText}>🔄 Reset</Text>
                        </TouchableOpacity>
                    )}
                </View>

                {/* Section Info */}
                {selectedBranch && selectedYear && selectedSection && (
                    <>
                        {/* Batch Admin Section */}
                        <View style={{ marginHorizontal: spacing.lg, marginBottom: spacing.md }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.surface, padding: 12, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.border }}>
                                <View>
                                    <Text style={{ fontSize: 12, color: colors.textSecondary }}>Batch Admin</Text>
                                    <Text style={{ fontSize: 16, fontWeight: '600', color: sectionAdmin ? colors.primary : colors.textMuted }}>
                                        {sectionAdmin ? sectionAdmin.name : 'Not Assigned'}
                                    </Text>
                                </View>
                                <TouchableOpacity
                                    style={{ backgroundColor: colors.primary + '20', paddingHorizontal: 12, paddingVertical: 6, borderRadius: borderRadius.sm }}
                                    onPress={() => setAssignAdminModalVisible(true)}
                                >
                                    <Text style={{ color: colors.primary, fontWeight: '600', fontSize: 12 }}>
                                        {sectionAdmin ? 'Change' : 'Assign'}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        </View>

                        {/* Current Selection Badge */}
                        <View style={styles.selectionBadge}>
                            <Text style={styles.selectionText}>
                                {selectedBranch.code} → {selectedYear} → Section {selectedSection}
                            </Text>
                        </View>

                        {loadingSection ? (
                            <ActivityIndicator size="large" color={colors.admin} style={{ marginTop: 40 }} />
                        ) : (
                            <>
                                {/* Section Analytics */}
                                {analytics && (
                                    <View style={styles.section}>
                                        <Text style={styles.sectionTitle}>📊 Section Performance</Text>

                                        {/* Avg Attendance & Student Count */}
                                        <View style={{ flexDirection: 'row', justifyContent: 'space-around', marginBottom: spacing.lg }}>
                                            <View style={{ alignItems: 'center' }}>
                                                <View style={[styles.attCircle, { borderColor: analytics.avg_attendance >= 75 ? '#22C55E' : analytics.avg_attendance >= 60 ? '#F59E0B' : '#EF4444' }]}>
                                                    <Text style={[styles.attCircleText, { color: analytics.avg_attendance >= 75 ? '#22C55E' : analytics.avg_attendance >= 60 ? '#F59E0B' : '#EF4444' }]}>{analytics.avg_attendance}%</Text>
                                                </View>
                                                <Text style={styles.attLabel}>Avg Attendance</Text>
                                            </View>
                                            <View style={{ alignItems: 'center' }}>
                                                <View style={[styles.attCircle, { borderColor: colors.admin }]}>
                                                    <Text style={[styles.attCircleText, { color: colors.admin }]}>{analytics.student_count}</Text>
                                                </View>
                                                <Text style={styles.attLabel}>Students</Text>
                                            </View>
                                            <View style={{ alignItems: 'center' }}>
                                                <View style={[styles.attCircle, { borderColor: '#6366F1' }]}>
                                                    <Text style={[styles.attCircleText, { color: '#6366F1' }]}>{analytics.total_classes}</Text>
                                                </View>
                                                <Text style={styles.attLabel}>Classes</Text>
                                            </View>
                                        </View>

                                        {/* Bar Graph: Mid 1 & Mid 2 per subject */}
                                        {analytics.subjects && analytics.subjects.length > 0 && (
                                            <>
                                                <Text style={{ color: colors.textSecondary, fontSize: 13, fontWeight: '600', marginBottom: spacing.sm }}>Avg Marks by Subject</Text>
                                                <View style={{ flexDirection: 'row', marginBottom: spacing.sm, gap: spacing.md }}>
                                                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                                        <View style={{ width: 12, height: 12, backgroundColor: BAR_COLORS.mid1, borderRadius: 2, marginRight: 4 }} />
                                                        <Text style={{ color: colors.textMuted, fontSize: 11 }}>Mid Term 1</Text>
                                                    </View>
                                                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                                        <View style={{ width: 12, height: 12, backgroundColor: BAR_COLORS.mid2, borderRadius: 2, marginRight: 4 }} />
                                                        <Text style={{ color: colors.textMuted, fontSize: 11 }}>Mid Term 2</Text>
                                                    </View>
                                                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                                        <View style={{ width: 12, height: 12, backgroundColor: BAR_COLORS.attendance, borderRadius: 2, marginRight: 4 }} />
                                                        <Text style={{ color: colors.textMuted, fontSize: 11 }}>Attendance</Text>
                                                    </View>
                                                </View>
                                                {analytics.subjects.map(sub => (
                                                    <View key={sub.subject_id} style={{ marginBottom: spacing.md }}>
                                                        <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600', marginBottom: 4 }} numberOfLines={1}>{sub.subject_name}</Text>
                                                        {/* Mid 1 bar */}
                                                        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 3 }}>
                                                            <View style={styles.barBg}>
                                                                <View style={[styles.barFill, { width: `${Math.min((sub.mid1_avg / sub.mid1_max) * 100, 100)}%`, backgroundColor: BAR_COLORS.mid1 }]} />
                                                            </View>
                                                            <Text style={{ color: colors.textMuted, fontSize: 11, marginLeft: 6, width: 45 }}>{sub.mid1_avg}/{sub.mid1_max}</Text>
                                                        </View>
                                                        {/* Mid 2 bar */}
                                                        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 3 }}>
                                                            <View style={styles.barBg}>
                                                                <View style={[styles.barFill, { width: `${Math.min((sub.mid2_avg / sub.mid2_max) * 100, 100)}%`, backgroundColor: BAR_COLORS.mid2 }]} />
                                                            </View>
                                                            <Text style={{ color: colors.textMuted, fontSize: 11, marginLeft: 6, width: 45 }}>{sub.mid2_avg}/{sub.mid2_max}</Text>
                                                        </View>
                                                        {/* Attendance bar */}
                                                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                                            <View style={styles.barBg}>
                                                                <View style={[styles.barFill, { width: `${Math.min(sub.attendance_pct || 0, 100)}%`, backgroundColor: BAR_COLORS.attendance }]} />
                                                            </View>
                                                            <Text style={{ color: colors.textMuted, fontSize: 11, marginLeft: 6, width: 45 }}>{sub.attendance_pct || 0}%</Text>
                                                        </View>
                                                    </View>
                                                ))}
                                            </>
                                        )}
                                    </View>
                                )}

                                {/* Students Section */}
                                <View style={styles.section}>
                                    <View style={styles.sectionHeader}>
                                        <Text style={styles.sectionTitle}>👥 Students</Text>
                                        <View style={styles.countBadge}>
                                            <Text style={styles.countText}>{sectionStudents.length}</Text>
                                        </View>
                                    </View>

                                    {sectionStudents.length === 0 ? (
                                        <View style={styles.emptyBox}>
                                            <Text style={styles.emptyIcon}>📭</Text>
                                            <Text style={styles.emptyText}>No students in this section yet</Text>
                                            <Text style={styles.emptyHint}>Batch Admin can register students</Text>
                                        </View>
                                    ) : (
                                        <View style={styles.studentsList}>
                                            {sectionStudents.map((student, index) => (
                                                <TouchableOpacity
                                                    key={student.id}
                                                    style={styles.studentCard}
                                                    onPress={() => navigation.navigate('StudentAnalytics', {
                                                        studentId: student.id,
                                                        studentName: student.name,
                                                        studentCollegeId: student.college_id,
                                                    })}
                                                    activeOpacity={0.7}
                                                >
                                                    <View style={styles.studentNumber}>
                                                        <Text style={styles.numberText}>{index + 1}</Text>
                                                    </View>
                                                    <View style={styles.studentInfo}>
                                                        <Text style={styles.studentName}>{student.name}</Text>
                                                        <Text style={styles.studentId}>{student.college_id}</Text>
                                                    </View>
                                                    <Text style={{ color: colors.textMuted, fontSize: 16 }}>›</Text>
                                                </TouchableOpacity>
                                            ))}
                                        </View>
                                    )}
                                </View>

                                {/* Subjects Section */}
                                <View style={styles.section}>
                                    <View style={styles.sectionHeader}>
                                        <Text style={styles.sectionTitle}>📖 Subjects & Faculty</Text>
                                        <TouchableOpacity style={styles.addButton}>
                                            <Text style={styles.addButtonText}>+ Assign</Text>
                                        </TouchableOpacity>
                                    </View>

                                    {sectionSubjects.length === 0 ? (
                                        <View style={styles.emptyBox}>
                                            <Text style={styles.emptyIcon}>📚</Text>
                                            <Text style={styles.emptyText}>No subjects assigned yet</Text>
                                            <Text style={styles.emptyHint}>Tap "+ Assign" to add subjects</Text>
                                        </View>
                                    ) : (
                                        <View style={styles.subjectsList}>
                                            {sectionSubjects.map((subject) => (
                                                <View key={subject.id} style={styles.subjectCard}>
                                                    <View style={styles.subjectIcon}>
                                                        <Text style={styles.iconText}>📖</Text>
                                                    </View>
                                                    <View style={styles.subjectInfo}>
                                                        <Text style={styles.subjectName}>{subject.name}</Text>
                                                        <Text style={styles.facultyName}>
                                                            👨‍🏫 {subject.faculty}
                                                        </Text>
                                                    </View>
                                                    <TouchableOpacity style={styles.editBtn}>
                                                        <Text style={styles.editBtnText}>Edit</Text>
                                                    </TouchableOpacity>
                                                </View>
                                            ))}
                                        </View>
                                    )}
                                </View>
                            </>
                        )}
                    </>
                )}

                {/* Initial State Message */}
                {!selectedBranch && (
                    <View style={styles.initialState}>
                        <Text style={styles.initialIcon}>👆</Text>
                        <Text style={styles.initialTitle}>Select a Section</Text>
                        <Text style={styles.initialText}>
                            Choose Branch → Year → Section to view students and assigned subjects
                        </Text>
                    </View>
                )}

                <View style={styles.footer} />
            </ScrollView>

            {/* Branch Modal */}
            <Modal visible={branchModalVisible} transparent animationType="slide">
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>Select Branch</Text>
                        <ScrollView style={styles.modalList}>
                            {branches.length === 0 ? (
                                <Text style={styles.modalEmpty}>No branches found. Create branches first.</Text>
                            ) : (
                                branches.map((branch) => (
                                    <TouchableOpacity
                                        key={branch.id}
                                        style={[styles.modalItem, selectedBranch?.id === branch.id && styles.modalItemSelected]}
                                        onPress={() => {
                                            setSelectedBranch(branch);
                                            setSelectedYear(null);
                                            setSelectedSection(null);
                                            setBranchModalVisible(false);
                                        }}
                                    >
                                        <View style={styles.branchBadge}>
                                            <Text style={styles.branchCode}>{branch.code}</Text>
                                        </View>
                                        <Text style={styles.modalItemText}>{branch.name}</Text>
                                    </TouchableOpacity>
                                ))
                            )}
                        </ScrollView>
                        <TouchableOpacity style={styles.modalClose} onPress={() => setBranchModalVisible(false)}>
                            <Text style={styles.modalCloseText}>Cancel</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>

            {/* Year Modal */}
            <Modal visible={yearModalVisible} transparent animationType="slide">
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>Select Year</Text>
                        <View style={styles.yearGrid}>
                            {YEARS.map((year) => (
                                <TouchableOpacity
                                    key={year}
                                    style={[styles.yearOption, selectedYear === year && styles.yearOptionSelected]}
                                    onPress={() => {
                                        setSelectedYear(year);
                                        setSelectedSection(null);
                                        setYearModalVisible(false);
                                    }}
                                >
                                    <Text style={[styles.yearOptionText, selectedYear === year && styles.yearOptionTextSelected]}>
                                        {year}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                        <TouchableOpacity style={styles.modalClose} onPress={() => setYearModalVisible(false)}>
                            <Text style={styles.modalCloseText}>Cancel</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>

            {/* Section Modal */}
            <Modal visible={sectionModalVisible} transparent animationType="slide">
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>Select Section</Text>
                        <Text style={styles.modalTitle}>Select Section</Text>
                        <View style={styles.sectionGrid}>
                            {availableSections.length === 0 ? (
                                <Text style={styles.modalEmpty}>No sections found. Create sections in Branch settings first.</Text>
                            ) : (
                                availableSections.map((section) => (
                                    <TouchableOpacity
                                        key={section}
                                        style={[styles.sectionOption, selectedSection === section && styles.sectionOptionSelected]}
                                        onPress={() => {
                                            setSelectedSection(section);
                                            setSectionModalVisible(false);
                                        }}
                                    >
                                        <Text style={[styles.sectionOptionText, selectedSection === section && styles.sectionOptionTextSelected]}>
                                            {section}
                                        </Text>
                                    </TouchableOpacity>
                                ))
                            )}
                        </View>
                        <TouchableOpacity style={styles.modalClose} onPress={() => setSectionModalVisible(false)}>
                            <Text style={styles.modalCloseText}>Cancel</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>

            {/* Assign Admin Modal */}
            <Modal visible={assignAdminModalVisible} transparent animationType="slide" onRequestClose={() => setAssignAdminModalVisible(false)}>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>Assign Batch Admin</Text>
                        <Text style={{ textAlign: 'center', marginBottom: 15, color: colors.textSecondary }}>
                            Only faculty teaching {selectedYear} are shown.
                        </Text>

                        <ScrollView style={styles.modalList}>
                            {availableTeachers.length === 0 ? (
                                <Text style={styles.modalEmpty}>No faculty found for {selectedYear}</Text>
                            ) : (
                                availableTeachers.map((teacher) => (
                                    <TouchableOpacity
                                        key={teacher.id}
                                        style={[
                                            styles.modalItem,
                                            selectedAdminId === teacher.id && styles.modalItemSelected
                                        ]}
                                        onPress={() => setSelectedAdminId(teacher.id)}
                                    >
                                        <View style={[styles.branchBadge, { backgroundColor: colors.secondary }]}>
                                            <Text style={styles.branchCode}>PROF</Text>
                                        </View>
                                        <View style={{ flex: 1 }}>
                                            <Text style={[styles.modalItemText, selectedAdminId === teacher.id && { color: '#FFF' }]}>
                                                {teacher.name}
                                            </Text>
                                            <Text style={{ fontSize: 12, color: selectedAdminId === teacher.id ? '#EEE' : colors.textMuted }}>
                                                {teacher.email}
                                            </Text>
                                        </View>
                                        {teacher.is_batch_admin && (
                                            <Text style={{ fontSize: 10, color: colors.error }}>Already Admin</Text>
                                        )}
                                    </TouchableOpacity>
                                ))
                            )}
                        </ScrollView>

                        <View style={{ flexDirection: 'row', gap: 10, marginTop: 15 }}>
                            <TouchableOpacity
                                style={[styles.modalClose, { flex: 1, marginTop: 0, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }]}
                                onPress={() => setAssignAdminModalVisible(false)}
                            >
                                <Text style={styles.modalCloseText}>Cancel</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[styles.modalClose, { flex: 1, marginTop: 0, backgroundColor: colors.primary }]}
                                onPress={handleAssignAdmin}
                            >
                                {loading ? <ActivityIndicator color="#FFF" /> : <Text style={[styles.modalCloseText, { color: '#FFF' }]}>Assign</Text>}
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
    subtitle: {
        ...typography.body,
        color: colors.textSecondary,
        marginTop: 4,
    },
    filtersCard: {
        margin: spacing.lg,
        marginTop: 0,
        backgroundColor: colors.card,
        borderRadius: borderRadius.lg,
        padding: spacing.lg,
        ...shadows.md,
    },
    filterTitle: {
        ...typography.h3,
        marginBottom: spacing.md,
    },
    selector: {
        marginBottom: spacing.md,
    },
    selectorDisabled: {
        opacity: 0.5,
    },
    selectorLabel: {
        ...typography.caption,
        color: colors.textMuted,
        marginBottom: 4,
    },
    selectorValue: {
        backgroundColor: colors.surface,
        borderRadius: borderRadius.md,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.md,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    selectorText: {
        color: colors.text,
        fontSize: 16,
    },
    selectorPlaceholder: {
        color: colors.textMuted,
        fontSize: 16,
    },
    selectorArrow: {
        color: colors.textMuted,
        fontSize: 12,
    },
    resetButton: {
        alignSelf: 'flex-end',
        marginTop: spacing.sm,
    },
    resetText: {
        color: colors.textSecondary,
        fontSize: 14,
    },
    selectionBadge: {
        marginHorizontal: spacing.lg,
        backgroundColor: colors.primary,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        alignItems: 'center',
    },
    selectionText: {
        color: '#FFFFFF',
        fontWeight: '600',
        fontSize: 16,
    },
    section: {
        margin: spacing.lg,
        marginTop: spacing.md,
    },
    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: spacing.md,
    },
    sectionTitle: {
        ...typography.h3,
    },
    countBadge: {
        backgroundColor: colors.admin,
        paddingHorizontal: spacing.md,
        paddingVertical: 4,
        borderRadius: borderRadius.full,
    },
    countText: {
        color: '#000',
        fontWeight: '700',
        fontSize: 14,
    },
    addButton: {
        backgroundColor: colors.primary,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderRadius: borderRadius.md,
    },
    addButtonText: {
        color: '#FFFFFF',
        fontWeight: '600',
        fontSize: 14,
    },
    emptyBox: {
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        padding: spacing.xl,
        alignItems: 'center',
        borderWidth: 2,
        borderColor: colors.surface,
        borderStyle: 'dashed',
    },
    emptyIcon: {
        fontSize: 40,
        marginBottom: spacing.sm,
    },
    emptyText: {
        ...typography.body,
        color: colors.textSecondary,
    },
    emptyHint: {
        ...typography.caption,
        color: colors.textMuted,
        marginTop: 4,
    },
    studentsList: {
        gap: spacing.sm,
    },
    studentCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        ...shadows.sm,
    },
    studentNumber: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: colors.surface,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: spacing.md,
    },
    numberText: {
        color: colors.textSecondary,
        fontWeight: '600',
    },
    studentInfo: {
        flex: 1,
    },
    studentName: {
        ...typography.body,
        fontWeight: '600',
        color: colors.text,
    },
    studentId: {
        ...typography.caption,
        color: colors.textMuted,
        marginTop: 2,
    },
    subjectsList: {
        gap: spacing.sm,
    },
    subjectCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        ...shadows.sm,
    },
    subjectIcon: {
        width: 44,
        height: 44,
        borderRadius: borderRadius.md,
        backgroundColor: colors.primary,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: spacing.md,
    },
    iconText: {
        fontSize: 20,
    },
    subjectInfo: {
        flex: 1,
    },
    subjectName: {
        ...typography.body,
        fontWeight: '600',
        color: colors.text,
    },
    facultyName: {
        ...typography.caption,
        color: colors.textSecondary,
        marginTop: 2,
    },
    editBtn: {
        backgroundColor: colors.surface,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderRadius: borderRadius.sm,
    },
    editBtnText: {
        color: colors.primary,
        fontWeight: '600',
        fontSize: 12,
    },
    initialState: {
        alignItems: 'center',
        paddingVertical: spacing.xxl,
        paddingHorizontal: spacing.lg,
    },
    initialIcon: {
        fontSize: 64,
        marginBottom: spacing.md,
    },
    initialTitle: {
        ...typography.h2,
        marginBottom: spacing.sm,
    },
    initialText: {
        ...typography.body,
        color: colors.textSecondary,
        textAlign: 'center',
    },
    footer: {
        height: 100,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.8)',
        justifyContent: 'flex-end',
    },
    modalContent: {
        backgroundColor: colors.card,
        borderTopLeftRadius: borderRadius.xl,
        borderTopRightRadius: borderRadius.xl,
        padding: spacing.lg,
        maxHeight: '70%',
    },
    modalTitle: {
        ...typography.h2,
        textAlign: 'center',
        marginBottom: spacing.lg,
    },
    modalList: {
        maxHeight: 300,
    },
    modalEmpty: {
        ...typography.body,
        color: colors.textMuted,
        textAlign: 'center',
        padding: spacing.lg,
    },
    modalItem: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: spacing.md,
        backgroundColor: colors.surface,
        borderRadius: borderRadius.md,
        marginBottom: spacing.sm,
    },
    modalItemSelected: {
        backgroundColor: colors.primary,
    },
    branchBadge: {
        backgroundColor: colors.primary,
        paddingHorizontal: spacing.sm,
        paddingVertical: 4,
        borderRadius: borderRadius.sm,
        marginRight: spacing.md,
    },
    branchCode: {
        color: '#FFFFFF',
        fontWeight: '700',
        fontSize: 12,
    },
    modalItemText: {
        ...typography.body,
        color: colors.text,
    },
    yearGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: spacing.sm,
        justifyContent: 'center',
    },
    yearOption: {
        width: '45%',
        backgroundColor: colors.surface,
        borderRadius: borderRadius.md,
        paddingVertical: spacing.lg,
        alignItems: 'center',
    },
    yearOptionSelected: {
        backgroundColor: colors.primary,
    },
    yearOptionText: {
        ...typography.body,
        color: colors.text,
        fontWeight: '600',
    },
    yearOptionTextSelected: {
        color: '#FFFFFF',
    },
    sectionGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: spacing.sm,
        justifyContent: 'center',
    },
    sectionOption: {
        width: 60,
        height: 60,
        backgroundColor: colors.surface,
        borderRadius: borderRadius.md,
        justifyContent: 'center',
        alignItems: 'center',
    },
    sectionOptionSelected: {
        backgroundColor: colors.primary,
    },
    sectionOptionText: {
        fontSize: 20,
        fontWeight: '700',
        color: colors.text,
    },
    sectionOptionTextSelected: {
        color: '#FFFFFF',
    },
    modalClose: {
        marginTop: spacing.lg,
        padding: spacing.md,
        alignItems: 'center',
    },
    modalCloseText: {
        color: colors.textSecondary,
        fontSize: 16,
        fontWeight: '600',
    },
    // Analytics styles
    attCircle: {
        width: 64, height: 64, borderRadius: 32, borderWidth: 4,
        justifyContent: 'center', alignItems: 'center',
        backgroundColor: colors.backgroundLight, marginBottom: 4,
    },
    attCircleText: { fontSize: 16, fontWeight: '800' },
    attLabel: { color: colors.textMuted, fontSize: 11 },
    barBg: {
        flex: 1, height: 10, backgroundColor: colors.surface,
        borderRadius: 5, overflow: 'hidden',
    },
    barFill: { height: '100%', borderRadius: 5 },
});

export default ManageSectionsScreen;
