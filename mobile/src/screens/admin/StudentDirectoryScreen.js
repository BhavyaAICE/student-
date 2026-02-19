import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TextInput,
    TouchableOpacity,
    StatusBar,
    SafeAreaView,
    RefreshControl,
    ActivityIndicator,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import { getStudents, getBranches } from '../../services/api';

const YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year'];

const StudentDirectoryScreen = ({ navigation }) => {
    const [students, setStudents] = useState([]);
    const [branches, setBranches] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');

    // Filters
    const [selectedBranch, setSelectedBranch] = useState(null);
    const [selectedYear, setSelectedYear] = useState(null);

    useFocusEffect(
        useCallback(() => {
            loadData();
        }, [])
    );

    const loadData = async () => {
        try {
            const [studentsRes, branchesRes] = await Promise.all([
                getStudents(),
                getBranches()
            ]);
            setStudents(studentsRes.students || []);
            setBranches(branchesRes.branches || []);
        } catch (error) {
            console.error('Error loading data:', error);
            setStudents([]);
            setBranches([]);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    const onRefresh = () => {
        setRefreshing(true);
        loadData();
    };

    const filteredStudents = students.filter(student => {
        // Search filter
        if (searchQuery) {
            const query = searchQuery.toLowerCase();
            if (!student.name.toLowerCase().includes(query) &&
                !student.college_id.toLowerCase().includes(query)) {
                return false;
            }
        }
        // Branch filter
        if (selectedBranch && student.branch_id !== selectedBranch.id) {
            return false;
        }
        // Year filter
        if (selectedYear && student.year !== selectedYear) {
            return false;
        }
        return true;
    });

    const groupedStudents = {};
    filteredStudents.forEach(student => {
        const key = `${student.branch_name || 'Unknown'} - ${student.year} - Section ${student.section}`;
        if (!groupedStudents[key]) {
            groupedStudents[key] = [];
        }
        groupedStudents[key].push(student);
    });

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
                    <Text style={styles.title}>🎓 Student Directory</Text>
                    <Text style={styles.subtitle}>{students.length} students registered</Text>
                </View>

                {/* Search */}
                <View style={styles.searchContainer}>
                    <TextInput
                        style={styles.searchInput}
                        placeholder="Search by name or college ID..."
                        placeholderTextColor={colors.textMuted}
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                    />
                </View>

                {/* Filter Chips */}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filtersContainer}>
                    <TouchableOpacity
                        style={[styles.filterChip, !selectedBranch && styles.filterChipActive]}
                        onPress={() => setSelectedBranch(null)}
                    >
                        <Text style={[styles.filterText, !selectedBranch && styles.filterTextActive]}>
                            All Branches
                        </Text>
                    </TouchableOpacity>
                    {branches.map(branch => (
                        <TouchableOpacity
                            key={branch.id}
                            style={[styles.filterChip, selectedBranch?.id === branch.id && styles.filterChipActive]}
                            onPress={() => setSelectedBranch(selectedBranch?.id === branch.id ? null : branch)}
                        >
                            <Text style={[styles.filterText, selectedBranch?.id === branch.id && styles.filterTextActive]}>
                                {branch.code}
                            </Text>
                        </TouchableOpacity>
                    ))}
                </ScrollView>

                {/* Year Filter */}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filtersContainer}>
                    <TouchableOpacity
                        style={[styles.filterChip, !selectedYear && styles.filterChipActive]}
                        onPress={() => setSelectedYear(null)}
                    >
                        <Text style={[styles.filterText, !selectedYear && styles.filterTextActive]}>
                            All Years
                        </Text>
                    </TouchableOpacity>
                    {YEARS.map(year => (
                        <TouchableOpacity
                            key={year}
                            style={[styles.filterChip, selectedYear === year && styles.filterChipActive]}
                            onPress={() => setSelectedYear(selectedYear === year ? null : year)}
                        >
                            <Text style={[styles.filterText, selectedYear === year && styles.filterTextActive]}>
                                {year}
                            </Text>
                        </TouchableOpacity>
                    ))}
                </ScrollView>

                {/* Results Count */}
                <View style={styles.resultsInfo}>
                    <Text style={styles.resultsText}>
                        Showing {filteredStudents.length} of {students.length} students
                    </Text>
                </View>

                {/* Student List */}
                {filteredStudents.length === 0 ? (
                    <View style={styles.emptyContainer}>
                        <Text style={styles.emptyIcon}>📭</Text>
                        <Text style={styles.emptyTitle}>No Students Found</Text>
                        <Text style={styles.emptyText}>
                            {students.length === 0
                                ? 'No students registered yet.\nBatch Admins can register students.'
                                : 'Try changing your search or filters.'
                            }
                        </Text>
                    </View>
                ) : (
                    Object.keys(groupedStudents).map(group => (
                        <View key={group} style={styles.groupContainer}>
                            <Text style={styles.groupTitle}>{group}</Text>
                            {groupedStudents[group].map(student => (
                                <View key={student.id} style={styles.studentCard}>
                                    <View style={styles.studentAvatar}>
                                        <Text style={styles.avatarText}>
                                            {student.name.charAt(0).toUpperCase()}
                                        </Text>
                                    </View>
                                    <View style={styles.studentInfo}>
                                        <Text style={styles.studentName}>{student.name}</Text>
                                        <Text style={styles.studentId}>{student.college_id}</Text>
                                    </View>
                                </View>
                            ))}
                        </View>
                    ))
                )}

                {/* Info Card */}
                <View style={styles.infoCard}>
                    <Text style={styles.infoTitle}>ℹ️ Note</Text>
                    <Text style={styles.infoText}>
                        Student registration is done by Batch Admins (assigned teachers) for their respective sections.
                    </Text>
                </View>

                <View style={styles.footer} />
            </ScrollView>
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
    searchContainer: {
        paddingHorizontal: spacing.lg,
        marginBottom: spacing.md,
    },
    searchInput: {
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.md,
        fontSize: 16,
        color: colors.text,
    },
    filtersContainer: {
        paddingHorizontal: spacing.lg,
        marginBottom: spacing.sm,
    },
    filterChip: {
        backgroundColor: colors.surface,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderRadius: borderRadius.full,
        marginRight: spacing.sm,
    },
    filterChipActive: {
        backgroundColor: colors.primary,
    },
    filterText: {
        color: colors.textSecondary,
        fontSize: 14,
    },
    filterTextActive: {
        color: '#FFFFFF',
        fontWeight: '600',
    },
    resultsInfo: {
        paddingHorizontal: spacing.lg,
        marginBottom: spacing.md,
    },
    resultsText: {
        ...typography.caption,
        color: colors.textMuted,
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
    groupContainer: {
        paddingHorizontal: spacing.lg,
        marginBottom: spacing.lg,
    },
    groupTitle: {
        ...typography.bodySmall,
        color: colors.primary,
        fontWeight: '600',
        marginBottom: spacing.sm,
    },
    studentCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        marginBottom: spacing.sm,
        ...shadows.sm,
    },
    studentAvatar: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: colors.student,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: spacing.md,
    },
    avatarText: {
        color: '#FFFFFF',
        fontSize: 18,
        fontWeight: '700',
    },
    studentInfo: {
        flex: 1,
    },
    studentName: {
        ...typography.body,
        color: colors.text,
        fontWeight: '600',
    },
    studentId: {
        ...typography.caption,
        color: colors.textMuted,
        marginTop: 2,
    },
    infoCard: {
        margin: spacing.lg,
        backgroundColor: colors.surface,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        borderLeftWidth: 4,
        borderLeftColor: colors.primary,
    },
    infoTitle: {
        ...typography.bodySmall,
        color: colors.textSecondary,
        marginBottom: 4,
    },
    infoText: {
        ...typography.caption,
        color: colors.textMuted,
    },
    footer: {
        height: 100,
    },
});

export default StudentDirectoryScreen;
