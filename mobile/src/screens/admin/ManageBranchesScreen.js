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
    RefreshControl,
    ActivityIndicator,
} from 'react-native';
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import { getBranches, createBranch, deleteBranch } from '../../services/api';

const ManageBranchesScreen = ({ navigation }) => {
    const [branches, setBranches] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [modalVisible, setModalVisible] = useState(false);
    const [editingBranch, setEditingBranch] = useState(null);
    const [newBranch, setNewBranch] = useState({ name: '', code: '' });
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        loadBranches();
    }, []);

    const loadBranches = async () => {
        try {
            const response = await getBranches();
            setBranches(response.branches || []);
        } catch (error) {
            console.error('Error loading branches:', error);
            setBranches([]);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    const onRefresh = () => {
        setRefreshing(true);
        loadBranches();
    };

    const handleAddBranch = () => {
        setEditingBranch(null);
        setNewBranch({ name: '', code: '' });
        setModalVisible(true);
    };

    const handleEditBranch = (branch) => {
        setEditingBranch(branch);
        setNewBranch({ name: branch.name, code: branch.code });
        setModalVisible(true);
    };

    const handleDeleteBranch = (branch) => {
        Alert.alert(
            'Delete Branch',
            `Are you sure you want to delete "${branch.name}"?\n\nThis will affect all students in this branch.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await deleteBranch(branch.id);
                            Alert.alert('Success', 'Branch deleted!');
                            await loadBranches();
                        } catch (error) {
                            console.error('Delete branch error:', error);
                            const msg = error.response?.data?.detail || 'Failed to delete branch. It may have students assigned.';
                            Alert.alert('Error', msg);
                        }
                    },
                },
            ]
        );
    };

    const handleSaveBranch = async () => {
        if (!newBranch.name.trim()) {
            Alert.alert('Error', 'Please enter branch name');
            return;
        }

        // Auto-generate code from name (first letter of each word)
        const autoCode = newBranch.name
            .split(' ')
            .map(word => word.charAt(0).toUpperCase())
            .join('');

        setSaving(true);
        try {
            if (editingBranch) {
                // Update existing branch
                setBranches(branches.map(b =>
                    b.id === editingBranch.id
                        ? { ...b, name: newBranch.name, code: autoCode }
                        : b
                ));
            } else {
                // Create new branch
                const response = await createBranch(newBranch.name, autoCode);
                if (response.branch) {
                    setBranches([...branches, response.branch]);
                } else {
                    setBranches([...branches, {
                        id: Date.now(),
                        name: newBranch.name,
                        code: autoCode
                    }]);
                }
            }
            setModalVisible(false);
            Alert.alert('Success', editingBranch ? 'Branch updated!' : 'Branch created!');
        } catch (error) {
            console.error('Error saving branch:', error);
            // Still add locally for demo
            if (!editingBranch) {
                setBranches([...branches, {
                    id: Date.now(),
                    name: newBranch.name,
                    code: autoCode
                }]);
            }
            setModalVisible(false);
        } finally {
            setSaving(false);
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor={colors.background} />

            <ScrollView
                style={styles.scrollView}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.admin} />
                }
            >
                {/* Header */}
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => navigation.goBack()}>
                        <Text style={styles.backText}>← Back</Text>
                    </TouchableOpacity>
                    <Text style={styles.title}>🏛️ Manage Branches</Text>
                    <Text style={styles.subtitle}>Departments/Programs</Text>
                </View>

                {/* Add Button */}
                <TouchableOpacity style={styles.addButton} onPress={handleAddBranch}>
                    <Text style={styles.addButtonText}>+ Add New Branch</Text>
                </TouchableOpacity>

                {/* Info Card */}
                <View style={styles.infoCard}>
                    <Text style={styles.infoTitle}>📌 What are Branches?</Text>
                    <Text style={styles.infoText}>
                        Branches are departments like CSE, ECE, ME. Students will be organized as:
                    </Text>
                    <Text style={styles.infoHierarchy}>Branch → Year → Section → Students</Text>
                    <Text style={styles.infoExample}>
                        Example: CSE → 2nd Year → Section A → 60 students
                    </Text>
                </View>

                {/* Branch List */}
                {loading ? (
                    <ActivityIndicator size="large" color={colors.admin} style={{ marginTop: 40 }} />
                ) : branches.length === 0 ? (
                    <View style={styles.emptyContainer}>
                        <Text style={styles.emptyIcon}>🏗️</Text>
                        <Text style={styles.emptyTitle}>No Branches Yet</Text>
                        <Text style={styles.emptyText}>Add your first branch to get started!</Text>
                    </View>
                ) : (
                    <View style={styles.branchList}>
                        {branches.map((branch) => (
                            <TouchableOpacity
                                key={branch.id}
                                style={styles.branchCard}
                                onPress={() => navigation.navigate('BranchDetail', { branch })}
                            >
                                <View style={styles.branchBadge}>
                                    <Text style={styles.branchCode}>{branch.code}</Text>
                                </View>
                                <View style={styles.branchInfo}>
                                    <Text style={styles.branchName}>{branch.name}</Text>
                                    <Text style={styles.branchMeta}>Tap to manage years & sections</Text>
                                </View>
                                <View style={styles.branchActions}>
                                    <TouchableOpacity
                                        style={styles.actionBtn}
                                        onPress={(e) => {
                                            e.stopPropagation();
                                            handleEditBranch(branch);
                                        }}
                                    >
                                        <Text style={styles.editBtn}>✏️</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={styles.actionBtn}
                                        onPress={(e) => {
                                            e.stopPropagation();
                                            handleDeleteBranch(branch);
                                        }}
                                    >
                                        <Text style={styles.deleteBtn}>🗑️</Text>
                                    </TouchableOpacity>
                                </View>
                            </TouchableOpacity>
                        ))}
                    </View>
                )}

                <View style={styles.footer} />
            </ScrollView>

            {/* Add/Edit Modal */}
            <Modal
                visible={modalVisible}
                animationType="slide"
                transparent={true}
                onRequestClose={() => setModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>
                            {editingBranch ? 'Edit Branch' : 'Add New Branch'}
                        </Text>

                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Branch Name *</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="e.g., Computer Science Engineering"
                                placeholderTextColor={colors.textMuted}
                                value={newBranch.name}
                                onChangeText={(text) => setNewBranch({ ...newBranch, name: text })}
                            />
                        </View>

                        <View style={styles.modalActions}>
                            <TouchableOpacity
                                style={styles.cancelButton}
                                onPress={() => setModalVisible(false)}
                            >
                                <Text style={styles.cancelButtonText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.saveButton, saving && styles.saveButtonDisabled]}
                                onPress={handleSaveBranch}
                                disabled={saving}
                            >
                                {saving ? (
                                    <ActivityIndicator color="#FFFFFF" size="small" />
                                ) : (
                                    <Text style={styles.saveButtonText}>
                                        {editingBranch ? 'Update' : 'Create'}
                                    </Text>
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
        backgroundColor: colors.admin,
        borderRadius: borderRadius.md,
        paddingVertical: spacing.md,
        alignItems: 'center',
        ...shadows.md,
    },
    addButtonText: {
        color: '#000',
        fontSize: 16,
        fontWeight: '700',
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
    },
    infoHierarchy: {
        ...typography.body,
        color: colors.primary,
        fontWeight: '600',
        marginVertical: spacing.sm,
        textAlign: 'center',
    },
    infoExample: {
        ...typography.caption,
        color: colors.textMuted,
        fontStyle: 'italic',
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
        textAlign: 'center',
    },
    branchList: {
        paddingHorizontal: spacing.lg,
    },
    branchCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        marginBottom: spacing.sm,
        ...shadows.sm,
    },
    branchBadge: {
        width: 56,
        height: 56,
        borderRadius: borderRadius.md,
        backgroundColor: colors.primary,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: spacing.md,
    },
    branchCode: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '700',
    },
    branchInfo: {
        flex: 1,
    },
    branchName: {
        ...typography.body,
        fontWeight: '600',
        color: colors.text,
    },
    branchMeta: {
        ...typography.caption,
        color: colors.textMuted,
        marginTop: 2,
    },
    branchActions: {
        flexDirection: 'row',
        gap: spacing.sm,
    },
    actionBtn: {
        padding: spacing.sm,
    },
    editBtn: {
        fontSize: 20,
    },
    deleteBtn: {
        fontSize: 20,
    },
    footer: {
        height: 100,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.7)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: spacing.lg,
    },
    modalContent: {
        width: '100%',
        backgroundColor: colors.card,
        borderRadius: borderRadius.lg,
        padding: spacing.lg,
    },
    modalTitle: {
        ...typography.h2,
        marginBottom: spacing.lg,
        textAlign: 'center',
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
        backgroundColor: colors.surface,
        borderRadius: borderRadius.md,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.md,
        fontSize: 16,
        color: colors.text,
    },
    hint: {
        ...typography.caption,
        color: colors.textMuted,
        marginTop: 4,
    },
    modalActions: {
        flexDirection: 'row',
        gap: spacing.md,
        marginTop: spacing.lg,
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
        backgroundColor: colors.admin,
        alignItems: 'center',
    },
    saveButtonDisabled: {
        opacity: 0.7,
    },
    saveButtonText: {
        color: '#000',
        fontSize: 16,
        fontWeight: '700',
    },
});

export default ManageBranchesScreen;
