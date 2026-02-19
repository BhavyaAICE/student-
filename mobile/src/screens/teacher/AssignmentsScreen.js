
import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    RefreshControl,
    StatusBar,
    SafeAreaView,
    ActivityIndicator,
    Modal,
    TextInput,
    Alert,
    Image,
    Platform,
    FlatList,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import DateTimePicker from '@react-native-community/datetimepicker';

import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import {
    getTeacherSession,
    getTeacherProfile,
    getTeacherAssignments,
    createAssignment,
    deleteAssignment,
    getMySubjects,
} from '../../services/api';

const AssignmentsScreen = ({ navigation }) => {
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [assignments, setAssignments] = useState([]);
    const [subjects, setSubjects] = useState([]);
    const [modalVisible, setModalVisible] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [subjectPickerVisible, setSubjectPickerVisible] = useState(false);

    // Form State
    const [selectedSubjectId, setSelectedSubjectId] = useState('');
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [dueDate, setDueDate] = useState(new Date());
    const [showDatePicker, setShowDatePicker] = useState(false);
    const [selectedImage, setSelectedImage] = useState(null);

    const loadData = async () => {
        try {
            const { token } = await getTeacherSession();
            if (!token) {
                navigation.replace('TeacherLogin');
                return;
            }

            console.log('[AssignmentsScreen] Token obtained, fetching data...');

            // Fetch subjects and assignments in parallel
            let loadedSubjects = [];
            let loadedAssignments = [];

            // Try getting subjects from dedicated endpoint first (more reliable)
            try {
                const subjectsRes = await getMySubjects(token);
                loadedSubjects = subjectsRes.subjects || [];
                console.log('[AssignmentsScreen] Subjects loaded:', loadedSubjects.length);
            } catch (subErr) {
                console.log('getMySubjects failed, falling back to profile:', subErr.message);
                // Fallback: get subjects from teacher profile
                try {
                    const profileRes = await getTeacherProfile(token);
                    loadedSubjects = profileRes.teacher?.subjects || [];
                } catch (profErr) {
                    console.error('getTeacherProfile also failed:', profErr.message);
                }
            }

            // Fetch assignments
            try {
                const assignmentsRes = await getTeacherAssignments(token);
                console.log('[AssignmentsScreen] Assignments API response:', JSON.stringify(assignmentsRes));
                loadedAssignments = assignmentsRes.assignments || [];
                console.log('[AssignmentsScreen] Assignments loaded:', loadedAssignments.length);
            } catch (assErr) {
                console.error('[AssignmentsScreen] Error loading assignments:', assErr.message);
                console.error('[AssignmentsScreen] Full error:', JSON.stringify(assErr?.response?.data || assErr));
                Alert.alert('Debug', `Failed to load assignments: ${assErr.message}`);
            }

            console.log('Loaded subjects:', loadedSubjects.length, loadedSubjects.map(s => s.name));
            console.log('Loaded assignments:', loadedAssignments.length, loadedAssignments.map(a => a.title));
            setSubjects(loadedSubjects);
            setAssignments(loadedAssignments);
        } catch (error) {
            console.error('Error loading assignments data:', error);
            Alert.alert('Error', 'Failed to load data. Please check your connection.');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useFocusEffect(
        useCallback(() => {
            loadData();
        }, [])
    );

    const onRefresh = () => {
        setRefreshing(true);
        loadData();
    };

    const handlePickImage = async () => {
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: true,
            quality: 0.8,
        });

        if (!result.canceled) {
            setSelectedImage(result.assets[0]);
        }
    };

    const handleCreate = async () => {
        if (!selectedSubjectId || !title) {
            Alert.alert('Error', 'Please select a subject and enter a title');
            return;
        }

        setSubmitting(true);
        try {
            const { token } = await getTeacherSession();
            const subject = subjects.find(s => s.id === parseInt(selectedSubjectId));

            if (!subject) {
                Alert.alert('Error', 'Invalid Subject selected');
                setSubmitting(false);
                return;
            }

            const assignmentData = {
                subject_id: selectedSubjectId,
                title,
                description,
                study_year: subject.study_year,
                section: subject.section,
                due_date: dueDate.toISOString(),
                image: selectedImage
            };

            await createAssignment(token, assignmentData);
            Alert.alert('Success', 'Assignment created successfully');
            setModalVisible(false);
            resetForm();
            loadData();
        } catch (error) {
            console.error('Error creating assignment:', error);
            const msg = error.response?.data?.detail || 'Failed to create assignment';
            Alert.alert('Error', msg);
        } finally {
            setSubmitting(false);
        }
    };

    const handleDelete = async (id) => {
        Alert.alert(
            'Confirm Delete',
            'Are you sure you want to delete this assignment?',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            const { token } = await getTeacherSession();
                            await deleteAssignment(token, id);
                            Alert.alert('Success', 'Assignment deleted');
                            loadData();
                        } catch (error) {
                            console.error('Delete error:', error);
                            Alert.alert('Error', 'Failed to delete assignment');
                        }
                    }
                }
            ]
        );
    };

    const resetForm = () => {
        setTitle('');
        setDescription('');
        setSelectedSubjectId('');
        setDueDate(new Date());
        setSelectedImage(null);
    };

    const formatDate = (dateString) => {
        return new Date(dateString).toLocaleDateString('en-IN', {
            day: 'numeric', month: 'short', year: 'numeric'
        });
    };

    const getSelectedSubjectLabel = () => {
        if (!selectedSubjectId) return 'Tap to select a subject...';
        const subject = subjects.find(s => s.id === parseInt(selectedSubjectId));
        if (!subject) return 'Tap to select a subject...';
        return `${subject.name} - ${subject.study_year} (${subject.section})`;
    };

    if (loading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={colors.teacher} />
                <Text style={{ color: colors.textSecondary, marginTop: spacing.md }}>Loading assignments...</Text>
            </View>
        );
    }

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor={colors.background} />

            <View style={styles.header}>
                <Text style={styles.headerTitle}>📚 Assignments</Text>
                <TouchableOpacity
                    style={styles.addButton}
                    onPress={() => setModalVisible(true)}
                >
                    <Text style={styles.addButtonText}>+ New</Text>
                </TouchableOpacity>
            </View>

            <ScrollView
                contentContainerStyle={styles.content}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.teacher} />
                }
            >
                {/* Subject count info */}
                {subjects.length > 0 && (
                    <View style={styles.infoBar}>
                        <Text style={styles.infoBarText}>
                            📋 {subjects.length} subject{subjects.length !== 1 ? 's' : ''} assigned to you
                        </Text>
                    </View>
                )}

                {subjects.length === 0 && (
                    <View style={styles.warningBar}>
                        <Text style={styles.warningBarText}>
                            ⚠️ No subjects assigned. Ask admin to assign subjects to your profile.
                        </Text>
                    </View>
                )}

                {assignments.length === 0 ? (
                    <View style={styles.emptyContainer}>
                        <Text style={styles.emptyIcon}>📚</Text>
                        <Text style={styles.emptyText}>No assignments created yet</Text>
                        <Text style={styles.emptySubText}>Tap "+ New" to create your first assignment</Text>
                    </View>
                ) : (
                    assignments.map(item => (
                        <View key={item.id} style={styles.card}>
                            <View style={styles.cardHeader}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.cardSubject}>
                                        {item.subject_name} • {item.study_year} {item.section}
                                    </Text>
                                    <Text style={styles.cardTitle}>{item.title}</Text>
                                </View>
                                <TouchableOpacity
                                    onPress={() => handleDelete(item.id)}
                                    style={styles.deleteButton}
                                >
                                    <Text style={styles.deleteButtonText}>🗑️</Text>
                                </TouchableOpacity>
                            </View>

                            {item.description && (
                                <Text style={styles.cardDescription} numberOfLines={2}>
                                    {item.description}
                                </Text>
                            )}

                            <View style={styles.cardFooter}>
                                <Text style={styles.cardDate}>📅 Due: {formatDate(item.due_date)}</Text>
                                {item.image_path && (
                                    <View style={styles.attachmentBadge}>
                                        <Text style={styles.attachmentText}>📎 Image</Text>
                                    </View>
                                )}
                            </View>
                        </View>
                    ))
                )}
                <View style={{ height: 40 }} />
            </ScrollView>

            {/* Create Assignment Modal */}
            <Modal
                visible={modalVisible}
                animationType="slide"
                presentationStyle="pageSheet"
                onRequestClose={() => setModalVisible(false)}
            >
                <View style={styles.modalContainer}>
                    <View style={styles.modalHeader}>
                        <Text style={styles.modalTitle}>📝 New Assignment</Text>
                        <TouchableOpacity onPress={() => { setModalVisible(false); resetForm(); }}>
                            <Text style={styles.closeButton}>Cancel</Text>
                        </TouchableOpacity>
                    </View>

                    <ScrollView style={styles.modalForm} keyboardShouldPersistTaps="handled">
                        {/* Subject Selector - Custom Dropdown */}
                        <Text style={styles.label}>Select Subject *</Text>
                        <TouchableOpacity
                            style={[
                                styles.dropdownButton,
                                selectedSubjectId ? styles.dropdownButtonSelected : null
                            ]}
                            onPress={() => {
                                if (subjects.length === 0) {
                                    Alert.alert('No Subjects', 'No subjects are assigned to you. Please contact admin.');
                                } else {
                                    setSubjectPickerVisible(true);
                                }
                            }}
                        >
                            <Text style={[
                                styles.dropdownButtonText,
                                !selectedSubjectId && { color: colors.textMuted }
                            ]}>
                                {getSelectedSubjectLabel()}
                            </Text>
                            <Text style={styles.dropdownArrow}>▼</Text>
                        </TouchableOpacity>

                        <Text style={styles.label}>Title *</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="Assignment Title"
                            placeholderTextColor={colors.textMuted}
                            value={title}
                            onChangeText={setTitle}
                        />

                        <Text style={styles.label}>Description</Text>
                        <TextInput
                            style={[styles.input, styles.textArea]}
                            placeholder="Details about the assignment..."
                            placeholderTextColor={colors.textMuted}
                            value={description}
                            onChangeText={setDescription}
                            multiline
                            numberOfLines={4}
                            textAlignVertical="top"
                        />

                        <Text style={styles.label}>Due Date</Text>
                        <TouchableOpacity
                            style={styles.dateButton}
                            onPress={() => setShowDatePicker(true)}
                        >
                            <Text style={styles.dateButtonText}>📅 {formatDate(dueDate)}</Text>
                        </TouchableOpacity>

                        {showDatePicker && (
                            <DateTimePicker
                                value={dueDate}
                                mode="date"
                                display="default"
                                minimumDate={new Date()}
                                onChange={(event, selectedDate) => {
                                    setShowDatePicker(false);
                                    if (selectedDate) setDueDate(selectedDate);
                                }}
                            />
                        )}

                        <Text style={styles.label}>Attachment (Optional)</Text>
                        <TouchableOpacity style={styles.imageButton} onPress={handlePickImage}>
                            {selectedImage ? (
                                <Image source={{ uri: selectedImage.uri }} style={styles.previewImage} />
                            ) : (
                                <View style={styles.imagePlaceholder}>
                                    <Text style={styles.imagePlaceholderIcon}>📷</Text>
                                    <Text style={styles.imagePlaceholderText}>+ Add Image</Text>
                                </View>
                            )}
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.submitButton, submitting && { opacity: 0.7 }]}
                            onPress={handleCreate}
                            disabled={submitting}
                        >
                            {submitting ? (
                                <ActivityIndicator color="#fff" />
                            ) : (
                                <Text style={styles.submitButtonText}>Create Assignment</Text>
                            )}
                        </TouchableOpacity>
                        <View style={{ height: 40 }} />
                    </ScrollView>
                </View>
            </Modal>

            {/* Subject Picker Modal */}
            <Modal
                visible={subjectPickerVisible}
                animationType="fade"
                transparent={true}
                onRequestClose={() => setSubjectPickerVisible(false)}
            >
                <TouchableOpacity
                    style={styles.pickerOverlay}
                    activeOpacity={1}
                    onPress={() => setSubjectPickerVisible(false)}
                >
                    <View style={styles.pickerModal}>
                        <View style={styles.pickerHeader}>
                            <Text style={styles.pickerTitle}>Select Subject</Text>
                            <TouchableOpacity onPress={() => setSubjectPickerVisible(false)}>
                                <Text style={styles.pickerDone}>Done</Text>
                            </TouchableOpacity>
                        </View>
                        <FlatList
                            data={subjects}
                            keyExtractor={(item) => item.id.toString()}
                            renderItem={({ item }) => (
                                <TouchableOpacity
                                    style={[
                                        styles.pickerItem,
                                        selectedSubjectId === item.id.toString() && styles.pickerItemSelected
                                    ]}
                                    onPress={() => {
                                        setSelectedSubjectId(item.id.toString());
                                        setSubjectPickerVisible(false);
                                    }}
                                >
                                    <View style={{ flex: 1 }}>
                                        <Text style={[
                                            styles.pickerItemText,
                                            selectedSubjectId === item.id.toString() && styles.pickerItemTextSelected
                                        ]}>
                                            {item.name}
                                        </Text>
                                        <Text style={styles.pickerItemSub}>
                                            {item.code || ''} • {item.study_year} • Section {item.section}
                                        </Text>
                                    </View>
                                    {selectedSubjectId === item.id.toString() && (
                                        <Text style={styles.pickerCheck}>✓</Text>
                                    )}
                                </TouchableOpacity>
                            )}
                            ListEmptyComponent={
                                <View style={{ padding: spacing.xl, alignItems: 'center' }}>
                                    <Text style={{ color: colors.textMuted }}>No subjects assigned</Text>
                                </View>
                            }
                        />
                    </View>
                </TouchableOpacity>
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
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: spacing.lg,
        paddingTop: spacing.xl,
        backgroundColor: colors.backgroundLight,
        borderBottomWidth: 1,
        borderBottomColor: colors.glassBorder,
    },
    headerTitle: {
        ...typography.h2,
        color: colors.text,
    },
    addButton: {
        backgroundColor: colors.teacher,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.xs,
        borderRadius: borderRadius.md,
    },
    addButtonText: {
        color: '#fff',
        fontWeight: 'bold',
    },
    content: {
        padding: spacing.lg,
    },
    infoBar: {
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        padding: spacing.sm,
        marginBottom: spacing.md,
        borderLeftWidth: 3,
        borderLeftColor: colors.teacher,
    },
    infoBarText: {
        color: colors.textSecondary,
        fontSize: 13,
    },
    warningBar: {
        backgroundColor: 'rgba(239, 68, 68, 0.1)',
        borderRadius: borderRadius.md,
        padding: spacing.sm,
        marginBottom: spacing.md,
        borderLeftWidth: 3,
        borderLeftColor: '#EF4444',
    },
    warningBarText: {
        color: '#EF4444',
        fontSize: 13,
    },
    emptyContainer: {
        alignItems: 'center',
        marginTop: spacing.xxl,
    },
    emptyIcon: {
        fontSize: 48,
        marginBottom: spacing.md,
    },
    emptyText: {
        ...typography.body,
        color: colors.textSecondary,
    },
    emptySubText: {
        ...typography.caption,
        color: colors.textMuted,
        marginTop: spacing.xs,
    },
    card: {
        backgroundColor: colors.card,
        borderRadius: borderRadius.lg,
        padding: spacing.md,
        marginBottom: spacing.md,
        borderWidth: 1,
        borderColor: colors.glassBorder,
        ...shadows.sm,
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
    },
    cardSubject: {
        fontSize: 12,
        fontWeight: '700',
        color: colors.teacher,
        marginBottom: 2,
    },
    cardTitle: {
        ...typography.h4,
        marginBottom: spacing.sm,
    },
    deleteButton: {
        padding: 4,
    },
    deleteButtonText: {
        fontSize: 18,
    },
    cardDescription: {
        ...typography.caption,
        color: colors.textSecondary,
        marginBottom: spacing.sm,
    },
    cardFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: spacing.sm,
    },
    cardDate: {
        ...typography.caption,
        color: colors.textMuted,
    },
    attachmentBadge: {
        backgroundColor: colors.surface,
        paddingHorizontal: spacing.sm,
        paddingVertical: 2,
        borderRadius: borderRadius.sm,
    },
    attachmentText: {
        fontSize: 10,
        color: colors.text,
    },
    // Modal Styles
    modalContainer: {
        flex: 1,
        backgroundColor: colors.background,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: spacing.lg,
        borderBottomWidth: 1,
        borderBottomColor: colors.glassBorder,
    },
    modalTitle: {
        ...typography.h3,
    },
    closeButton: {
        color: colors.primary,
        fontSize: 16,
    },
    modalForm: {
        padding: spacing.lg,
    },
    label: {
        fontSize: 13,
        fontWeight: '600',
        marginTop: spacing.md,
        marginBottom: spacing.xs,
        color: colors.textSecondary,
    },
    input: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.glassBorder,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        fontSize: 16,
        color: colors.text,
    },
    textArea: {
        height: 100,
    },
    // Custom Dropdown Styles
    dropdownButton: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.glassBorder,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    dropdownButtonSelected: {
        borderColor: colors.teacher,
    },
    dropdownButtonText: {
        fontSize: 15,
        color: colors.text,
        flex: 1,
    },
    dropdownArrow: {
        fontSize: 12,
        color: colors.textMuted,
        marginLeft: spacing.sm,
    },
    dateButton: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.glassBorder,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        alignItems: 'center',
    },
    dateButtonText: {
        color: colors.text,
        fontSize: 16,
    },
    imageButton: {
        marginTop: spacing.xs,
        alignItems: 'center',
    },
    previewImage: {
        width: '100%',
        height: 200,
        borderRadius: borderRadius.md,
        resizeMode: 'cover',
    },
    imagePlaceholder: {
        width: '100%',
        height: 100,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.glassBorder,
        borderStyle: 'dashed',
        borderRadius: borderRadius.md,
        justifyContent: 'center',
        alignItems: 'center',
    },
    imagePlaceholderIcon: {
        fontSize: 24,
        marginBottom: 4,
    },
    imagePlaceholderText: {
        color: colors.textMuted,
        fontSize: 13,
    },
    submitButton: {
        backgroundColor: colors.teacher,
        padding: spacing.md,
        borderRadius: borderRadius.md,
        alignItems: 'center',
        marginTop: spacing.xl,
        marginBottom: spacing.xl,
    },
    submitButtonText: {
        color: '#fff',
        fontWeight: 'bold',
        fontSize: 16,
    },
    // Subject Picker Modal
    pickerOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.6)',
        justifyContent: 'flex-end',
    },
    pickerModal: {
        backgroundColor: colors.card,
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        maxHeight: '60%',
    },
    pickerHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: spacing.lg,
        borderBottomWidth: 1,
        borderBottomColor: colors.glassBorder,
    },
    pickerTitle: {
        ...typography.h3,
        color: colors.text,
    },
    pickerDone: {
        color: colors.teacher,
        fontSize: 16,
        fontWeight: '600',
    },
    pickerItem: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: spacing.md,
        paddingHorizontal: spacing.lg,
        borderBottomWidth: 1,
        borderBottomColor: colors.glassBorder,
    },
    pickerItemSelected: {
        backgroundColor: 'rgba(16, 185, 129, 0.1)',
    },
    pickerItemText: {
        fontSize: 16,
        color: colors.text,
        fontWeight: '500',
    },
    pickerItemTextSelected: {
        color: colors.teacher,
        fontWeight: '700',
    },
    pickerItemSub: {
        fontSize: 12,
        color: colors.textMuted,
        marginTop: 2,
    },
    pickerCheck: {
        fontSize: 20,
        color: colors.teacher,
        fontWeight: '700',
        marginLeft: spacing.sm,
    },
});

export default AssignmentsScreen;
