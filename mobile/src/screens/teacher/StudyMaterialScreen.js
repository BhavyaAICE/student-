import React, { useState, useCallback } from 'react';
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
    Linking,
    FlatList,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as DocumentPicker from 'expo-document-picker';
import { LinearGradient } from 'expo-linear-gradient';

import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import {
    getTeacherSession,
    getTeacherMaterials,
    createMaterial,
    deleteMaterial,
    getMySubjects,
} from '../../services/api';

const StudyMaterialScreen = ({ navigation }) => {
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [materials, setMaterials] = useState([]);
    const [subjects, setSubjects] = useState([]);
    const [modalVisible, setModalVisible] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [subjectPickerVisible, setSubjectPickerVisible] = useState(false);

    // Form State
    const [selectedSubjectId, setSelectedSubjectId] = useState('');
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [selectedFile, setSelectedFile] = useState(null);
    const [linkUrl, setLinkUrl] = useState('');
    const [uploadType, setUploadType] = useState('file'); // 'file' or 'link'

    const loadData = async () => {
        try {
            const { token } = await getTeacherSession();
            if (!token) {
                navigation.replace('TeacherLogin');
                return;
            }

            let loadedSubjects = [];
            let loadedMaterials = [];

            try {
                const subjectsRes = await getMySubjects(token);
                loadedSubjects = subjectsRes.subjects || [];
            } catch (err) {
                console.error('Error loading subjects:', err);
            }

            try {
                const materialsRes = await getTeacherMaterials(token);
                loadedMaterials = materialsRes.materials || [];
            } catch (err) {
                console.error('Error loading materials:', err);
            }

            setSubjects(loadedSubjects);
            setMaterials(loadedMaterials);
        } catch (error) {
            console.error('Error loading data:', error);
            Alert.alert('Error', 'Failed to load data.');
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

    const handlePickFile = async () => {
        try {
            const result = await DocumentPicker.getDocumentAsync({
                type: '*/*',
                copyToCacheDirectory: true,
            });

            if (!result.canceled && result.assets && result.assets.length > 0) {
                setSelectedFile(result.assets[0]);
            }
        } catch (err) {
            Alert.alert('Error', 'Failed to pick file.');
        }
    };

    const resetForm = () => {
        setSelectedSubjectId('');
        setTitle('');
        setDescription('');
        setSelectedFile(null);
        setLinkUrl('');
        setUploadType('file');
    };

    const handleCreate = async () => {
        if (!selectedSubjectId || !title) {
            Alert.alert('Error', 'Please select a subject and enter a title.');
            return;
        }

        if (uploadType === 'file' && !selectedFile) {
            Alert.alert('Error', 'Please select a file to upload.');
            return;
        }

        if (uploadType === 'link' && !linkUrl.trim()) {
            Alert.alert('Error', 'Please enter a drive link.');
            return;
        }

        setSubmitting(true);
        try {
            const { token } = await getTeacherSession();
            const subject = subjects.find(s => s.id === parseInt(selectedSubjectId));

            if (!subject) {
                Alert.alert('Error', 'Invalid subject selected.');
                setSubmitting(false);
                return;
            }

            if (uploadType === 'link') {
                // For links, create a small text file with the URL
                const materialData = {
                    subject_id: selectedSubjectId,
                    title,
                    description: description || linkUrl,
                    study_year: subject.study_year,
                    section: subject.section,
                    file: {
                        uri: `data:text/plain;base64,${btoa(linkUrl)}`,
                        name: 'link.txt',
                        type: 'text/plain',
                    },
                };
                await createMaterial(token, materialData);
            } else {
                const materialData = {
                    subject_id: selectedSubjectId,
                    title,
                    description,
                    study_year: subject.study_year,
                    section: subject.section,
                    file: selectedFile,
                };
                await createMaterial(token, materialData);
            }

            Alert.alert('Success', 'Study material uploaded successfully!');
            setModalVisible(false);
            resetForm();
            loadData();
        } catch (error) {
            console.error('Error creating material:', error);
            const msg = error.response?.data?.detail || 'Failed to upload material.';
            Alert.alert('Error', msg);
        } finally {
            setSubmitting(false);
        }
    };

    const handleDelete = async (id) => {
        Alert.alert(
            'Confirm Delete',
            'Are you sure you want to delete this material?',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            const { token } = await getTeacherSession();
                            await deleteMaterial(token, id);
                            Alert.alert('Deleted', 'Material deleted successfully.');
                            loadData();
                        } catch (err) {
                            Alert.alert('Error', 'Failed to delete material.');
                        }
                    },
                },
            ]
        );
    };

    const getFileIcon = (fileType) => {
        switch (fileType?.toLowerCase()) {
            case 'pdf': return '📄';
            case 'image': return '🖼️';
            case 'doc': return '📝';
            case 'link': return '🔗';
            default: return '📁';
        }
    };

    const formatDate = (dateString) => {
        if (!dateString) return '';
        return new Date(dateString).toLocaleDateString('en-IN', {
            day: 'numeric', month: 'short', year: 'numeric'
        });
    };

    const selectedSubject = subjects.find(s => s.id === parseInt(selectedSubjectId));

    if (loading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={colors.teacher} />
            </View>
        );
    }

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor={colors.background} />

            {/* Header */}
            <LinearGradient
                colors={[colors.background, colors.surface + '80']}
                style={styles.header}
            >
                <Text style={styles.headerTitle}>📂 Study Materials</Text>
                <Text style={styles.headerSubtitle}>
                    {materials.length} material{materials.length !== 1 ? 's' : ''} uploaded
                </Text>
            </LinearGradient>

            <ScrollView
                style={styles.scrollView}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh}
                        tintColor={colors.teacher} colors={[colors.teacher]} />
                }
            >
                {materials.length === 0 ? (
                    <View style={styles.emptyContainer}>
                        <Text style={styles.emptyIcon}>📂</Text>
                        <Text style={styles.emptyText}>No study materials yet</Text>
                        <Text style={styles.emptySubtext}>
                            Tap + to upload files or share drive links
                        </Text>
                    </View>
                ) : (
                    materials.map((item) => (
                        <View key={item.id} style={styles.card}>
                            <View style={styles.cardRow}>
                                <Text style={styles.fileIcon}>{getFileIcon(item.file_type)}</Text>
                                <View style={styles.cardContent}>
                                    <Text style={styles.cardTitle}>{item.title}</Text>
                                    {item.description && (
                                        <Text style={styles.cardDescription} numberOfLines={2}>
                                            {item.description}
                                        </Text>
                                    )}
                                    <View style={styles.cardMeta}>
                                        <Text style={styles.metaText}>
                                            {item.file_type?.toUpperCase() || 'FILE'}
                                        </Text>
                                        <Text style={styles.metaDot}>•</Text>
                                        <Text style={styles.metaText}>
                                            {formatDate(item.created_at)}
                                        </Text>
                                    </View>
                                </View>
                                <TouchableOpacity
                                    onPress={() => handleDelete(item.id)}
                                    style={styles.deleteBtn}
                                >
                                    <Text style={styles.deleteBtnText}>🗑️</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    ))
                )}

                <View style={{ height: 100 }} />
            </ScrollView>

            {/* FAB */}
            <TouchableOpacity
                style={styles.fab}
                onPress={() => setModalVisible(true)}
                activeOpacity={0.8}
            >
                <LinearGradient
                    colors={[colors.teacher, colors.teacher + 'CC']}
                    style={styles.fabGradient}
                >
                    <Text style={styles.fabText}>+</Text>
                </LinearGradient>
            </TouchableOpacity>

            {/* Upload Modal */}
            <Modal visible={modalVisible} animationType="slide" transparent>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <ScrollView showsVerticalScrollIndicator={false}>
                            <Text style={styles.modalTitle}>Upload Study Material</Text>

                            {/* Upload Type Toggle */}
                            <View style={styles.toggleRow}>
                                <TouchableOpacity
                                    style={[styles.toggleBtn, uploadType === 'file' && styles.toggleBtnActive]}
                                    onPress={() => setUploadType('file')}
                                >
                                    <Text style={[styles.toggleText, uploadType === 'file' && styles.toggleTextActive]}>
                                        📁 File
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.toggleBtn, uploadType === 'link' && styles.toggleBtnActive]}
                                    onPress={() => setUploadType('link')}
                                >
                                    <Text style={[styles.toggleText, uploadType === 'link' && styles.toggleTextActive]}>
                                        🔗 Drive Link
                                    </Text>
                                </TouchableOpacity>
                            </View>

                            {/* Subject Picker */}
                            <Text style={styles.label}>Subject *</Text>
                            <TouchableOpacity
                                style={styles.pickerButton}
                                onPress={() => setSubjectPickerVisible(true)}
                            >
                                <Text style={[styles.pickerText, !selectedSubject && { color: colors.textMuted }]}>
                                    {selectedSubject ? selectedSubject.name : 'Select a subject…'}
                                </Text>
                                <Text style={styles.pickerArrow}>▼</Text>
                            </TouchableOpacity>

                            {/* Title */}
                            <Text style={styles.label}>Title *</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="e.g. Chapter 3 Notes"
                                placeholderTextColor={colors.textMuted}
                                value={title}
                                onChangeText={setTitle}
                            />

                            {/* Description */}
                            <Text style={styles.label}>Description</Text>
                            <TextInput
                                style={[styles.input, styles.textArea]}
                                placeholder="Optional description..."
                                placeholderTextColor={colors.textMuted}
                                value={description}
                                onChangeText={setDescription}
                                multiline
                                numberOfLines={3}
                            />

                            {/* File or Link */}
                            {uploadType === 'file' ? (
                                <>
                                    <Text style={styles.label}>File *</Text>
                                    <TouchableOpacity style={styles.filePickerBtn} onPress={handlePickFile}>
                                        <Text style={styles.filePickerText}>
                                            {selectedFile ? `📎 ${selectedFile.name}` : '📁 Choose a file…'}
                                        </Text>
                                    </TouchableOpacity>
                                </>
                            ) : (
                                <>
                                    <Text style={styles.label}>Drive / Web Link *</Text>
                                    <TextInput
                                        style={styles.input}
                                        placeholder="https://drive.google.com/..."
                                        placeholderTextColor={colors.textMuted}
                                        value={linkUrl}
                                        onChangeText={setLinkUrl}
                                        keyboardType="url"
                                        autoCapitalize="none"
                                    />
                                </>
                            )}

                            {/* Buttons */}
                            <View style={styles.modalButtons}>
                                <TouchableOpacity
                                    style={styles.cancelBtn}
                                    onPress={() => { setModalVisible(false); resetForm(); }}
                                >
                                    <Text style={styles.cancelBtnText}>Cancel</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.submitBtn, submitting && { opacity: 0.6 }]}
                                    onPress={handleCreate}
                                    disabled={submitting}
                                >
                                    {submitting ? (
                                        <ActivityIndicator size="small" color="#FFF" />
                                    ) : (
                                        <Text style={styles.submitBtnText}>Upload</Text>
                                    )}
                                </TouchableOpacity>
                            </View>
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            {/* Subject Picker Modal */}
            <Modal visible={subjectPickerVisible} transparent animationType="fade">
                <TouchableOpacity
                    style={styles.modalOverlay}
                    activeOpacity={1}
                    onPress={() => setSubjectPickerVisible(false)}
                >
                    <View style={styles.pickerModal}>
                        <Text style={styles.pickerModalTitle}>Select Subject</Text>
                        <FlatList
                            data={subjects}
                            keyExtractor={(item) => item.id.toString()}
                            renderItem={({ item }) => (
                                <TouchableOpacity
                                    style={[
                                        styles.pickerItem,
                                        parseInt(selectedSubjectId) === item.id && styles.pickerItemActive,
                                    ]}
                                    onPress={() => {
                                        setSelectedSubjectId(item.id.toString());
                                        setSubjectPickerVisible(false);
                                    }}
                                >
                                    <Text style={styles.pickerItemText}>{item.name}</Text>
                                    <Text style={styles.pickerItemMeta}>
                                        {item.study_year} {item.section ? `• ${item.section}` : ''}
                                    </Text>
                                </TouchableOpacity>
                            )}
                            ListEmptyComponent={
                                <Text style={styles.emptySubtext}>No subjects assigned to you.</Text>
                            }
                        />
                    </View>
                </TouchableOpacity>
            </Modal>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background },

    header: {
        paddingHorizontal: spacing.lg,
        paddingTop: spacing.lg,
        paddingBottom: spacing.md,
    },
    headerTitle: { color: '#FFF', fontSize: 26, fontWeight: '800', marginBottom: 4 },
    headerSubtitle: { color: colors.textSecondary, fontSize: 14 },

    scrollView: { flex: 1, paddingHorizontal: spacing.md },

    // Empty state
    emptyContainer: { alignItems: 'center', paddingTop: 80 },
    emptyIcon: { fontSize: 64, marginBottom: spacing.md },
    emptyText: { color: '#FFF', fontSize: 18, fontWeight: '700', marginBottom: 4 },
    emptySubtext: { color: colors.textMuted, fontSize: 14, textAlign: 'center' },

    // Card styles
    card: {
        backgroundColor: colors.surface,
        borderRadius: borderRadius.lg,
        padding: spacing.md,
        marginBottom: spacing.sm,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.06)',
    },
    cardRow: { flexDirection: 'row', alignItems: 'center' },
    fileIcon: { fontSize: 32, marginRight: spacing.md },
    cardContent: { flex: 1 },
    cardTitle: { color: '#FFF', fontSize: 16, fontWeight: '700', marginBottom: 2 },
    cardDescription: { color: colors.textSecondary, fontSize: 13, marginBottom: 4 },
    cardMeta: { flexDirection: 'row', alignItems: 'center' },
    metaText: { color: colors.textMuted, fontSize: 11 },
    metaDot: { color: colors.textMuted, marginHorizontal: 6 },

    deleteBtn: { padding: 8 },
    deleteBtnText: { fontSize: 18 },

    // FAB
    fab: { position: 'absolute', bottom: 24, right: 24 },
    fabGradient: {
        width: 56, height: 56, borderRadius: 28,
        justifyContent: 'center', alignItems: 'center',
        ...shadows.lg,
    },
    fabText: { color: '#FFF', fontSize: 28, fontWeight: '300', marginTop: -2 },

    // Modal
    modalOverlay: {
        flex: 1, backgroundColor: 'rgba(0,0,0,0.7)',
        justifyContent: 'flex-end',
    },
    modalContent: {
        backgroundColor: colors.surface,
        borderTopLeftRadius: 24, borderTopRightRadius: 24,
        padding: spacing.lg,
        maxHeight: '85%',
    },
    modalTitle: { color: '#FFF', fontSize: 22, fontWeight: '800', marginBottom: spacing.lg, textAlign: 'center' },

    // Toggle
    toggleRow: {
        flexDirection: 'row', marginBottom: spacing.lg,
        backgroundColor: colors.background, borderRadius: borderRadius.md,
        padding: 4,
    },
    toggleBtn: {
        flex: 1, paddingVertical: 10, borderRadius: borderRadius.sm,
        alignItems: 'center',
    },
    toggleBtnActive: { backgroundColor: colors.teacher + '30' },
    toggleText: { color: colors.textMuted, fontSize: 14, fontWeight: '600' },
    toggleTextActive: { color: colors.teacher },

    // Form
    label: { color: colors.textSecondary, fontSize: 13, fontWeight: '600', marginBottom: 6, marginTop: spacing.sm },
    input: {
        backgroundColor: colors.background,
        borderRadius: borderRadius.md,
        paddingHorizontal: spacing.md,
        paddingVertical: 12,
        color: '#FFF',
        fontSize: 15,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.08)',
    },
    textArea: { minHeight: 80, textAlignVertical: 'top' },

    pickerButton: {
        backgroundColor: colors.background,
        borderRadius: borderRadius.md,
        paddingHorizontal: spacing.md,
        paddingVertical: 14,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.08)',
    },
    pickerText: { color: '#FFF', fontSize: 15 },
    pickerArrow: { color: colors.textMuted, fontSize: 12 },

    filePickerBtn: {
        backgroundColor: colors.background,
        borderRadius: borderRadius.md,
        paddingHorizontal: spacing.md,
        paddingVertical: 14,
        borderWidth: 1,
        borderColor: colors.teacher + '40',
        borderStyle: 'dashed',
        alignItems: 'center',
    },
    filePickerText: { color: colors.teacher, fontSize: 14, fontWeight: '600' },

    modalButtons: { flexDirection: 'row', marginTop: spacing.lg, gap: spacing.sm },
    cancelBtn: {
        flex: 1, paddingVertical: 14,
        borderRadius: borderRadius.md,
        alignItems: 'center',
        backgroundColor: 'rgba(255,255,255,0.06)',
    },
    cancelBtnText: { color: colors.textSecondary, fontSize: 15, fontWeight: '600' },
    submitBtn: {
        flex: 1, paddingVertical: 14,
        borderRadius: borderRadius.md,
        alignItems: 'center',
        backgroundColor: colors.teacher,
    },
    submitBtnText: { color: '#FFF', fontSize: 15, fontWeight: '700' },

    // Picker Modal
    pickerModal: {
        backgroundColor: colors.surface,
        borderRadius: 16,
        marginHorizontal: spacing.lg,
        marginTop: 'auto',
        marginBottom: 'auto',
        maxHeight: '60%',
        padding: spacing.lg,
    },
    pickerModalTitle: { color: '#FFF', fontSize: 18, fontWeight: '700', marginBottom: spacing.md, textAlign: 'center' },
    pickerItem: {
        paddingVertical: 14,
        paddingHorizontal: spacing.md,
        borderRadius: borderRadius.md,
        marginBottom: 4,
    },
    pickerItemActive: { backgroundColor: colors.teacher + '20' },
    pickerItemText: { color: '#FFF', fontSize: 15, fontWeight: '600' },
    pickerItemMeta: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
});

export default StudyMaterialScreen;
