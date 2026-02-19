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
import { Picker } from '@react-native-picker/picker';
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import { getTeacherSession, getStudentsForAttendance, submitAttendance as submitAttendanceApi, getMySubjects } from '../../services/api';

const ManualAttendanceScreen = ({ navigation }) => {
    const [teacher, setTeacher] = useState(null);
    const [sections, setSections] = useState([]);
    const [years, setYears] = useState([]);
    const [subjects, setSubjects] = useState([]);
    const [students, setStudents] = useState([]);
    const [loading, setLoading] = useState(false);
    const [classWindowOpen, setClassWindowOpen] = useState(true);

    const [selectedSection, setSelectedSection] = useState('');
    const [selectedYear, setSelectedYear] = useState('');
    const [selectedSubject, setSelectedSubject] = useState('');
    const [searchQuery, setSearchQuery] = useState('');
    const [attendance, setAttendance] = useState({});

    useEffect(() => {
        loadInitialData();
    }, []);

    const loadInitialData = async () => {
        try {
            const session = await getTeacherSession();
            setTeacher(session.data);
            // Load teacher's assigned subjects from backend
            if (session?.token) {
                const data = await getMySubjects(session.token);
                if (data.status === 'success') {
                    setSubjects(data.subjects || []);
                    setSections(data.sections || []);
                    setYears(data.years || []);
                }
            }
        } catch (error) {
            console.error('Error loading data:', error);
        }
    };

    const loadStudents = async () => {
        if (!selectedSection || !selectedYear) return;

        setLoading(true);
        try {
            const session = await getTeacherSession();
            if (!session || !session.token) {
                alert("Session expired");
                return;
            }

            const response = await getStudentsForAttendance(session.token, selectedYear, selectedSection);
            if (response.status === 'success') {
                setStudents(response.students);
                // Initialize all as present
                const initialAttendance = {};
                response.students.forEach(s => { initialAttendance[s.id] = true; });
                setAttendance(initialAttendance);
            } else {
                alert("Failed to load students");
            }
        } catch (error) {
            console.error('Error loading students:', error);
            alert('Error loading students');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (selectedSection && selectedYear) {
            loadStudents();
        }
    }, [selectedSection, selectedYear]);

    const toggleAttendance = (studentId) => {
        setAttendance(prev => ({
            ...prev,
            [studentId]: !prev[studentId]
        }));
    };

    const markAllPresent = () => {
        const all = {};
        students.forEach(s => { all[s.id] = true; });
        setAttendance(all);
    };

    const markAllAbsent = () => {
        const all = {};
        students.forEach(s => { all[s.id] = false; });
        setAttendance(all);
    };

    const submitAttendance = async () => {
        // Check if manual entry window is still open
        const now = new Date();
        const hour = now.getHours();
        // Manual entry only allowed during typical class hours (8 AM - 6 PM)
        if (hour < 8 || hour >= 18) {
            Alert.alert(
                'Window Closed',
                'Manual attendance entry is only available during class hours (8 AM - 6 PM). Please contact your admin for corrections.'
            );
            return;
        }

        const presentIds = Object.entries(attendance)
            .filter(([id, isPresent]) => isPresent)
            .map(([id]) => parseInt(id));

        try {
            const session = await getTeacherSession();
            const subjectName = subjects.find(s => s.id === selectedSubject)?.name || "Manual Entry";

            await submitAttendanceApi(session.token, {
                period: subjectName,
                date: new Date().toISOString().split('T')[0],
                study_year: selectedYear,
                section: selectedSection,
                student_ids: presentIds
            });
            alert('Attendance submitted successfully! Students have been notified.');
            navigation.goBack();
        } catch (e) {
            console.error(e);
            alert('Failed to submit attendance');
        }
    };

    const filteredStudents = students.filter(s =>
        s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.college_id.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const presentCount = Object.values(attendance).filter(v => v).length;

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor={colors.background} />

            <ScrollView style={styles.scrollView}>
                {/* Header */}
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => navigation.goBack()}>
                        <Text style={styles.backText}>← Back</Text>
                    </TouchableOpacity>
                    <Text style={styles.title}>✍️ Manual Attendance</Text>
                </View>

                {/* Filters */}
                <View style={styles.filtersContainer}>
                    <View style={styles.pickerRow}>
                        <View style={styles.pickerContainer}>
                            <Text style={styles.label}>Year</Text>
                            <View style={styles.pickerWrapper}>
                                <Picker
                                    selectedValue={selectedYear}
                                    onValueChange={setSelectedYear}
                                    style={styles.picker}
                                    dropdownIconColor={colors.text}
                                >
                                    <Picker.Item label="Select Year" value="" color={colors.textMuted} />
                                    {years.map(y => (
                                        <Picker.Item key={y} label={y} value={y} color={colors.text} />
                                    ))}
                                </Picker>
                            </View>
                        </View>
                        <View style={styles.pickerContainer}>
                            <Text style={styles.label}>Section</Text>
                            <View style={styles.pickerWrapper}>
                                <Picker
                                    selectedValue={selectedSection}
                                    onValueChange={setSelectedSection}
                                    style={styles.picker}
                                    dropdownIconColor={colors.text}
                                >
                                    <Picker.Item label="Select" value="" color={colors.textMuted} />
                                    {sections.map(s => (
                                        <Picker.Item key={s} label={s} value={s} color={colors.text} />
                                    ))}
                                </Picker>
                            </View>
                        </View>
                    </View>

                    <View style={styles.pickerContainer}>
                        <Text style={styles.label}>Subject</Text>
                        <View style={styles.pickerWrapper}>
                            <Picker
                                selectedValue={selectedSubject}
                                onValueChange={setSelectedSubject}
                                style={styles.picker}
                                dropdownIconColor={colors.text}
                            >
                                <Picker.Item label="Select Subject" value="" color={colors.textMuted} />
                                {subjects.map(s => (
                                    <Picker.Item key={s.id} label={s.name} value={s.id} color={colors.text} />
                                ))}
                            </Picker>
                        </View>
                    </View>
                </View>

                {students.length > 0 && (
                    <>
                        {/* Search */}
                        <View style={styles.searchContainer}>
                            <TextInput
                                style={styles.searchInput}
                                placeholder="Search students..."
                                placeholderTextColor={colors.textMuted}
                                value={searchQuery}
                                onChangeText={setSearchQuery}
                            />
                        </View>

                        {/* Quick Actions */}
                        <View style={styles.quickActions}>
                            <TouchableOpacity style={styles.quickButton} onPress={markAllPresent}>
                                <Text style={styles.quickButtonText}>✓ All Present</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.quickButton} onPress={markAllAbsent}>
                                <Text style={styles.quickButtonText}>✗ All Absent</Text>
                            </TouchableOpacity>
                        </View>

                        {/* Stats */}
                        <View style={styles.statsCard}>
                            <View style={styles.statItem}>
                                <Text style={styles.statValue}>{students.length}</Text>
                                <Text style={styles.statLabel}>Total</Text>
                            </View>
                            <View style={styles.statDivider} />
                            <View style={styles.statItem}>
                                <Text style={[styles.statValue, { color: colors.success }]}>{presentCount}</Text>
                                <Text style={styles.statLabel}>Present</Text>
                            </View>
                            <View style={styles.statDivider} />
                            <View style={styles.statItem}>
                                <Text style={[styles.statValue, { color: colors.error }]}>
                                    {students.length - presentCount}
                                </Text>
                                <Text style={styles.statLabel}>Absent</Text>
                            </View>
                        </View>

                        {/* Student List */}
                        {loading ? (
                            <ActivityIndicator size="large" color={colors.teacher} style={{ marginTop: 40 }} />
                        ) : (
                            filteredStudents.map((student) => (
                                <TouchableOpacity
                                    key={student.id}
                                    style={[
                                        styles.studentCard,
                                        attendance[student.id] ? styles.studentPresent : styles.studentAbsent
                                    ]}
                                    onPress={() => toggleAttendance(student.id)}
                                >
                                    <View style={styles.studentInfo}>
                                        <Text style={styles.studentName}>{student.name}</Text>
                                        <Text style={styles.studentId}>{student.college_id}</Text>
                                    </View>
                                    <View style={[
                                        styles.statusBadge,
                                        attendance[student.id] ? styles.presentBadge : styles.absentBadge
                                    ]}>
                                        <Text style={styles.statusText}>
                                            {attendance[student.id] ? 'P' : 'A'}
                                        </Text>
                                    </View>
                                </TouchableOpacity>
                            ))
                        )}

                        {/* Submit Button */}
                        <TouchableOpacity
                            style={styles.submitButton}
                            onPress={submitAttendance}
                        >
                            <Text style={styles.submitText}>Submit Attendance</Text>
                        </TouchableOpacity>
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
    filtersContainer: {
        paddingHorizontal: spacing.lg,
    },
    pickerRow: {
        flexDirection: 'row',
        gap: spacing.md,
    },
    pickerContainer: {
        flex: 1,
        marginBottom: spacing.md,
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
        borderWidth: 1,
        borderColor: colors.surface,
    },
    quickActions: {
        flexDirection: 'row',
        paddingHorizontal: spacing.lg,
        gap: spacing.sm,
        marginBottom: spacing.md,
    },
    quickButton: {
        flex: 1,
        paddingVertical: spacing.sm,
        alignItems: 'center',
        backgroundColor: colors.surface,
        borderRadius: borderRadius.sm,
    },
    quickButtonText: {
        color: colors.text,
        fontWeight: '600',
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
    },
    statValue: {
        fontSize: 24,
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
        borderLeftWidth: 4,
        ...shadows.sm,
    },
    studentPresent: {
        borderLeftColor: colors.success,
    },
    studentAbsent: {
        borderLeftColor: colors.error,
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
    statusBadge: {
        width: 40,
        height: 40,
        borderRadius: borderRadius.full,
        justifyContent: 'center',
        alignItems: 'center',
    },
    presentBadge: {
        backgroundColor: colors.success,
    },
    absentBadge: {
        backgroundColor: colors.error,
    },
    statusText: {
        color: '#FFFFFF',
        fontSize: 18,
        fontWeight: '700',
    },
    submitButton: {
        marginHorizontal: spacing.lg,
        marginTop: spacing.lg,
        backgroundColor: colors.teacher,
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
        height: 100,
    },
});

export default ManualAttendanceScreen;
