import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TextInput,
    TouchableOpacity,
    StatusBar,
    SafeAreaView,
    Modal,
    Alert,
    ActivityIndicator,
    Image,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import { getBranches, registerStudentAdmin } from '../../services/api';

const YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year'];
const SECTIONS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

const RegisterStudentScreen = ({ navigation }) => {
    const [loading, setLoading] = useState(false);
    const [branches, setBranches] = useState([]);
    const [photo, setPhoto] = useState(null);

    // Form fields
    const [name, setName] = useState('');
    const [collegeId, setCollegeId] = useState('');
    const [email, setEmail] = useState('');
    const [phone, setPhone] = useState('');
    const [selectedBranch, setSelectedBranch] = useState(null);
    const [selectedYear, setSelectedYear] = useState(null);
    const [selectedSection, setSelectedSection] = useState(null);

    // Modals
    const [branchModalVisible, setBranchModalVisible] = useState(false);
    const [yearModalVisible, setYearModalVisible] = useState(false);
    const [sectionModalVisible, setSectionModalVisible] = useState(false);

    useEffect(() => {
        loadBranches();
    }, []);

    const loadBranches = async () => {
        try {
            const response = await getBranches();
            setBranches(response.branches || []);
        } catch (error) {
            console.error('Error loading branches:', error);
        }
    };

    const pickImage = async () => {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== 'granted') {
            Alert.alert('Permission needed', 'Camera permission is required to take photos');
            return;
        }

        const result = await ImagePicker.launchCameraAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.8,
        });

        if (!result.canceled) {
            setPhoto(result.assets[0].uri);
        }
    };

    const pickFromGallery = async () => {
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.8,
        });

        if (!result.canceled) {
            setPhoto(result.assets[0].uri);
        }
    };

    const handleRegister = async () => {
        // Validation
        if (!name.trim()) {
            Alert.alert('Error', 'Please enter student name');
            return;
        }
        if (!collegeId.trim()) {
            Alert.alert('Error', 'Please enter college ID');
            return;
        }
        if (!selectedBranch) {
            Alert.alert('Error', 'Please select a branch');
            return;
        }
        if (!selectedYear) {
            Alert.alert('Error', 'Please select a year');
            return;
        }
        if (!selectedSection) {
            Alert.alert('Error', 'Please select a section');
            return;
        }
        if (!photo) {
            Alert.alert('Error', 'Please capture student photo for face recognition');
            return;
        }

        setLoading(true);
        try {
            // Call real API
            const response = await registerStudentAdmin({
                name: name.trim(),
                collegeId: collegeId.trim().toUpperCase(),
                branchId: selectedBranch.id,
                year: selectedYear,
                section: selectedSection,
                email: email.trim() || null,
                phone: phone.trim() || null,
                photoUri: photo,
            });

            Alert.alert(
                '✅ Student Registered!',
                `${name}\n${collegeId}\n${selectedBranch.name} - ${selectedYear} - Section ${selectedSection}`,
                [
                    {
                        text: 'Register Another',
                        onPress: () => {
                            setName('');
                            setCollegeId('');
                            setEmail('');
                            setPhone('');
                            setPhoto(null);
                            // Keep branch/year/section for bulk registration
                        }
                    },
                    {
                        text: 'Done',
                        onPress: () => navigation.goBack()
                    }
                ]
            );
        } catch (error) {
            console.error('Registration error:', error);
            const message = error.response?.data?.detail || 'Failed to register student';
            Alert.alert('Error', message);
        } finally {
            setLoading(false);
        }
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
                    <Text style={styles.title}>📝 Register Student</Text>
                    <Text style={styles.subtitle}>Add new student to the system</Text>
                </View>

                {/* Photo Section */}
                <View style={styles.photoSection}>
                    <TouchableOpacity style={styles.photoContainer} onPress={pickImage}>
                        {photo ? (
                            <Image source={{ uri: photo }} style={styles.photo} />
                        ) : (
                            <View style={styles.photoPlaceholder}>
                                <Text style={styles.photoIcon}>📷</Text>
                                <Text style={styles.photoText}>Tap to capture</Text>
                            </View>
                        )}
                    </TouchableOpacity>
                    <View style={styles.photoButtons}>
                        <TouchableOpacity style={styles.photoBtn} onPress={pickImage}>
                            <Text style={styles.photoBtnText}>📸 Camera</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.photoBtn} onPress={pickFromGallery}>
                            <Text style={styles.photoBtnText}>🖼️ Gallery</Text>
                        </TouchableOpacity>
                    </View>
                    <Text style={styles.photoHint}>Photo is required for face recognition attendance</Text>
                </View>

                {/* Form */}
                <View style={styles.form}>
                    {/* Name */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Full Name *</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="Enter student's full name"
                            placeholderTextColor={colors.textMuted}
                            value={name}
                            onChangeText={setName}
                        />
                    </View>

                    {/* College ID */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>College ID *</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="e.g., 24CSE001"
                            placeholderTextColor={colors.textMuted}
                            value={collegeId}
                            onChangeText={setCollegeId}
                            autoCapitalize="characters"
                        />
                    </View>

                    {/* Branch Selector */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Branch *</Text>
                        <TouchableOpacity
                            style={styles.selector}
                            onPress={() => setBranchModalVisible(true)}
                        >
                            <Text style={selectedBranch ? styles.selectorText : styles.selectorPlaceholder}>
                                {selectedBranch ? selectedBranch.name : 'Select Branch'}
                            </Text>
                            <Text style={styles.selectorArrow}>▼</Text>
                        </TouchableOpacity>
                    </View>

                    {/* Year Selector */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Year *</Text>
                        <TouchableOpacity
                            style={styles.selector}
                            onPress={() => setYearModalVisible(true)}
                        >
                            <Text style={selectedYear ? styles.selectorText : styles.selectorPlaceholder}>
                                {selectedYear || 'Select Year'}
                            </Text>
                            <Text style={styles.selectorArrow}>▼</Text>
                        </TouchableOpacity>
                    </View>

                    {/* Section Selector */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Section *</Text>
                        <TouchableOpacity
                            style={styles.selector}
                            onPress={() => setSectionModalVisible(true)}
                        >
                            <Text style={selectedSection ? styles.selectorText : styles.selectorPlaceholder}>
                                {selectedSection ? `Section ${selectedSection}` : 'Select Section'}
                            </Text>
                            <Text style={styles.selectorArrow}>▼</Text>
                        </TouchableOpacity>
                    </View>

                    {/* Email (Optional) */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Email (Optional)</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="student@college.edu"
                            placeholderTextColor={colors.textMuted}
                            value={email}
                            onChangeText={setEmail}
                            keyboardType="email-address"
                            autoCapitalize="none"
                        />
                    </View>

                    {/* Phone (Optional) */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Phone (Optional)</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="9876543210"
                            placeholderTextColor={colors.textMuted}
                            value={phone}
                            onChangeText={setPhone}
                            keyboardType="phone-pad"
                            maxLength={10}
                        />
                    </View>
                </View>

                {/* Preview Card */}
                {selectedBranch && selectedYear && selectedSection && (
                    <View style={styles.previewCard}>
                        <Text style={styles.previewTitle}>📋 Registration Preview</Text>
                        <Text style={styles.previewText}>
                            {selectedBranch.code} → {selectedYear} → Section {selectedSection}
                        </Text>
                    </View>
                )}

                {/* Register Button */}
                <TouchableOpacity
                    style={[styles.registerButton, loading && styles.registerButtonDisabled]}
                    onPress={handleRegister}
                    disabled={loading}
                >
                    {loading ? (
                        <ActivityIndicator color="#000" />
                    ) : (
                        <Text style={styles.registerButtonText}>✅ Register Student</Text>
                    )}
                </TouchableOpacity>

                <View style={styles.footer} />
            </ScrollView>

            {/* Branch Modal */}
            <Modal visible={branchModalVisible} transparent animationType="slide">
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>Select Branch</Text>
                        <ScrollView style={styles.modalList}>
                            {branches.length === 0 ? (
                                <Text style={styles.emptyText}>No branches found. Add branches first.</Text>
                            ) : (
                                branches.map((branch) => (
                                    <TouchableOpacity
                                        key={branch.id}
                                        style={styles.modalItem}
                                        onPress={() => {
                                            setSelectedBranch(branch);
                                            setBranchModalVisible(false);
                                        }}
                                    >
                                        <View style={styles.modalItemBadge}>
                                            <Text style={styles.modalItemCode}>{branch.code}</Text>
                                        </View>
                                        <Text style={styles.modalItemText}>{branch.name}</Text>
                                    </TouchableOpacity>
                                ))
                            )}
                        </ScrollView>
                        <TouchableOpacity
                            style={styles.modalClose}
                            onPress={() => setBranchModalVisible(false)}
                        >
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
                                    style={[
                                        styles.yearOption,
                                        selectedYear === year && styles.yearOptionSelected
                                    ]}
                                    onPress={() => {
                                        setSelectedYear(year);
                                        setYearModalVisible(false);
                                    }}
                                >
                                    <Text style={styles.yearOptionText}>{year}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                        <TouchableOpacity
                            style={styles.modalClose}
                            onPress={() => setYearModalVisible(false)}
                        >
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
                        <View style={styles.sectionGrid}>
                            {SECTIONS.map((section) => (
                                <TouchableOpacity
                                    key={section}
                                    style={[
                                        styles.sectionOption,
                                        selectedSection === section && styles.sectionOptionSelected
                                    ]}
                                    onPress={() => {
                                        setSelectedSection(section);
                                        setSectionModalVisible(false);
                                    }}
                                >
                                    <Text style={styles.sectionOptionText}>{section}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                        <TouchableOpacity
                            style={styles.modalClose}
                            onPress={() => setSectionModalVisible(false)}
                        >
                            <Text style={styles.modalCloseText}>Cancel</Text>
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
    photoSection: {
        alignItems: 'center',
        paddingHorizontal: spacing.lg,
        marginBottom: spacing.lg,
    },
    photoContainer: {
        width: 150,
        height: 150,
        borderRadius: 75,
        overflow: 'hidden',
        backgroundColor: colors.card,
        ...shadows.md,
    },
    photo: {
        width: '100%',
        height: '100%',
    },
    photoPlaceholder: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    photoIcon: {
        fontSize: 40,
        marginBottom: spacing.sm,
    },
    photoText: {
        ...typography.bodySmall,
        color: colors.textMuted,
    },
    photoButtons: {
        flexDirection: 'row',
        gap: spacing.md,
        marginTop: spacing.md,
    },
    photoBtn: {
        backgroundColor: colors.surface,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderRadius: borderRadius.md,
    },
    photoBtnText: {
        color: colors.text,
        fontSize: 14,
    },
    photoHint: {
        ...typography.caption,
        color: colors.textMuted,
        marginTop: spacing.sm,
        textAlign: 'center',
    },
    form: {
        paddingHorizontal: spacing.lg,
    },
    inputGroup: {
        marginBottom: spacing.md,
    },
    label: {
        ...typography.bodySmall,
        color: colors.textSecondary,
        marginBottom: spacing.sm,
    },
    input: {
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.md,
        fontSize: 16,
        color: colors.text,
    },
    selector: {
        backgroundColor: colors.card,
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
    previewCard: {
        marginHorizontal: spacing.lg,
        marginTop: spacing.md,
        backgroundColor: colors.primary,
        borderRadius: borderRadius.md,
        padding: spacing.md,
    },
    previewTitle: {
        ...typography.bodySmall,
        color: 'rgba(255,255,255,0.8)',
        marginBottom: 4,
    },
    previewText: {
        ...typography.body,
        color: '#FFFFFF',
        fontWeight: '600',
    },
    registerButton: {
        marginHorizontal: spacing.lg,
        marginTop: spacing.xl,
        backgroundColor: colors.admin,
        borderRadius: borderRadius.md,
        paddingVertical: spacing.md,
        alignItems: 'center',
        ...shadows.md,
    },
    registerButtonDisabled: {
        opacity: 0.7,
    },
    registerButtonText: {
        color: '#000',
        fontSize: 18,
        fontWeight: '700',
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
    modalItem: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: spacing.md,
        backgroundColor: colors.surface,
        borderRadius: borderRadius.md,
        marginBottom: spacing.sm,
    },
    modalItemBadge: {
        backgroundColor: colors.primary,
        paddingHorizontal: spacing.sm,
        paddingVertical: 4,
        borderRadius: borderRadius.sm,
        marginRight: spacing.md,
    },
    modalItemCode: {
        color: '#FFFFFF',
        fontWeight: '700',
        fontSize: 12,
    },
    modalItemText: {
        ...typography.body,
        color: colors.text,
    },
    emptyText: {
        ...typography.body,
        color: colors.textMuted,
        textAlign: 'center',
        padding: spacing.lg,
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
});

export default RegisterStudentScreen;
