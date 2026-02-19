import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    StatusBar,
    SafeAreaView,
    ActivityIndicator,
    Alert,
    Platform,
    Modal,
    FlatList,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import { getDebarredReport, getBranches, getSections, Storage, ADMIN_TOKEN_KEY, BASE_URL } from '../../services/api';

const YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year'];

// ─── Custom Dropdown Component ───
const Dropdown = ({ label, value, options, onSelect, placeholder }) => {
    const [visible, setVisible] = useState(false);
    const selectedLabel = options.find(o => o.value === value)?.label || placeholder;

    return (
        <>
            <TouchableOpacity
                style={styles.dropdownButton}
                onPress={() => setVisible(true)}
                activeOpacity={0.7}
            >
                <Text style={styles.dropdownLabel}>{label}</Text>
                <View style={styles.dropdownValueRow}>
                    <Text style={[
                        styles.dropdownValue,
                        !value && styles.dropdownPlaceholder
                    ]} numberOfLines={1}>
                        {selectedLabel}
                    </Text>
                    <Text style={styles.dropdownChevron}>▼</Text>
                </View>
            </TouchableOpacity>

            <Modal visible={visible} transparent animationType="fade">
                <TouchableOpacity
                    style={styles.modalOverlay}
                    activeOpacity={1}
                    onPress={() => setVisible(false)}
                >
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>{label}</Text>
                            <TouchableOpacity onPress={() => setVisible(false)}>
                                <Text style={styles.modalClose}>✕</Text>
                            </TouchableOpacity>
                        </View>
                        <FlatList
                            data={options}
                            keyExtractor={(item) => String(item.value)}
                            style={styles.modalList}
                            renderItem={({ item }) => (
                                <TouchableOpacity
                                    style={[
                                        styles.modalItem,
                                        item.value === value && styles.modalItemActive
                                    ]}
                                    onPress={() => {
                                        onSelect(item.value);
                                        setVisible(false);
                                    }}
                                >
                                    <Text style={[
                                        styles.modalItemText,
                                        item.value === value && styles.modalItemTextActive
                                    ]}>
                                        {item.label}
                                    </Text>
                                    {item.value === value && (
                                        <Text style={styles.modalCheck}>✓</Text>
                                    )}
                                </TouchableOpacity>
                            )}
                        />
                    </View>
                </TouchableOpacity>
            </Modal>
        </>
    );
};

const DebarredListScreen = ({ navigation }) => {
    const [students, setStudents] = useState([]);
    const [loading, setLoading] = useState(false);
    const [downloading, setDownloading] = useState(false);

    // Filters
    const [branches, setBranches] = useState([]);
    const [selectedBranch, setSelectedBranch] = useState('');
    const [selectedYear, setSelectedYear] = useState('');
    const [selectedSection, setSelectedSection] = useState('');
    const [availableSections, setAvailableSections] = useState([]);

    // Date range
    const [startDate, setStartDate] = useState(null);
    const [endDate, setEndDate] = useState(null);
    const [showStartPicker, setShowStartPicker] = useState(false);
    const [showEndPicker, setShowEndPicker] = useState(false);

    // Expandable cards
    const [expandedStudents, setExpandedStudents] = useState({});

    useEffect(() => {
        loadBranches();
    }, []);

    useEffect(() => {
        if (selectedBranch && selectedYear) {
            loadSections();
        } else {
            setAvailableSections([]);
            setSelectedSection('');
        }
    }, [selectedBranch, selectedYear]);

    useEffect(() => {
        if (startDate && endDate) {
            loadData();
        }
    }, [selectedBranch, selectedYear, selectedSection, startDate, endDate]);

    const loadBranches = async () => {
        try {
            const data = await getBranches();
            setBranches(data.branches || []);
        } catch (error) {
            console.error('Error loading branches:', error);
        }
    };

    const loadSections = async () => {
        try {
            const data = await getSections(parseInt(selectedBranch), selectedYear);
            setAvailableSections(data.sections || []);
        } catch (error) {
            console.error('Error loading sections:', error);
        }
    };

    const loadData = async () => {
        setLoading(true);
        try {
            const params = {
                start_date: formatDate(startDate),
                end_date: formatDate(endDate),
            };

            if (selectedBranch) params.branch_id = parseInt(selectedBranch);
            if (selectedYear) params.study_year = selectedYear;
            if (selectedSection) params.section = selectedSection;

            const response = await getDebarredReport(params);
            setStudents(response.students || []);
        } catch (error) {
            console.error('Error loading debarred students:', error);
            Alert.alert('Error', 'Failed to load report');
            setStudents([]);
        } finally {
            setLoading(false);
        }
    };

    const formatDate = (date) => {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    };

    const formatDisplayDate = (date) => {
        if (!date) return 'Select Date';
        return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    };

    const handleDownloadExcel = async () => {
        if (!startDate || !endDate) {
            Alert.alert('Error', 'Please select a date range first');
            return;
        }
        setDownloading(true);
        try {
            const params = {
                start_date: formatDate(startDate),
                end_date: formatDate(endDate),
            };

            if (selectedBranch) params.branch_id = parseInt(selectedBranch);
            if (selectedYear) params.study_year = selectedYear;
            if (selectedSection) params.section = selectedSection;

            const queryString = new URLSearchParams(params).toString();
            const url = `${BASE_URL}/admin/debarred-report/export?${queryString}`;

            const filename = `debarred_${formatDate(startDate)}_to_${formatDate(endDate)}.xlsx`;
            const downloadPath = FileSystem.documentDirectory + filename;

            const token = await Storage.getItemAsync(ADMIN_TOKEN_KEY);
            const downloadResult = await FileSystem.downloadAsync(url, downloadPath, {
                headers: {
                    'X-Admin-Token': token
                }
            });

            if (downloadResult.status === 200) {
                await Sharing.shareAsync(downloadResult.uri);
                Alert.alert('Success', 'Report downloaded successfully!');
            } else {
                Alert.alert('Error', 'Failed to download report');
            }
        } catch (error) {
            console.error('Download error:', error);
            Alert.alert('Error', 'Failed to download Excel file');
        } finally {
            setDownloading(false);
        }
    };

    const toggleStudent = (studentId) => {
        setExpandedStudents(prev => ({
            ...prev,
            [studentId]: !prev[studentId]
        }));
    };

    const getAttendanceColor = (percent) => {
        if (percent >= 70) return colors.warning;
        if (percent >= 60) return '#F97316';
        return colors.error;
    };

    // Build dropdown options
    const branchOptions = [
        { label: 'All Branches', value: '' },
        ...branches.map(b => ({ label: `${b.name} (${b.code})`, value: b.id.toString() }))
    ];

    const yearOptions = [
        { label: 'All Years', value: '' },
        ...YEARS.map(y => ({ label: y, value: y }))
    ];

    const sectionOptions = [
        { label: 'All Sections', value: '' },
        ...availableSections.map(s => ({ label: `Section ${s}`, value: s }))
    ];

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor={colors.background} />

            <ScrollView style={styles.scrollView}>
                {/* Header */}
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => navigation.goBack()}>
                        <Text style={styles.backText}>← Back</Text>
                    </TouchableOpacity>
                    <Text style={styles.title}>⚠️ Debarred List</Text>
                    <Text style={styles.subtitle}>Students below 75% attendance</Text>
                </View>

                {/* Date Range */}
                <View style={styles.dateRangeContainer}>
                    <Text style={styles.sectionLabel}>📅 Date Range</Text>
                    <View style={styles.dateRow}>
                        <TouchableOpacity style={styles.dateButton} onPress={() => setShowStartPicker(true)}>
                            <Text style={styles.dateLabel}>From:</Text>
                            <Text style={styles.dateValue}>{formatDisplayDate(startDate)}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.dateButton} onPress={() => setShowEndPicker(true)}>
                            <Text style={styles.dateLabel}>To:</Text>
                            <Text style={styles.dateValue}>{formatDisplayDate(endDate)}</Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {showStartPicker && (
                    <DateTimePicker
                        value={startDate || new Date()}
                        mode="date"
                        display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                        onChange={(event, date) => {
                            setShowStartPicker(false);
                            if (date) setStartDate(date);
                        }}
                        maximumDate={endDate}
                    />
                )}

                {showEndPicker && (
                    <DateTimePicker
                        value={endDate || new Date()}
                        mode="date"
                        display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                        onChange={(event, date) => {
                            setShowEndPicker(false);
                            if (date) setEndDate(date);
                        }}
                        minimumDate={startDate}
                        maximumDate={new Date()}
                    />
                )}

                {/* Filters */}
                <View style={styles.filtersContainer}>
                    <Text style={styles.sectionLabel}>🔍 Filters</Text>

                    <Dropdown
                        label="Branch"
                        value={selectedBranch}
                        options={branchOptions}
                        onSelect={setSelectedBranch}
                        placeholder="All Branches"
                    />

                    <View style={styles.filterRow}>
                        <View style={styles.filterHalf}>
                            <Dropdown
                                label="Year"
                                value={selectedYear}
                                options={yearOptions}
                                onSelect={setSelectedYear}
                                placeholder="All Years"
                            />
                        </View>
                        <View style={styles.filterHalf}>
                            <Dropdown
                                label="Section"
                                value={selectedSection}
                                options={sectionOptions}
                                onSelect={setSelectedSection}
                                placeholder="All Sections"
                            />
                        </View>
                    </View>
                </View>

                {/* Stats */}
                <View style={styles.statsCard}>
                    <View style={styles.statItem}>
                        <Text style={[styles.statValue, { color: colors.error }]}>{students.length}</Text>
                        <Text style={styles.statLabel}>Total Debarred</Text>
                    </View>
                    {students.length > 0 && (
                        <TouchableOpacity
                            style={styles.downloadButton}
                            onPress={handleDownloadExcel}
                            disabled={downloading}
                        >
                            {downloading ? (
                                <ActivityIndicator color="#FFF" size="small" />
                            ) : (
                                <Text style={styles.downloadButtonText}>📥 Download Excel</Text>
                            )}
                        </TouchableOpacity>
                    )}
                </View>

                {/* Student List */}
                {loading ? (
                    <ActivityIndicator size="large" color={colors.error} style={{ marginTop: 40 }} />
                ) : students.length === 0 ? (
                    <View style={styles.emptyContainer}>
                        <Text style={styles.emptyIcon}>🎉</Text>
                        <Text style={styles.emptyTitle}>No Debarred Students</Text>
                        <Text style={styles.emptyText}>All students have adequate attendance in the selected period!</Text>
                    </View>
                ) : (
                    students.map((student) => (
                        <View key={student.id} style={styles.studentCard}>
                            <TouchableOpacity onPress={() => toggleStudent(student.id)}>
                                <View style={styles.studentHeader}>
                                    <View style={styles.studentInfo}>
                                        <Text style={styles.studentName}>{student.name}</Text>
                                        <Text style={styles.studentId}>{student.college_id}</Text>
                                        <Text style={styles.studentMeta}>
                                            {student.branch_code} • {student.study_year} • Section {student.section}
                                        </Text>
                                    </View>
                                    <View style={styles.attendanceContainer}>
                                        <Text style={[styles.attendanceValue, { color: getAttendanceColor(student.overall_attendance) }]}>
                                            {student.overall_attendance}%
                                        </Text>
                                        <Text style={styles.attendanceLabel}>
                                            {student.attended_classes}/{student.total_classes}
                                        </Text>
                                    </View>
                                </View>
                            </TouchableOpacity>

                            {expandedStudents[student.id] && student.subject_wise && student.subject_wise.length > 0 && (
                                <View style={styles.subjectBreakdown}>
                                    <Text style={styles.breakdownTitle}>📚 Subject-wise Attendance:</Text>
                                    {student.subject_wise.map((subject, index) => (
                                        <View key={index} style={styles.subjectRow}>
                                            <View style={styles.subjectInfo}>
                                                <Text style={styles.subjectName}>{subject.subject}</Text>
                                                <Text style={styles.subjectCode}>{subject.subject_code}</Text>
                                            </View>
                                            <View style={styles.subjectStats}>
                                                <Text style={[styles.subjectPercent, { color: getAttendanceColor(subject.attendance) }]}>
                                                    {subject.attendance}%
                                                </Text>
                                                <Text style={styles.subjectCount}>{subject.attended}/{subject.total}</Text>
                                            </View>
                                        </View>
                                    ))}
                                </View>
                            )}
                        </View>
                    ))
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
    subtitle: {
        ...typography.bodySmall,
        color: colors.error,
        marginTop: 4,
    },
    sectionLabel: {
        fontSize: 14,
        fontWeight: '600',
        color: colors.text,
        marginBottom: spacing.sm,
    },
    dateRangeContainer: {
        paddingHorizontal: spacing.lg,
        marginBottom: spacing.md,
    },
    dateRow: {
        flexDirection: 'row',
        gap: spacing.sm,
    },
    dateButton: {
        flex: 1,
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        borderWidth: 1,
        borderColor: colors.surface,
    },
    dateLabel: {
        ...typography.caption,
        color: colors.textMuted,
        marginBottom: 4,
    },
    dateValue: {
        fontSize: 14,
        fontWeight: '600',
        color: colors.text,
    },
    filtersContainer: {
        paddingHorizontal: spacing.lg,
        marginBottom: spacing.md,
    },
    filterRow: {
        flexDirection: 'row',
        gap: spacing.sm,
    },
    filterHalf: {
        flex: 1,
    },

    // ─── Custom Dropdown Styles ───
    dropdownButton: {
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        borderWidth: 1,
        borderColor: colors.surface,
        padding: spacing.md,
        marginBottom: spacing.sm,
    },
    dropdownLabel: {
        fontSize: 11,
        fontWeight: '600',
        color: colors.textMuted,
        marginBottom: 4,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    dropdownValueRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    dropdownValue: {
        fontSize: 14,
        fontWeight: '600',
        color: colors.text,
        flex: 1,
    },
    dropdownPlaceholder: {
        color: colors.textMuted,
    },
    dropdownChevron: {
        fontSize: 10,
        color: colors.textMuted,
        marginLeft: 8,
    },

    // ─── Modal Styles ───
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.7)',
        justifyContent: 'center',
        paddingHorizontal: spacing.lg,
    },
    modalContent: {
        backgroundColor: colors.card,
        borderRadius: borderRadius.lg,
        maxHeight: '60%',
        borderWidth: 1,
        borderColor: colors.glassBorder,
        ...shadows.lg,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: spacing.lg,
        borderBottomWidth: 1,
        borderBottomColor: colors.surface,
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: colors.text,
    },
    modalClose: {
        fontSize: 18,
        color: colors.textMuted,
        padding: 4,
    },
    modalList: {
        paddingVertical: spacing.sm,
    },
    modalItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: spacing.lg,
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: colors.background,
    },
    modalItemActive: {
        backgroundColor: 'rgba(99, 102, 241, 0.15)',
    },
    modalItemText: {
        fontSize: 15,
        color: colors.text,
        fontWeight: '500',
    },
    modalItemTextActive: {
        color: colors.primary,
        fontWeight: '700',
    },
    modalCheck: {
        fontSize: 16,
        color: colors.primary,
        fontWeight: '700',
    },

    // ─── Stats ───
    statsCard: {
        marginHorizontal: spacing.lg,
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        marginBottom: spacing.md,
        borderLeftWidth: 4,
        borderLeftColor: colors.error,
        ...shadows.sm,
    },
    statItem: {
        alignItems: 'center',
        marginBottom: spacing.sm,
    },
    statValue: {
        fontSize: 32,
        fontWeight: '700',
    },
    statLabel: {
        ...typography.bodySmall,
        color: colors.textSecondary,
        marginTop: 2,
    },
    downloadButton: {
        backgroundColor: colors.success,
        borderRadius: borderRadius.md,
        paddingVertical: spacing.md,
        alignItems: 'center',
    },
    downloadButtonText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '700',
    },

    // ─── Student Cards ───
    studentCard: {
        marginHorizontal: spacing.lg,
        marginBottom: spacing.sm,
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        borderLeftWidth: 4,
        borderLeftColor: colors.error,
        ...shadows.sm,
    },
    studentHeader: {
        flexDirection: 'row',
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
    studentMeta: {
        ...typography.caption,
        color: colors.textSecondary,
        marginTop: 4,
    },
    attendanceContainer: {
        alignItems: 'flex-end',
        justifyContent: 'center',
        paddingLeft: spacing.md,
    },
    attendanceValue: {
        fontSize: 20,
        fontWeight: '700',
    },
    attendanceLabel: {
        ...typography.caption,
        color: colors.textMuted,
        marginTop: 2,
    },
    subjectBreakdown: {
        marginTop: spacing.md,
        paddingTop: spacing.md,
        borderTopWidth: 1,
        borderTopColor: colors.surface,
    },
    breakdownTitle: {
        fontSize: 13,
        fontWeight: '600',
        color: colors.textSecondary,
        marginBottom: spacing.sm,
    },
    subjectRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingVertical: spacing.xs,
        borderBottomWidth: 1,
        borderBottomColor: colors.background,
    },
    subjectInfo: {
        flex: 1,
    },
    subjectName: {
        fontSize: 13,
        color: colors.text,
    },
    subjectCode: {
        fontSize: 11,
        color: colors.textMuted,
        marginTop: 2,
    },
    subjectStats: {
        alignItems: 'flex-end',
    },
    subjectPercent: {
        fontSize: 14,
        fontWeight: '600',
    },
    subjectCount: {
        fontSize: 11,
        color: colors.textMuted,
        marginTop: 2,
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
        color: colors.success,
        marginBottom: spacing.sm,
    },
    emptyText: {
        ...typography.body,
        color: colors.textSecondary,
        textAlign: 'center',
    },
    footer: {
        height: 100,
    },
});

export default DebarredListScreen;
