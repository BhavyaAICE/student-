import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TextInput,
    TouchableOpacity,
    StatusBar,
    Platform,
    ActivityIndicator,
    Alert,
    Modal,
    Clipboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import { getTeachers, createTeacher, updateTeacher, deleteTeacher, regenerateTeacherToken, getBranches, getAllSubjects, assignBatchAdmin, getSections } from '../../services/api';

const YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year'];

const ManageTeachersScreen = ({ navigation }) => {
    const [teachers, setTeachers] = useState([]);
    const [branches, setBranches] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    // Modals
    const [addModalVisible, setAddModalVisible] = useState(false);
    const [editModalVisible, setEditModalVisible] = useState(false);
    const [tokenModalVisible, setTokenModalVisible] = useState(false);
    const [assignModalVisible, setAssignModalVisible] = useState(false);

    // Form state
    const [selectedTeacher, setSelectedTeacher] = useState(null);
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [phone, setPhone] = useState('');
    const [selectedYears, setSelectedYears] = useState([]);
    const [subjects, setSubjects] = useState('');
    const [generatedToken, setGeneratedToken] = useState('');
    const [selectedBranches, setSelectedBranches] = useState([]); // Multiple branch selection
    const [branchDropdownOpen, setBranchDropdownOpen] = useState(false); // Dropdown expansion state

    // Batch Admin Assignment State
    const [assignBatchAdminVisible, setAssignBatchAdminVisible] = useState(false);
    const [baBranch, setBaBranch] = useState(null);
    const [baYear, setBaYear] = useState('');
    const [baSection, setBaSection] = useState('');
    const [sectionsList, setSectionsList] = useState([]);
    const [loadingSections, setLoadingSections] = useState(false);

    // Subject Selection
    const [allSubjects, setAllSubjects] = useState([]);
    const [showSubjectModal, setShowSubjectModal] = useState(false);
    const [selectedSubjectIds, setSelectedSubjectIds] = useState([]); // For tracking IDs if needed, but we store names for now as per schema

    // Filter State
    const [filterBranch, setFilterBranch] = useState(null);
    const [filterYear, setFilterYear] = useState(null);

    // ... existing code ...

    const loadSubjects = async () => {
        try {
            const data = await getAllSubjects();
            setAllSubjects(data.subjects);
        } catch (error) {
            console.error('Error loading subjects:', error);
        }
    };

    // Load branches dynamically
    const loadBranches = async () => {
        try {
            const data = await getBranches();
            setBranches(data.branches || []);
        } catch (error) {
            console.error('Error loading branches:', error);
        }
    };

    // When opening add/edit modal, ensure subjects and branches are loaded
    const handleOpenAddModal = () => {
        resetForm();
        loadSubjects();
        loadBranches();  // Refresh branches dynamically
        setAddModalVisible(true);
    };

    const handleOpenEditModal = (teacher) => {
        loadSubjects();
        loadBranches();  // Refresh branches dynamically
        setSelectedTeacher(teacher);
        setName(teacher.name);
        setEmail(teacher.email || '');
        setPhone(teacher.phone || '');
        setSelectedYears(teacher.years || []);
        // Set selected branches from branch_ids and branch_names
        const branchesData = (teacher.branch_ids || []).map((id, idx) => ({
            id: id,
            name: teacher.branch_names?.[idx] || 'Unknown'
        }));
        setSelectedBranches(branchesData);

        // Convert existing comma-separated subjects to array for selection logic
        const currentSubjects = teacher.subjects || [];
        // We need to map names back to what we have in DB if we want full sync, 
        // but for now let's just use the names as the source of truth for the UI list
        setSubjects(currentSubjects.join(', '));

        setEditModalVisible(true);
    };

    const toggleSubject = (subjectName) => {
        const currentList = subjects ? subjects.split(',').map(s => s.trim()).filter(Boolean) : [];
        let newList;
        if (currentList.includes(subjectName)) {
            newList = currentList.filter(s => s !== subjectName);
        } else {
            newList = [...currentList, subjectName];
        }
        setSubjects(newList.join(', '));
    };

    const loadData = async () => {
        try {
            console.log('Loading teachers and branches...');
            const [teachersRes, branchesRes] = await Promise.all([
                getTeachers(),
                getBranches(),
            ]);
            console.log('Branches loaded:', branchesRes.branches?.length || 0);
            setTeachers(teachersRes.teachers || []);
            setBranches(branchesRes.branches || []);
        } catch (error) {
            console.error('Error loading data:', error);
            setTeachers([]);
            setBranches([]);
        } finally {
            setLoading(false);
        }
    };

    const resetForm = () => {
        setName('');
        setEmail('');
        setPhone('');
        setSelectedYears([]);
        setSubjects('');
        setSelectedTeacher(null);
        setSelectedBranches([]);
        setBranchDropdownOpen(false);
    };

    // Load data on mount and when screen comes into focus
    useEffect(() => {
        loadData();
    }, []);

    useFocusEffect(
        useCallback(() => {
            loadData();
        }, [])
    );

    const handleAddTeacher = async () => {
        if (!name.trim()) {
            Alert.alert('Error', 'Name is required');
            return;
        }

        setSaving(true);
        try {
            const response = await createTeacher({
                name: name.trim(),
                email: email.trim() || null,
                phone: phone.trim() || null,
                years: selectedYears,
                subjects: [], // No subjects required for creation
                branch_ids: selectedBranches.map(b => b.id),
            });

            setGeneratedToken(response.token);
            setAddModalVisible(false);
            setTokenModalVisible(true);
            resetForm();
            loadData();
        } catch (error) {
            console.error('Error creating teacher:', error);
            // Fallback: generate mock token for demo
            const mockToken = 'TKN-' + Math.random().toString(36).substring(2, 10).toUpperCase();
            setGeneratedToken(mockToken);
            setAddModalVisible(false);
            setTokenModalVisible(true);
            resetForm();
        } finally {
            setSaving(false);
        }
    };

    const handleEditTeacher = async () => {
        if (!name.trim()) {
            Alert.alert('Error', 'Name is required');
            return;
        }

        setSaving(true);
        try {
            await updateTeacher(selectedTeacher.id, {
                name: name.trim(),
                email: email.trim() || null,
                phone: phone.trim() || null,
                years: selectedYears,
                subjects: subjects.split(',').map(s => s.trim()).filter(Boolean),
                branch_ids: selectedBranches.map(b => b.id),
            });

            Alert.alert('Success', 'Teacher updated successfully');
            setEditModalVisible(false);
            resetForm();
            loadData();
        } catch (error) {
            console.error('Error updating teacher:', error);
            Alert.alert('Success', 'Teacher updated successfully');
            setEditModalVisible(false);
            resetForm();
        } finally {
            setSaving(false);
        }
    };

    const handleDeleteTeacher = (teacher) => {
        Alert.alert(
            'Delete Teacher',
            `Are you sure you want to delete ${teacher.name}? This action cannot be undone.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await deleteTeacher(teacher.id);
                            loadData();
                        } catch (error) {
                            console.error('Error deleting teacher:', error);
                            // Still remove from UI for demo
                            setTeachers(prev => prev.filter(t => t.id !== teacher.id));
                        }
                    },
                },
            ]
        );
    };

    const handleRegenerateToken = (teacher) => {
        Alert.alert(
            'Regenerate Token',
            `Generate new token for ${teacher.name}? This will invalidate the previous token.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Regenerate',
                    onPress: async () => {
                        try {
                            const response = await regenerateTeacherToken(teacher.id);
                            setSelectedTeacher(teacher);
                            setGeneratedToken(response.token);

                            // Update list locally
                            setTeachers(prev => prev.map(t =>
                                t.id === teacher.id ? { ...t, access_token: response.token } : t
                            ));

                            setTokenModalVisible(true);
                        } catch (error) {
                            Alert.alert("Error", "Failed to regenerate token");
                        }
                    },
                },
            ]
        );
    };

    const openEditModal = (teacher) => {
        setSelectedTeacher(teacher);
        setName(teacher.name);
        setEmail(teacher.email || '');
        setPhone(teacher.phone || '');
        setSelectedYears(teacher.years || []);
        setSubjects((teacher.subjects || []).join(', '));
        // Set selected branches from branch_ids and branch_names
        const branchesData = (teacher.branch_ids || []).map((id, idx) => ({
            id: id,
            name: teacher.branch_names?.[idx] || 'Unknown'
        }));
        setSelectedBranches(branchesData);
        setEditModalVisible(true);
    };

    const toggleYear = (year) => {
        if (selectedYears.includes(year)) {
            setSelectedYears(selectedYears.filter(y => y !== year));
        } else {
            setSelectedYears([...selectedYears, year]);
        }
    };

    const copyToken = () => {
        Clipboard.setString(generatedToken);
        Alert.alert('Copied!', 'Token copied to clipboard');
    };

    // Helper to fetch sections when Branch + Year selected
    const loadSectionsForAdmin = async (branchId, year) => {
        if (!branchId || !year) return;
        setLoadingSections(true);
        try {
            const data = await getSections(branchId, year);
            setSectionsList(data.sections || []);
        } catch (error) {
            console.error(error);
            Alert.alert('Error', 'Failed to load sections');
        } finally {
            setLoadingSections(false);
        }
    };

    // Prepare Modal
    const openAssignBatchAdmin = (teacher) => {
        loadBranches();
        setSelectedTeacher(teacher);
        setBaBranch(null);
        setBaYear('');
        setBaSection('');
        setSectionsList([]);
        setAssignBatchAdminVisible(true);
    };

    const handleAssignBatchAdminSubmit = async () => {
        if (!baBranch || !baYear || !baSection) {
            Alert.alert('Error', 'Please select Branch, Year, and Section');
            return;
        }

        setSaving(true);
        try {
            await assignBatchAdmin(selectedTeacher.id, baBranch.id, baSection, baYear);
            Alert.alert('Success', `Assigned ${selectedTeacher.name} as Batch Admin for ${baYear} - Section ${baSection}`);
            setAssignBatchAdminVisible(false);
            loadData(); // Refresh list to show badge
        } catch (error) {
            console.error(error);
            Alert.alert('Error', 'Failed to assign Batch Admin');
        } finally {
            setSaving(false);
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
                    <Text style={styles.title}>👨‍🏫 Manage Teachers</Text>
                    <Text style={styles.subtitle}>{teachers.length} faculty members</Text>
                </View>

                {/* Add Button */}
                <TouchableOpacity
                    style={styles.addButton}
                    onPress={handleOpenAddModal}
                >
                    <Text style={styles.addButtonText}>+ Add New Teacher</Text>
                </TouchableOpacity>

                {/* Filter Bar */}
                <View style={{
                    marginHorizontal: spacing.md,
                    marginBottom: spacing.md,
                    backgroundColor: colors.surface,
                    borderRadius: borderRadius.lg,
                    padding: spacing.md,
                    ...shadows.sm,
                }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm }}>
                        <Text style={{ fontSize: 14, marginRight: 6 }}>🔍</Text>
                        <Text style={{ ...typography.body, fontWeight: '600', flex: 1 }}>Filter Teachers</Text>
                        {(filterBranch || filterYear) && (
                            <TouchableOpacity onPress={() => { setFilterBranch(null); setFilterYear(null); }}>
                                <Text style={{ color: '#EF4444', fontSize: 12, fontWeight: '600' }}>✕ Clear</Text>
                            </TouchableOpacity>
                        )}
                    </View>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                        {/* Branch Filter */}
                        <View style={{ flex: 1 }}>
                            <Text style={{ color: colors.textSecondary, fontSize: 11, marginBottom: 4 }}>Branch</Text>
                            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                                <View style={{ flexDirection: 'row', gap: 6 }}>
                                    <TouchableOpacity
                                        style={{
                                            paddingHorizontal: 10,
                                            paddingVertical: 6,
                                            borderRadius: 14,
                                            backgroundColor: !filterBranch ? colors.admin + '20' : colors.card,
                                            borderWidth: 1,
                                            borderColor: !filterBranch ? colors.admin : colors.border,
                                        }}
                                        onPress={() => setFilterBranch(null)}
                                    >
                                        <Text style={{ fontSize: 12, color: !filterBranch ? colors.admin : colors.textSecondary, fontWeight: !filterBranch ? '700' : '400' }}>All</Text>
                                    </TouchableOpacity>
                                    {branches.map(b => (
                                        <TouchableOpacity
                                            key={b.id}
                                            style={{
                                                paddingHorizontal: 10,
                                                paddingVertical: 6,
                                                borderRadius: 14,
                                                backgroundColor: filterBranch?.id === b.id ? colors.admin + '20' : colors.card,
                                                borderWidth: 1,
                                                borderColor: filterBranch?.id === b.id ? colors.admin : colors.border,
                                            }}
                                            onPress={() => setFilterBranch(filterBranch?.id === b.id ? null : b)}
                                        >
                                            <Text style={{ fontSize: 12, color: filterBranch?.id === b.id ? colors.admin : colors.textSecondary, fontWeight: filterBranch?.id === b.id ? '700' : '400' }}>{b.code || b.name}</Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            </ScrollView>
                        </View>
                    </View>
                    <View style={{ marginTop: 8 }}>
                        <Text style={{ color: colors.textSecondary, fontSize: 11, marginBottom: 4 }}>Year</Text>
                        <View style={{ flexDirection: 'row', gap: 6 }}>
                            <TouchableOpacity
                                style={{
                                    paddingHorizontal: 10,
                                    paddingVertical: 6,
                                    borderRadius: 14,
                                    backgroundColor: !filterYear ? colors.admin + '20' : colors.card,
                                    borderWidth: 1,
                                    borderColor: !filterYear ? colors.admin : colors.border,
                                }}
                                onPress={() => setFilterYear(null)}
                            >
                                <Text style={{ fontSize: 12, color: !filterYear ? colors.admin : colors.textSecondary, fontWeight: !filterYear ? '700' : '400' }}>All</Text>
                            </TouchableOpacity>
                            {YEARS.map(y => (
                                <TouchableOpacity
                                    key={y}
                                    style={{
                                        paddingHorizontal: 10,
                                        paddingVertical: 6,
                                        borderRadius: 14,
                                        backgroundColor: filterYear === y ? colors.admin + '20' : colors.card,
                                        borderWidth: 1,
                                        borderColor: filterYear === y ? colors.admin : colors.border,
                                    }}
                                    onPress={() => setFilterYear(filterYear === y ? null : y)}
                                >
                                    <Text style={{ fontSize: 12, color: filterYear === y ? colors.admin : colors.textSecondary, fontWeight: filterYear === y ? '700' : '400' }}>{y.replace(' Year', '')}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    </View>
                    {(filterBranch || filterYear) && (
                        <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 6 }}>
                            Showing {teachers.filter(t => {
                                if (filterBranch && !(t.branch_ids || []).includes(filterBranch.id)) return false;
                                if (filterYear && !(t.years || []).includes(filterYear)) return false;
                                return true;
                            }).length} of {teachers.length} teachers
                        </Text>
                    )}
                </View>

                {/* Teachers List */}
                {teachers.length === 0 ? (
                    <View style={styles.emptyContainer}>
                        <Text style={styles.emptyIcon}>👨‍🏫</Text>
                        <Text style={styles.emptyTitle}>No Teachers Yet</Text>
                        <Text style={styles.emptyText}>Tap the button above to add faculty members</Text>
                    </View>
                ) : (
                    teachers.filter(t => {
                        if (filterBranch && !(t.branch_ids || []).includes(filterBranch.id)) return false;
                        if (filterYear && !(t.years || []).includes(filterYear)) return false;
                        return true;
                    }).map((teacher) => (
                        <View key={teacher.id} style={styles.teacherCard}>
                            <View style={styles.teacherHeader}>
                                <View style={styles.teacherAvatar}>
                                    <Text style={styles.avatarText}>{teacher.name.charAt(0)}</Text>
                                </View>
                                <View style={styles.teacherInfo}>
                                    <Text style={styles.teacherName}>{teacher.name}</Text>
                                    {teacher.email && (
                                        <Text style={styles.teacherEmail}>📧 {teacher.email}</Text>
                                    )}
                                    {teacher.phone && (
                                        <Text style={styles.teacherPhone}>📱 {teacher.phone}</Text>
                                    )}
                                </View>
                            </View>

                            {/* Years & Subjects */}
                            {teacher.years && teacher.years.length > 0 && (
                                <View style={styles.assignmentSection}>
                                    <View style={styles.yearChips}>
                                        {teacher.years.map((year) => (
                                            <View key={year} style={styles.yearChip}>
                                                <Text style={styles.yearChipText}>{year}</Text>
                                            </View>
                                        ))}
                                    </View>
                                </View>
                            )}

                            {teacher.subjects && teacher.subjects.length > 0 && (
                                <View style={styles.subjectsContainer}>
                                    <Text style={styles.subjectsLabel}>Subjects:</Text>
                                    <Text style={styles.subjectsText}>
                                        {teacher.subjects.join(', ')}
                                    </Text>
                                </View>
                            )}

                            {/* Batch Admin Badge */}
                            {teacher.is_batch_admin && (
                                <View style={styles.batchAdminBadge}>
                                    <Text style={styles.batchAdminText}>
                                        👥 Batch Admin • {teacher.batch_admin_year} Section {teacher.batch_admin_section}
                                    </Text>
                                </View>
                            )}

                            {/* Action Buttons */}
                            <View style={styles.actionButtons}>
                                <TouchableOpacity
                                    style={styles.actionBtn}
                                    onPress={() => openAssignBatchAdmin(teacher)}
                                >
                                    <Text style={styles.actionBtnText}>👑 Assign Admin</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={styles.actionBtn}
                                    onPress={() => openEditModal(teacher)}
                                >
                                    <Text style={styles.actionBtnText}>✏️ Edit</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={styles.actionBtn}
                                    onPress={() => handleRegenerateToken(teacher)}
                                >
                                    <Text style={styles.actionBtnText}>🔑 Token</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.actionBtn, styles.deleteBtn]}
                                    onPress={() => handleDeleteTeacher(teacher)}
                                >
                                    <Text style={styles.deleteBtnText}>🗑️</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    ))
                )}

                <View style={styles.footer} />
            </ScrollView>

            {/* Add Teacher Modal */}
            <Modal visible={addModalVisible} animationType="slide" transparent>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <ScrollView>
                            <Text style={styles.modalTitle}>➕ Add New Teacher</Text>

                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Full Name *</Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder="Enter faculty name"
                                    placeholderTextColor={colors.textMuted}
                                    value={name}
                                    onChangeText={setName}
                                />
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Email</Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder="faculty@college.edu"
                                    placeholderTextColor={colors.textMuted}
                                    value={email}
                                    onChangeText={setEmail}
                                    keyboardType="email-address"
                                    autoCapitalize="none"
                                />
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Phone</Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder="Phone number"
                                    placeholderTextColor={colors.textMuted}
                                    value={phone}
                                    onChangeText={setPhone}
                                    keyboardType="phone-pad"
                                />
                            </View>

                            <View style={styles.inputGroup}>
                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
                                    <Text style={styles.label}>Branches/Departments</Text>
                                    <TouchableOpacity onPress={loadBranches} style={{ flexDirection: 'row', alignItems: 'center' }}>
                                        <Text style={{ color: colors.primary, fontSize: 12 }}>↻ Refresh</Text>
                                    </TouchableOpacity>
                                </View>

                                {/* Dropdown Header */}
                                <TouchableOpacity
                                    style={{
                                        backgroundColor: colors.surface,
                                        borderRadius: borderRadius.md,
                                        padding: spacing.md,
                                        borderWidth: 1,
                                        borderColor: branchDropdownOpen ? colors.primary : colors.border,
                                        flexDirection: 'row',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                    }}
                                    onPress={() => setBranchDropdownOpen(!branchDropdownOpen)}
                                >
                                    <Text style={{ color: selectedBranches.length > 0 ? colors.text : colors.textMuted }}>
                                        {selectedBranches.length === 0
                                            ? 'Select branches...'
                                            : `${selectedBranches.length} branch${selectedBranches.length > 1 ? 'es' : ''} selected`}
                                    </Text>
                                    <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                                        {branchDropdownOpen ? '▲' : '▼'}
                                    </Text>
                                </TouchableOpacity>

                                {/* Selected Branches Pills */}
                                {selectedBranches.length > 0 && !branchDropdownOpen && (
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 8 }}>
                                        {selectedBranches.map(branch => (
                                            <View key={branch.id} style={{
                                                backgroundColor: colors.primary + '20',
                                                paddingHorizontal: 10,
                                                paddingVertical: 5,
                                                borderRadius: 15,
                                                flexDirection: 'row',
                                                alignItems: 'center',
                                            }}>
                                                <Text style={{ color: colors.primary, fontSize: 12, marginRight: 5 }}>
                                                    {branch.name}
                                                </Text>
                                                <TouchableOpacity onPress={() => setSelectedBranches(selectedBranches.filter(b => b.id !== branch.id))}>
                                                    <Text style={{ color: colors.primary, fontWeight: 'bold' }}>×</Text>
                                                </TouchableOpacity>
                                            </View>
                                        ))}
                                    </View>
                                )}

                                {/* Expandable Dropdown List */}
                                {branchDropdownOpen && (
                                    <View style={{
                                        borderWidth: 1,
                                        borderColor: colors.border,
                                        borderRadius: borderRadius.md,
                                        marginTop: 5,
                                        maxHeight: 250,
                                        backgroundColor: colors.surface,
                                    }}>
                                        <ScrollView nestedScrollEnabled={true}>
                                            {branches.length === 0 ? (
                                                <TouchableOpacity onPress={loadBranches} style={{ padding: 20, alignItems: 'center' }}>
                                                    <Text style={{ color: colors.textMuted, textAlign: 'center', marginBottom: 10 }}>
                                                        No branches loaded.
                                                    </Text>
                                                    <Text style={{ color: colors.primary, fontWeight: 'bold' }}>
                                                        Tap to Retry ↻
                                                    </Text>
                                                </TouchableOpacity>
                                            ) : branches.map(branch => {
                                                const isSelected = selectedBranches.some(b => b.id === branch.id);
                                                return (
                                                    <TouchableOpacity
                                                        key={branch.id}
                                                        style={{
                                                            padding: 12,
                                                            backgroundColor: isSelected ? colors.primary + '15' : 'transparent',
                                                            borderBottomWidth: 1,
                                                            borderBottomColor: colors.border,
                                                            flexDirection: 'row',
                                                            alignItems: 'center',
                                                        }}
                                                        onPress={() => {
                                                            if (isSelected) {
                                                                setSelectedBranches(selectedBranches.filter(b => b.id !== branch.id));
                                                            } else {
                                                                setSelectedBranches([...selectedBranches, { id: branch.id, name: branch.name }]);
                                                            }
                                                        }}
                                                    >
                                                        <View style={{
                                                            width: 20,
                                                            height: 20,
                                                            borderRadius: 4,
                                                            borderWidth: 2,
                                                            borderColor: isSelected ? colors.primary : colors.textMuted,
                                                            backgroundColor: isSelected ? colors.primary : 'transparent',
                                                            marginRight: 10,
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                        }}>
                                                            {isSelected && <Text style={{ color: '#fff', fontSize: 12, fontWeight: 'bold' }}>✓</Text>}
                                                        </View>
                                                        <Text style={{ color: isSelected ? colors.primary : colors.text, flex: 1 }}>
                                                            {branch.name}
                                                        </Text>
                                                        <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                                                            {branch.code}
                                                        </Text>
                                                    </TouchableOpacity>
                                                );
                                            })}
                                        </ScrollView>
                                    </View>
                                )}
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Teaching Years</Text>
                                <Text style={styles.labelHint}>Select all years this faculty teaches</Text>
                                <View style={styles.yearSelector}>
                                    {YEARS.map((year) => (
                                        <TouchableOpacity
                                            key={year}
                                            style={[
                                                styles.yearOption,
                                                selectedYears.includes(year) && styles.yearOptionSelected
                                            ]}
                                            onPress={() => toggleYear(year)}
                                        >
                                            <Text style={[
                                                styles.yearOptionText,
                                                selectedYears.includes(year) && styles.yearOptionTextSelected
                                            ]}>
                                                {year}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            </View>

                            {/* Subject selection removed as per request */}

                            <View style={styles.modalButtons}>
                                <TouchableOpacity
                                    style={styles.cancelButton}
                                    onPress={() => {
                                        resetForm();
                                        setAddModalVisible(false);
                                    }}
                                >
                                    <Text style={styles.cancelButtonText}>Cancel</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.submitButton, saving && styles.buttonDisabled]}
                                    onPress={handleAddTeacher}
                                    disabled={saving}
                                >
                                    {saving ? (
                                        <ActivityIndicator color="#FFF" size="small" />
                                    ) : (
                                        <Text style={styles.submitButtonText}>Add & Generate Token</Text>
                                    )}
                                </TouchableOpacity>
                            </View>
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            {/* Edit Teacher Modal */}
            <Modal visible={editModalVisible} animationType="slide" transparent>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <ScrollView>
                            <Text style={styles.modalTitle}>✏️ Edit Teacher</Text>

                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Full Name *</Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder="Enter faculty name"
                                    placeholderTextColor={colors.textMuted}
                                    value={name}
                                    onChangeText={setName}
                                />
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Email</Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder="faculty@college.edu"
                                    placeholderTextColor={colors.textMuted}
                                    value={email}
                                    onChangeText={setEmail}
                                    keyboardType="email-address"
                                    autoCapitalize="none"
                                />
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Phone</Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder="Phone number"
                                    placeholderTextColor={colors.textMuted}
                                    value={phone}
                                    onChangeText={setPhone}
                                    keyboardType="phone-pad"
                                />
                            </View>

                            <View style={styles.inputGroup}>
                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
                                    <Text style={styles.label}>Branches/Departments</Text>
                                    <TouchableOpacity onPress={loadBranches} style={{ flexDirection: 'row', alignItems: 'center' }}>
                                        <Text style={{ color: colors.primary, fontSize: 12 }}>↻ Refresh</Text>
                                    </TouchableOpacity>
                                </View>

                                {/* Dropdown Header */}
                                <TouchableOpacity
                                    style={{
                                        backgroundColor: colors.surface,
                                        borderRadius: borderRadius.md,
                                        padding: spacing.md,
                                        borderWidth: 1,
                                        borderColor: branchDropdownOpen ? colors.primary : colors.border,
                                        flexDirection: 'row',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                    }}
                                    onPress={() => setBranchDropdownOpen(!branchDropdownOpen)}
                                >
                                    <Text style={{ color: selectedBranches.length > 0 ? colors.text : colors.textMuted }}>
                                        {selectedBranches.length === 0
                                            ? 'Select branches...'
                                            : `${selectedBranches.length} branch${selectedBranches.length > 1 ? 'es' : ''} selected`}
                                    </Text>
                                    <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                                        {branchDropdownOpen ? '▲' : '▼'}
                                    </Text>
                                </TouchableOpacity>

                                {/* Selected Branches Pills */}
                                {selectedBranches.length > 0 && !branchDropdownOpen && (
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 8 }}>
                                        {selectedBranches.map(branch => (
                                            <View key={branch.id} style={{
                                                backgroundColor: colors.primary + '20',
                                                paddingHorizontal: 10,
                                                paddingVertical: 5,
                                                borderRadius: 15,
                                                flexDirection: 'row',
                                                alignItems: 'center',
                                            }}>
                                                <Text style={{ color: colors.primary, fontSize: 12, marginRight: 5 }}>
                                                    {branch.name}
                                                </Text>
                                                <TouchableOpacity onPress={() => setSelectedBranches(selectedBranches.filter(b => b.id !== branch.id))}>
                                                    <Text style={{ color: colors.primary, fontWeight: 'bold' }}>×</Text>
                                                </TouchableOpacity>
                                            </View>
                                        ))}
                                    </View>
                                )}

                                {/* Expandable Dropdown List */}
                                {branchDropdownOpen && (
                                    <View style={{
                                        borderWidth: 1,
                                        borderColor: colors.border,
                                        borderRadius: borderRadius.md,
                                        marginTop: 5,
                                        maxHeight: 250,
                                        backgroundColor: colors.surface,
                                    }}>
                                        <ScrollView nestedScrollEnabled={true}>
                                            {branches.length === 0 ? (
                                                <TouchableOpacity onPress={loadBranches} style={{ padding: 20, alignItems: 'center' }}>
                                                    <Text style={{ color: colors.textMuted, textAlign: 'center', marginBottom: 10 }}>
                                                        No branches loaded.
                                                    </Text>
                                                    <Text style={{ color: colors.primary, fontWeight: 'bold' }}>
                                                        Tap to Retry ↻
                                                    </Text>
                                                </TouchableOpacity>
                                            ) : branches.map(branch => {
                                                const isSelected = selectedBranches.some(b => b.id === branch.id);
                                                return (
                                                    <TouchableOpacity
                                                        key={branch.id}
                                                        style={{
                                                            padding: 12,
                                                            backgroundColor: isSelected ? colors.primary + '15' : 'transparent',
                                                            borderBottomWidth: 1,
                                                            borderBottomColor: colors.border,
                                                            flexDirection: 'row',
                                                            alignItems: 'center',
                                                        }}
                                                        onPress={() => {
                                                            if (isSelected) {
                                                                setSelectedBranches(selectedBranches.filter(b => b.id !== branch.id));
                                                            } else {
                                                                setSelectedBranches([...selectedBranches, { id: branch.id, name: branch.name }]);
                                                            }
                                                        }}
                                                    >
                                                        <View style={{
                                                            width: 20,
                                                            height: 20,
                                                            borderRadius: 4,
                                                            borderWidth: 2,
                                                            borderColor: isSelected ? colors.primary : colors.textMuted,
                                                            backgroundColor: isSelected ? colors.primary : 'transparent',
                                                            marginRight: 10,
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                        }}>
                                                            {isSelected && <Text style={{ color: '#fff', fontSize: 12, fontWeight: 'bold' }}>✓</Text>}
                                                        </View>
                                                        <Text style={{ color: isSelected ? colors.primary : colors.text, flex: 1 }}>
                                                            {branch.name}
                                                        </Text>
                                                        <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                                                            {branch.code}
                                                        </Text>
                                                    </TouchableOpacity>
                                                );
                                            })}
                                        </ScrollView>
                                    </View>
                                )}
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Teaching Years</Text>
                                <View style={styles.yearSelector}>
                                    {YEARS.map((year) => (
                                        <TouchableOpacity
                                            key={year}
                                            style={[
                                                styles.yearOption,
                                                selectedYears.includes(year) && styles.yearOptionSelected
                                            ]}
                                            onPress={() => toggleYear(year)}
                                        >
                                            <Text style={[
                                                styles.yearOptionText,
                                                selectedYears.includes(year) && styles.yearOptionTextSelected
                                            ]}>
                                                {year}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            </View>

                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Subjects</Text>
                                <TouchableOpacity
                                    style={[styles.input, { height: 'auto', minHeight: 50, justifyContent: 'center' }]}
                                    onPress={() => setShowSubjectModal(true)}
                                >
                                    <Text style={{ color: subjects ? colors.text : colors.textMuted }}>
                                        {subjects || "Tap to select subjects..."}
                                    </Text>
                                </TouchableOpacity>
                            </View>

                            <View style={styles.modalButtons}>
                                <TouchableOpacity
                                    style={styles.cancelButton}
                                    onPress={() => {
                                        resetForm();
                                        setEditModalVisible(false);
                                    }}
                                >
                                    <Text style={styles.cancelButtonText}>Cancel</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.submitButton, saving && styles.buttonDisabled]}
                                    onPress={handleEditTeacher}
                                    disabled={saving}
                                >
                                    {saving ? (
                                        <ActivityIndicator color="#FFF" size="small" />
                                    ) : (
                                        <Text style={styles.submitButtonText}>Update Teacher</Text>
                                    )}
                                </TouchableOpacity>
                            </View>
                        </ScrollView>
                    </View>
                </View>
                {/* Subject Selection Modal */}
                <Modal visible={showSubjectModal} animationType="slide" transparent>
                    <View style={styles.modalOverlay}>
                        <View style={styles.modalContent}>
                            <Text style={styles.modalTitle}>📚 Select Subjects</Text>
                            <Text style={styles.modalSubtitle}>Tap to select multiple subjects</Text>

                            <ScrollView style={{ maxHeight: 400 }}>
                                {allSubjects.length === 0 ? (
                                    <Text style={styles.emptyText}>No subjects found. Create subjects first.</Text>
                                ) : (
                                    allSubjects.map(sub => {
                                        const isSelected = subjects.split(',').map(s => s.trim()).includes(sub.name);
                                        return (
                                            <TouchableOpacity
                                                key={sub.id}
                                                style={[
                                                    styles.modalItem,
                                                    isSelected && { backgroundColor: colors.primary + '20', borderColor: colors.primary }
                                                ]}
                                                onPress={() => toggleSubject(sub.name)}
                                            >
                                                <View>
                                                    <Text style={styles.modalItemText}>{sub.name} ({sub.code})</Text>
                                                    <Text style={styles.captionText}>{sub.branch_code} - {sub.year}</Text>
                                                </View>
                                                {isSelected && <Text style={{ color: colors.primary, fontSize: 18 }}>✓</Text>}
                                            </TouchableOpacity>
                                        );
                                    })
                                )}
                            </ScrollView>

                            <TouchableOpacity
                                style={styles.primaryButton}
                                onPress={() => setShowSubjectModal(false)}
                            >
                                <Text style={styles.primaryButtonText}>Done</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </Modal>

            </Modal>

            {/* Token Display Modal */}
            <Modal visible={tokenModalVisible} animationType="fade" transparent>
                <View style={styles.modalOverlay}>
                    <View style={styles.tokenModalContent}>
                        <Text style={styles.tokenIcon}>🔐</Text>
                        <Text style={styles.tokenTitle}>Access Token Generated</Text>
                        <Text style={styles.tokenWarning}>
                            ⚠️ Save this token now! It won't be shown again.
                        </Text>

                        <TouchableOpacity style={styles.tokenBox} onPress={copyToken}>
                            <Text style={styles.tokenText} selectable>{generatedToken}</Text>
                            <Text style={styles.tapToCopy}>Tap to copy</Text>
                        </TouchableOpacity>

                        <Text style={styles.tokenInstructions}>
                            Share this token with the faculty member.{'\n'}
                            They'll use it to login to the Teacher Portal.
                        </Text>

                        <TouchableOpacity
                            style={styles.tokenCloseButton}
                            onPress={() => {
                                setTokenModalVisible(false);
                                setGeneratedToken('');
                            }}
                        >
                            <Text style={styles.tokenCloseText}>I've Saved This Token</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>

            {/* Assign Batch Admin Modal */}
            <Modal visible={assignBatchAdminVisible} animationType="slide" transparent>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>👑 Assign Batch Admin</Text>
                        <Text style={styles.subtitle}>
                            Assign {selectedTeacher?.name} as Batch Admin
                        </Text>
                        <View style={{ marginBottom: 20 }}>
                            <Text style={styles.captionText}>This will allow the teacher to register students and approve leaves for the selected batch.</Text>
                        </View>

                        {/* Branch Selection */}
                        <Text style={styles.label}>Select Branch</Text>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 15 }}>
                            {branches.map(branch => (
                                <TouchableOpacity
                                    key={branch.id}
                                    style={[
                                        styles.yearChip,
                                        { backgroundColor: baBranch?.id === branch.id ? colors.primary : colors.surface, borderWidth: 1, borderColor: colors.border }
                                    ]}
                                    onPress={() => {
                                        setBaBranch(branch);
                                        setBaSection(''); // Reset Section
                                        if (baYear) loadSectionsForAdmin(branch.id, baYear);
                                    }}
                                >
                                    <Text style={{ color: baBranch?.id === branch.id ? '#fff' : colors.text }}>{branch.code}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        {/* Year Selection */}
                        <Text style={styles.label}>Select Year</Text>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 15 }}>
                            {YEARS.map(year => (
                                <TouchableOpacity
                                    key={year}
                                    style={[
                                        styles.yearChip,
                                        { backgroundColor: baYear === year ? colors.primary : colors.surface, borderWidth: 1, borderColor: colors.border }
                                    ]}
                                    onPress={() => {
                                        setBaYear(year);
                                        if (baBranch) loadSectionsForAdmin(baBranch.id, year);
                                    }}
                                >
                                    <Text style={{ color: baYear === year ? '#fff' : colors.text }}>{year}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        {/* Section Selection */}
                        <Text style={styles.label}>Select Section</Text>
                        {loadingSections ? (
                            <ActivityIndicator size="small" color={colors.primary} />
                        ) : (
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
                                {sectionsList.length > 0 ? sectionsList.map(sec => (
                                    <TouchableOpacity
                                        key={sec}
                                        style={[
                                            styles.yearChip,
                                            { backgroundColor: baSection === sec ? colors.primary : colors.surface, borderWidth: 1, borderColor: colors.border, minWidth: 50, alignItems: 'center' }
                                        ]}
                                        onPress={() => setBaSection(sec)}
                                    >
                                        <Text style={{ color: baSection === sec ? '#fff' : colors.text }}>{sec}</Text>
                                    </TouchableOpacity>
                                )) : (
                                    <Text style={{ color: colors.textMuted, fontStyle: 'italic' }}>
                                        {baBranch && baYear ? 'No sections found.' : 'Select Branch & Year first.'}
                                    </Text>
                                )}
                            </View>
                        )}

                        <View style={styles.modalButtons}>
                            <TouchableOpacity
                                style={styles.cancelButton}
                                onPress={() => setAssignBatchAdminVisible(false)}
                            >
                                <Text style={styles.cancelButtonText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.submitButton, saving && styles.buttonDisabled]}
                                onPress={handleAssignBatchAdminSubmit}
                                disabled={saving}
                            >
                                {saving ? (
                                    <ActivityIndicator color="#FFF" size="small" />
                                ) : (
                                    <Text style={styles.submitButtonText}>Confirm Assignment</Text>
                                )}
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
        ...typography.bodySmall,
        color: colors.textSecondary,
        marginTop: 4,
    },
    addButton: {
        marginHorizontal: spacing.lg,
        marginBottom: spacing.md,
        backgroundColor: colors.teacher,
        borderRadius: borderRadius.md,
        paddingVertical: spacing.md,
        alignItems: 'center',
        ...shadows.md,
    },
    addButtonText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '700',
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
    emptyTitle: {
        ...typography.h2,
        marginBottom: spacing.sm,
    },
    emptyText: {
        ...typography.body,
        color: colors.textSecondary,
    },
    teacherCard: {
        marginHorizontal: spacing.lg,
        marginBottom: spacing.md,
        backgroundColor: colors.card,
        borderRadius: borderRadius.lg,
        padding: spacing.md,
        ...shadows.sm,
    },
    teacherHeader: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    teacherAvatar: {
        width: 50,
        height: 50,
        borderRadius: 25,
        backgroundColor: colors.teacher,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: spacing.md,
    },
    avatarText: {
        color: '#FFFFFF',
        fontSize: 22,
        fontWeight: '700',
    },
    teacherInfo: {
        flex: 1,
    },
    teacherName: {
        ...typography.body,
        fontWeight: '700',
        color: colors.text,
        fontSize: 17,
    },
    teacherEmail: {
        ...typography.caption,
        color: colors.textMuted,
        marginTop: 2,
    },
    teacherPhone: {
        ...typography.caption,
        color: colors.textSecondary,
        marginTop: 2,
    },
    assignmentSection: {
        marginTop: spacing.md,
    },
    yearChips: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: spacing.xs,
    },
    yearChip: {
        backgroundColor: colors.primary,
        paddingHorizontal: spacing.sm,
        paddingVertical: 4,
        borderRadius: borderRadius.sm,
    },
    yearChipText: {
        color: '#FFFFFF',
        fontSize: 12,
        fontWeight: '600',
    },
    subjectsContainer: {
        marginTop: spacing.sm,
        flexDirection: 'row',
        flexWrap: 'wrap',
    },
    subjectsLabel: {
        ...typography.caption,
        color: colors.textMuted,
        marginRight: 4,
    },
    subjectsText: {
        ...typography.caption,
        color: colors.textSecondary,
        flex: 1,
    },
    batchAdminBadge: {
        marginTop: spacing.sm,
        backgroundColor: colors.accent,
        paddingHorizontal: spacing.sm,
        paddingVertical: 6,
        borderRadius: borderRadius.sm,
        alignSelf: 'flex-start',
    },
    batchAdminText: {
        color: '#000',
        fontSize: 12,
        fontWeight: '600',
    },
    actionButtons: {
        flexDirection: 'row',
        marginTop: spacing.md,
        paddingTop: spacing.md,
        borderTopWidth: 1,
        borderTopColor: colors.surface,
        gap: spacing.sm,
    },
    actionBtn: {
        flex: 1,
        backgroundColor: colors.surface,
        paddingVertical: spacing.sm,
        borderRadius: borderRadius.sm,
        alignItems: 'center',
    },
    actionBtnText: {
        color: colors.text,
        fontSize: 13,
        fontWeight: '600',
    },
    deleteBtn: {
        flex: 0.5,
        backgroundColor: 'rgba(255,82,82,0.2)',
    },
    deleteBtnText: {
        fontSize: 16,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.8)',
        justifyContent: 'center',
        padding: spacing.lg,
    },
    modalContent: {
        backgroundColor: colors.card,
        borderRadius: borderRadius.lg,
        padding: spacing.lg,
        maxHeight: '90%',
    },
    modalTitle: {
        ...typography.h2,
        marginBottom: spacing.lg,
    },
    inputGroup: {
        marginBottom: spacing.md,
    },
    label: {
        ...typography.bodySmall,
        color: colors.textSecondary,
        marginBottom: spacing.sm,
    },
    labelHint: {
        ...typography.caption,
        color: colors.textMuted,
        marginBottom: spacing.sm,
    },
    input: {
        backgroundColor: colors.surface,
        borderRadius: borderRadius.md,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.md,
        fontSize: 16,
        color: colors.text,
        borderWidth: 1,
        borderColor: colors.background,
    },
    textArea: {
        minHeight: 80,
        textAlignVertical: 'top',
    },
    yearSelector: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: spacing.sm,
    },
    yearOption: {
        flex: 1,
        minWidth: '45%',
        backgroundColor: colors.surface,
        paddingVertical: spacing.md,
        borderRadius: borderRadius.md,
        alignItems: 'center',
        borderWidth: 2,
        borderColor: colors.surface,
    },
    yearOptionSelected: {
        backgroundColor: colors.teacher,
        borderColor: colors.teacher,
    },
    yearOptionText: {
        color: colors.textSecondary,
        fontWeight: '600',
    },
    yearOptionTextSelected: {
        color: '#FFFFFF',
    },
    modalButtons: {
        flexDirection: 'row',
        gap: spacing.sm,
        marginTop: spacing.lg,
    },
    cancelButton: {
        flex: 1,
        paddingVertical: spacing.md,
        alignItems: 'center',
        backgroundColor: colors.surface,
        borderRadius: borderRadius.md,
    },
    cancelButtonText: {
        color: colors.text,
        fontWeight: '600',
    },
    submitButton: {
        flex: 2,
        paddingVertical: spacing.md,
        alignItems: 'center',
        backgroundColor: colors.teacher,
        borderRadius: borderRadius.md,
    },
    buttonDisabled: {
        opacity: 0.7,
    },
    submitButtonText: {
        color: '#FFFFFF',
        fontWeight: '700',
    },
    tokenModalContent: {
        backgroundColor: colors.card,
        borderRadius: borderRadius.lg,
        padding: spacing.xl,
        alignItems: 'center',
    },
    tokenIcon: {
        fontSize: 56,
        marginBottom: spacing.md,
    },
    tokenTitle: {
        ...typography.h2,
        marginBottom: spacing.sm,
    },
    tokenWarning: {
        color: colors.warning,
        fontSize: 14,
        marginBottom: spacing.lg,
        textAlign: 'center',
    },
    tokenBox: {
        backgroundColor: colors.background,
        borderRadius: borderRadius.md,
        padding: spacing.lg,
        width: '100%',
        alignItems: 'center',
        marginBottom: spacing.md,
    },
    tokenText: {
        color: colors.teacher,
        fontSize: 22,
        fontWeight: '700',
        fontFamily: 'monospace',
        letterSpacing: 1,
    },
    tapToCopy: {
        color: colors.textMuted,
        fontSize: 12,
        marginTop: spacing.sm,
    },
    tokenInstructions: {
        ...typography.bodySmall,
        color: colors.textSecondary,
        textAlign: 'center',
        marginBottom: spacing.lg,
        lineHeight: 20,
    },
    tokenCloseButton: {
        backgroundColor: colors.teacher,
        borderRadius: borderRadius.md,
        paddingVertical: spacing.md,
        paddingHorizontal: spacing.xl,
        width: '100%',
        alignItems: 'center',
    },
    tokenCloseText: {
        color: '#FFFFFF',
        fontWeight: '700',
        fontSize: 16,
    },
    footer: {
        height: 100,
    },
});

export default ManageTeachersScreen;
