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
    ActivityIndicator,
    Alert,
} from 'react-native';
import { Picker } from '@react-native-picker/picker'; // Keep for Exam Type
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import { getStudentsForMarks, submitMarks, getTeacherSession } from '../../services/api';

const MarksEntryDetailScreen = ({ route, navigation }) => {
    // Parms from selection screen
    const { subjectId, subjectName, year, section, branch } = route.params;

    const [loading, setLoading] = useState(false);

    // Selections
    const [selectedExamType, setSelectedExamType] = useState('mid1');
    const [maxMarks, setMaxMarks] = useState('30');
    const [isEditing, setIsEditing] = useState(true); // Default to editing unless marks loaded

    // Marks Data
    const [students, setStudents] = useState([]);
    const [marks, setMarks] = useState({});

    // Fetch Students immediately on load
    useEffect(() => {
        fetchStudents();
    }, [selectedExamType]); // Re-fetch when exam type changes

    const fetchStudents = async () => {
        setLoading(true);
        try {
            console.log(`Fetching students for subject=${subjectId}, year=${year}, sec=${section}, type=${selectedExamType}`);
            const session = await getTeacherSession();
            const data = await getStudentsForMarks(session.token, subjectId, year, section, selectedExamType);

            console.log('Fetch response:', data ? `Status: ${data.status}, Count: ${data.students?.length}` : 'No data');

            if (data && data.students) {
                setStudents(data.students);

                // Map existing marks
                const markMap = {};
                data.students.forEach(s => {
                    markMap[s.id] = s.marks !== null && s.marks !== "" ? String(s.marks) : "";
                });
                setMarks(markMap);
            } else {
                setStudents([]);
                setMarks({});
            }

        } catch (error) {
            console.error('Fetch students error:', error);
            Alert.alert('Error', 'Failed to fetch student list.');
        } finally {
            setLoading(false);
        }
    };

    const updateMarks = (studentId, value) => {
        const numValue = parseFloat(value);
        if (value === '' || (!isNaN(numValue) && numValue >= 0 && numValue <= parseFloat(maxMarks))) {
            setMarks(prev => ({ ...prev, [studentId]: value }));
        }
    };

    const handleSubmit = () => {
        Alert.alert(
            'Confirm Submission',
            `Submit ${selectedExamType.toUpperCase()} marks for ${students.length} students?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Submit',
                    onPress: async () => {
                        try {
                            setLoading(true);
                            const session = await getTeacherSession();

                            const payload = {
                                subject_id: parseInt(subjectId),
                                exam_type: selectedExamType,
                                study_year: year,
                                section: section || '',
                                max_marks: parseFloat(maxMarks),
                                marks: Object.entries(marks)
                                    .filter(([sid, score]) => score !== "" && score !== null)
                                    .map(([sid, score]) => ({
                                        student_id: parseInt(sid),
                                        marks: parseFloat(score)
                                    }))
                            };

                            await submitMarks(session.token, payload);
                            Alert.alert('Success', 'Marks submitted successfully!');
                            navigation.goBack();
                        } catch (error) {
                            Alert.alert('Error', 'Failed to submit marks.');
                        } finally {
                            setLoading(false);
                        }
                    },
                },
            ]
        );
    };

    const getAverageMarks = () => {
        const validMarks = Object.values(marks).filter(m => m !== '').map(m => parseFloat(m));
        if (validMarks.length === 0) return 0;
        return (validMarks.reduce((a, b) => a + b, 0) / validMarks.length).toFixed(1);
    };

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor={colors.background} />

            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}>
                    <Text style={styles.backText}>← Back</Text>
                </TouchableOpacity>
                <Text style={styles.title}>{subjectName}</Text>
                <View style={styles.subtitleRow}>
                    <Text style={styles.subtitle}>{branch}</Text>
                    <Text style={styles.subtitleSeparator}>•</Text>
                    <Text style={styles.subtitle}>{year}</Text>
                    <Text style={styles.subtitleSeparator}>•</Text>
                    <Text style={styles.subtitle}>Sec {section}</Text>
                </View>

                {/* Edit/View Toggle */}
                {students.length > 0 && (
                    <TouchableOpacity
                        style={[styles.modeToggle, isEditing ? styles.modeEdit : styles.modeView]}
                        onPress={() => setIsEditing(!isEditing)}
                    >
                        <Text style={styles.modeText}>
                            {isEditing ? 'Cancel / View' : 'Edit Marks'}
                        </Text>
                    </TouchableOpacity>
                )}
            </View>

            <ScrollView style={styles.scrollView}>
                {/* Filters */}
                <View style={styles.filtersContainer}>
                    <View style={styles.pickerRow}>
                        <View style={styles.pickerContainer}>
                            <Text style={styles.label}>Exam Type</Text>
                            <View style={styles.pickerWrapper}>
                                <Picker
                                    selectedValue={selectedExamType}
                                    onValueChange={setSelectedExamType}
                                    style={styles.picker}
                                    dropdownIconColor={colors.text}
                                >
                                    <Picker.Item label="Mid Term 1" value="mid1" color="#222" />
                                    <Picker.Item label="Mid Term 2" value="mid2" color="#222" />
                                </Picker>
                            </View>
                        </View>
                        <View style={styles.pickerContainer}>
                            <Text style={styles.label}>Max Marks</Text>
                            <TextInput
                                style={styles.maxMarksInput}
                                value={maxMarks}
                                onChangeText={setMaxMarks}
                                keyboardType="numeric"
                            />
                        </View>
                    </View>
                </View>

                {/* Stats */}
                <View style={styles.statsCard}>
                    <View style={styles.statItem}>
                        <Text style={styles.statValue}>{students.length}</Text>
                        <Text style={styles.statLabel}>Students</Text>
                    </View>
                    <View style={styles.statDivider} />
                    <View style={styles.statItem}>
                        <Text style={styles.statValue}>{getAverageMarks()}</Text>
                        <Text style={styles.statLabel}>Average</Text>
                    </View>
                    <View style={styles.statDivider} />
                    <View style={styles.statItem}>
                        <Text style={styles.statValue}>{maxMarks}</Text>
                        <Text style={styles.statLabel}>Max</Text>
                    </View>
                </View>

                {/* Student Marks List */}
                {loading ? (
                    <ActivityIndicator size="large" color={colors.teacher} style={{ marginTop: 40 }} />
                ) : (
                    <>
                        {students.length === 0 ? (
                            <View style={styles.emptyContainer}>
                                <Text style={styles.emptyText}>No students found for this class.</Text>
                                <Text style={styles.emptySubText}>Try checking the Years/Section filter or backend data.</Text>
                            </View>
                        ) : (
                            <>
                                {students.map((student, index) => (
                                    <View key={student.id} style={styles.studentCard}>
                                        <View style={styles.studentIndex}>
                                            <Text style={styles.indexText}>{index + 1}</Text>
                                        </View>
                                        <View style={styles.studentInfo}>
                                            <Text style={styles.studentName}>{student.name}</Text>
                                            <Text style={styles.studentId}>{student.college_id}</Text>
                                        </View>

                                        {isEditing ? (
                                            <TextInput
                                                style={styles.marksInput}
                                                value={marks[student.id]}
                                                onChangeText={(value) => updateMarks(student.id, value)}
                                                keyboardType="numeric"
                                                placeholder="-"
                                                placeholderTextColor={colors.textMuted}
                                                maxLength={5}
                                            />
                                        ) : (
                                            <View style={styles.marksDisplay}>
                                                <Text style={[
                                                    styles.marksDisplayText,
                                                    !marks[student.id] && styles.marksDisplayEmpty
                                                ]}>
                                                    {marks[student.id] || '-'}
                                                </Text>
                                            </View>
                                        )}

                                        <Text style={styles.maxMarksText}>/ {maxMarks}</Text>
                                    </View>
                                ))}

                                {/* Submit Button - Only show in Edit Mode */}
                                {isEditing && (
                                    <TouchableOpacity style={styles.submitButton} onPress={handleSubmit} disabled={loading}>
                                        {loading ? (
                                            <ActivityIndicator color="#FFF" />
                                        ) : (
                                            <Text style={styles.submitText}>Submit Marks</Text>
                                        )}
                                    </TouchableOpacity>
                                )}
                            </>
                        )}
                    </>
                )}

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
    header: {
        padding: spacing.lg,
        paddingTop: spacing.xl,
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(255,255,255,0.1)',
    },
    backText: {
        color: colors.textSecondary,
        fontSize: 16,
        marginBottom: spacing.sm,
    },
    title: {
        ...typography.h2,
        marginBottom: spacing.xs,
    },
    subtitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    subtitle: {
        ...typography.body,
        color: colors.textSecondary,
    },
    subtitleSeparator: {
        marginHorizontal: spacing.sm,
        color: colors.textMuted,
    },
    scrollView: {
        flex: 1,
    },
    filtersContainer: {
        padding: spacing.lg,
    },
    pickerRow: {
        flexDirection: 'row',
        gap: spacing.md,
    },
    pickerContainer: {
        flex: 1,
    },
    label: {
        ...typography.bodySmall,
        color: colors.textSecondary,
        marginBottom: spacing.sm,
    },
    pickerWrapper: {
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        borderWidth: 1,
        borderColor: colors.surface,
        overflow: 'hidden',
    },
    picker: {
        color: colors.text,
        height: 50,
    },
    maxMarksInput: {
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.md,
        fontSize: 16,
        color: colors.text,
        borderWidth: 1,
        borderColor: colors.surface,
        textAlign: 'center',
    },
    statsCard: {
        flexDirection: 'row',
        marginHorizontal: spacing.lg,
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        marginBottom: spacing.md,
        ...shadows.sm,
    },
    statItem: {
        flex: 1,
        alignItems: 'center',
    },
    statDivider: {
        width: 1,
        backgroundColor: colors.surface,
        height: '80%',
        alignSelf: 'center',
    },
    statValue: {
        fontSize: 20,
        fontWeight: '700',
        color: colors.text,
    },
    statLabel: {
        ...typography.caption,
        color: colors.textMuted,
        marginTop: 2,
    },
    studentCard: {
        flexDirection: 'row',
        alignItems: 'center',
        marginHorizontal: spacing.lg,
        marginBottom: spacing.sm,
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        ...shadows.sm,
    },
    studentIndex: {
        width: 32,
        height: 32,
        borderRadius: borderRadius.full,
        backgroundColor: colors.surface,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: spacing.md,
    },
    indexText: {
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
    },
    marksInput: {
        width: 60,
        backgroundColor: colors.surface,
        borderRadius: borderRadius.sm,
        paddingVertical: spacing.sm,
        fontSize: 18,
        fontWeight: '700',
        color: colors.text,
        textAlign: 'center',
    },
    maxMarksText: {
        color: colors.textMuted,
        marginLeft: spacing.xs,
    },
    submitButton: {
        marginHorizontal: spacing.lg,
        marginTop: spacing.lg,
        backgroundColor: colors.error,
        borderRadius: borderRadius.md,
        paddingVertical: spacing.lg,
        alignItems: 'center',
        ...shadows.md,
    },
    submitText: {
        color: '#FFFFFF',
        fontSize: 18,
        fontWeight: '700',
    },
    footer: {
        height: 50,
    },
    emptyContainer: {
        alignItems: 'center',
        marginTop: 50,
        padding: spacing.xl,
    },
    emptyText: {
        color: colors.textSecondary,
        fontSize: 16,
        fontWeight: '600',
        marginBottom: 8,
    },
    emptySubText: {
        color: colors.textMuted,
        fontSize: 14,
        textAlign: 'center',
    },
    modeToggle: {
        paddingVertical: 8,
        paddingHorizontal: 16,
        borderRadius: 20,
        alignSelf: 'flex-start',
        marginTop: spacing.md,
    },
    modeEdit: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.primary,
    },
    modeView: {
        backgroundColor: colors.primary,
    },
    modeText: {
        color: '#FFF',
        fontWeight: '600',
        fontSize: 14,
    },
    marksDisplay: {
        width: 60,
        height: 45,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: colors.surface,
        borderRadius: borderRadius.sm,
    },
    marksDisplayText: {
        fontSize: 18,
        fontWeight: '700',
        color: colors.text,
    },
    marksDisplayEmpty: {
        color: colors.textMuted,
        fontSize: 14,
    },
});

export default MarksEntryDetailScreen;
