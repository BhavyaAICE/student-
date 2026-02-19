import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    StatusBar,
    Modal,
    TextInput,
    Alert,
    ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import {
    getBranches,
    getSections,
    getSubjects,
    getTeachers,
    initializeTimetable,
    getTimetableSlots,
    getTimetableEntries,
    saveTimetableEntry,
    updateTimetableSlot,
    splitTimetableSlot,
    addTimetableSlot,
    deleteTimetableSlot,
    mergeTimetableSlots,
    getTimetableStatus,
    publishTimetable,
    unpublishTimetable,
    getTimetablePublishStatus,
    updateSectionBatches,
    insertTimetableSlot
} from '../../services/api';
import { useFocusEffect } from '@react-navigation/native';

const YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year'];
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const TimetableScreen = ({ navigation }) => {
    const [loading, setLoading] = useState(false);

    // Selectors & Data
    const [branches, setBranches] = useState([]);
    const [selectedBranch, setSelectedBranch] = useState(null);
    const [selectedYear, setSelectedYear] = useState(null);
    const [selectedSection, setSelectedSection] = useState(null);
    const [availableSections, setAvailableSections] = useState([]);
    const [sectionStatus, setSectionStatus] = useState({});
    const [isPublished, setIsPublished] = useState(false);
    const [sectionBatches, setSectionBatches] = useState(["A1", "A2", "B1", "B2"]); // Dynamic batches
    const [periodSlots, setPeriodSlots] = useState([]);
    const [entries, setEntries] = useState([]);
    const [subjects, setSubjects] = useState([]);
    const [teachers, setTeachers] = useState([]);

    // Modals
    const [branchModalVisible, setBranchModalVisible] = useState(false);
    const [yearModalVisible, setYearModalVisible] = useState(false);
    const [sectionModalVisible, setSectionModalVisible] = useState(false);
    const [configModalVisible, setConfigModalVisible] = useState(false);
    const [editModalVisible, setEditModalVisible] = useState(false); // Entry Edit
    const [slotOptionsModalVisible, setSlotOptionsModalVisible] = useState(false); // Slot Edit
    const [batchesModalVisible, setBatchesModalVisible] = useState(false); // Manage Batches
    const [selectionModalVisible, setSelectionModalVisible] = useState(false); // Generic Selection
    const [selectionType, setSelectionType] = useState(null); // 'subject' or 'teacher'

    // Forms
    const [config, setConfig] = useState({ startTime: '09:00', duration: '60', breakDuration: '15', pbb: '3', pbl: '3' });
    const [editForm, setEditForm] = useState({ subjectId: null, teacherId: null, room: '' });
    const [selectedCell, setSelectedCell] = useState(null); // { day, slotId }

    // Slot Management Form
    const [selectedSlot, setSelectedSlot] = useState(null);
    const [slotForm, setSlotForm] = useState({ name: '', duration: '', type: 'period' });
    const [splitDuration, setSplitDuration] = useState('');
    const [newBatchName, setNewBatchName] = useState('');
    const [showSplitInput, setShowSplitInput] = useState(false);
    const [insertMode, setInsertMode] = useState(false); // Insert Slot Mode

    // Helper for time calc
    const addMinutes = (time, mins) => {
        if (!time) return '';
        const [h, m] = time.split(':').map(Number);
        const date = new Date();
        date.setHours(h, m, 0, 0);
        date.setMinutes(date.getMinutes() + parseInt(mins || 0));
        return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
    };

    const getDuration = (start, end) => {
        if (!start || !end) return 0;
        const [h1, m1] = start.split(':').map(Number);
        const [h2, m2] = end.split(':').map(Number);
        return (h2 * 60 + m2) - (h1 * 60 + m1);
    };

    const handleDurationChange = (d) => {
        setSlotForm(prev => ({
            ...prev,
            duration: d,
            endTime: addMinutes(prev.startTime, d)
        }));
    };

    const handleStartTimeChange = (t) => {
        setSlotForm(prev => ({
            ...prev,
            startTime: t,
            endTime: addMinutes(t, prev.duration)
        }));
    };

    const handleEndTimeChange = (t) => {
        setSlotForm(prev => {
            const newDur = getDuration(prev.startTime, t);
            return {
                ...prev,
                endTime: t,
                duration: newDur > 0 ? String(newDur) : prev.duration
            };
        });
    };

    useEffect(() => {
        loadBranches();
        loadTeachers();
    }, []);

    // Refresh all data when screen gains focus
    useFocusEffect(
        useCallback(() => {
            loadBranches();
            loadTeachers();
        }, [])
    );

    useEffect(() => {
        if (selectedBranch && selectedYear) {
            loadSections();
            loadSubjects();
            loadStatus(); // Load status overview
        }
    }, [selectedBranch, selectedYear]);

    useEffect(() => {
        if (selectedBranch && selectedYear && selectedSection) {
            loadTimetableData();
        }
    }, [selectedBranch, selectedYear, selectedSection]);

    const loadBranches = async () => { try { const data = await getBranches(); setBranches(data.branches || []); } catch (e) { console.error(e); } };
    const loadTeachers = async () => { try { const data = await getTeachers(); setTeachers(data.teachers || []); } catch (e) { console.error(e); } };
    const loadSections = async () => { try { const data = await getSections(selectedBranch.id, selectedYear); setAvailableSections(data.sections || []); } catch (e) { console.error(e); } };
    const loadSubjects = async () => { try { const data = await getSubjects(selectedBranch.id, selectedYear); setSubjects(data.subjects || []); } catch (e) { console.error(e); } };

    // New: Load status for all sections in this branch/year
    const loadStatus = async () => {
        try {
            const data = await getTimetableStatus(selectedBranch.id, selectedYear);
            const statusMap = {};
            if (data.data) {
                data.data.forEach(item => {
                    statusMap[item.section] = item;
                });
            }
            setSectionStatus(statusMap);
        } catch (e) { console.error("Failed to load status", e); }
    };

    const loadTimetableData = async () => {
        setLoading(true);
        try {
            const slotsData = await getTimetableSlots(selectedBranch.id, selectedYear, selectedSection);
            setPeriodSlots(slotsData?.slots || []);
            const entriesData = await getTimetableEntries(selectedBranch.id, selectedYear, selectedSection);
            setEntries(entriesData?.entries || []);

            // Check publish status
            try {
                const publishStatus = await getTimetablePublishStatus(selectedYear, selectedSection);
                setIsPublished(publishStatus?.is_published || false);
                if (publishStatus?.batches) setSectionBatches(publishStatus.batches);
            } catch (e) { setIsPublished(false); }

            // Reload status to reflect changes if needed
            loadStatus();
        } catch (error) {
            console.error('Error loading timetable:', error);
            setPeriodSlots([]);
            setEntries([]);
        } finally {
            setLoading(false);
        }
    };

    const handleInitialize = async () => {
        setLoading(true);
        try {
            await initializeTimetable({
                branch_id: selectedBranch.id,
                study_year: selectedYear,
                section: selectedSection,
                start_time: config.startTime,
                period_duration: parseInt(config.duration),
                break_duration: parseInt(config.breakDuration),
                periods_before_break: parseInt(config.pbb || '3'),
                periods_before_lunch: parseInt(config.pbl || '3')
            });
            setConfigModalVisible(false);
            loadTimetableData();
        } catch (error) { Alert.alert("Error", "Failed to initialize timetable"); } finally { setLoading(false); }
    };

    const handlePublish = async () => {
        setLoading(true);
        try {
            if (isPublished) {
                await unpublishTimetable(selectedYear, selectedSection);
                setIsPublished(false);
                Alert.alert("Success", "Timetable unpublished. Students/Teachers will no longer see it.");
            } else {
                await publishTimetable(selectedYear, selectedSection);
                setIsPublished(true);
                Alert.alert("Success", "Timetable published! Students and Teachers can now see it.");
            }
        } catch (error) {
            Alert.alert("Error", "Failed to update publish status");
        } finally {
            setLoading(false);
        }
    };

    const handleAddBatch = async () => {
        if (!newBatchName.trim()) return;
        if (sectionBatches.includes(newBatchName.trim())) {
            Alert.alert("Error", "Batch already exists");
            return;
        }
        const updated = [...sectionBatches, newBatchName.trim()];
        setSectionBatches(updated); // Optimistic
        setNewBatchName('');
        try {
            await updateSectionBatches(selectedYear, selectedSection, updated);
        } catch (e) {
            Alert.alert("Error", "Failed to save batches");
            setSectionBatches(sectionBatches); // Revert
        }
    };

    const handleDeleteBatch = async (batch) => {
        const updated = sectionBatches.filter(b => b !== batch);
        setSectionBatches(updated); // Optimistic
        try {
            await updateSectionBatches(selectedYear, selectedSection, updated);
        } catch (e) {
            Alert.alert("Error", "Failed to save batches");
            setSectionBatches(sectionBatches);
        }
    };

    // --- SLOT MANAGEMENT ---
    const handleSlotPress = (slot) => {
        setSelectedSlot(slot);
        setSlotForm({
            name: slot.name,
            duration: slot.end ? '60' : '60', // Fallback
            type: slot.type,
            startTime: slot.start,
            endTime: slot.end
        });
        setShowSplitInput(false);
        setInsertMode(false); // Reset
        setSplitDuration('');
        setSlotOptionsModalVisible(true);
    };

    const handleInsertSlot = async () => {
        try {
            await insertTimetableSlot(
                selectedSlot.id,
                slotForm.name,
                parseInt(slotForm.duration),
                slotForm.type
            );
            setSlotOptionsModalVisible(false);
            loadTimetableData();
        } catch (error) { Alert.alert("Error", "Failed to insert slot"); }
    };

    const handleUpdateSlot = async () => {
        try {
            await updateTimetableSlot(selectedSlot.id, {
                name: slotForm.name,
                duration: parseInt(slotForm.duration),
                type: slotForm.type,
                start_time: slotForm.startTime,
                end_time: slotForm.endTime
            });
            setSlotOptionsModalVisible(false);
            loadTimetableData();
        } catch (error) { Alert.alert("Error", "Failed to update slot"); }
    };

    const handleSplitSlot = async () => {
        if (!showSplitInput) { setShowSplitInput(true); return; }
        try {
            await splitTimetableSlot({
                slot_id: selectedSlot.id,
                split_duration: parseInt(splitDuration)
            });
            setSlotOptionsModalVisible(false);
            loadTimetableData();
        } catch (error) { Alert.alert("Error", "Failed to split slot. Ensure duration < total."); }
    };

    const handleDeleteSlot = async () => {
        Alert.alert("Delete Slot", "Are you sure? This will remove all entries for this slot.", [
            { text: "Cancel", style: "cancel" },
            {
                text: "Delete", style: "destructive", onPress: async () => {
                    try {
                        await deleteTimetableSlot(selectedSlot.id);
                        setSlotOptionsModalVisible(false);
                        loadTimetableData();
                    } catch (error) { Alert.alert("Error", "Failed to delete slot"); }
                }
            }
        ]);
    };

    const handleMergeWithNext = async () => {
        const currentIndex = periodSlots.findIndex(s => s.id === selectedSlot.id);
        if (currentIndex === -1 || currentIndex >= periodSlots.length - 1) {
            Alert.alert("Cannot Merge", "No next slot to merge with.");
            return;
        }
        const nextSlot = periodSlots[currentIndex + 1];

        Alert.alert(
            "Merge Slots",
            `Merge "${selectedSlot.name}" with "${nextSlot.name}"? The second slot will be deleted.`,
            [
                { text: "Cancel", style: "cancel" },
                {
                    text: "Merge", onPress: async () => {
                        try {
                            await mergeTimetableSlots(selectedSlot.id, nextSlot.id);
                            setSlotOptionsModalVisible(false);
                            loadTimetableData();
                            Alert.alert("Success", "Slots merged successfully");
                        } catch (error) {
                            Alert.alert("Error", error.response?.data?.detail || "Failed to merge slots.");
                        }
                    }
                }
            ]
        );
    };

    const handleAddSlot = async () => {
        try {
            await addTimetableSlot({
                branch_id: selectedBranch.id,
                study_year: selectedYear,
                section: selectedSection,
                duration: 60, // Default 60 mins
                type: 'period'
            });
            loadTimetableData();
        } catch (error) { Alert.alert("Error", "Failed to add slot"); }
    };

    // --- ENTRY MANAGEMENT ---
    const handleCellPress = (dayIndex, slot) => {
        const entry = entries.find(e => e.day === dayIndex && e.slot_id === slot.id);
        setSelectedCell({ day: dayIndex, slotId: slot.id });
        setEditForm({
            subjectId: entry ? entry.subject_id : null,
            teacherId: entry ? entry.teacher_id : null,
            room: entry ? entry.room : '',
            batch: entry ? entry.batch : null
        });
        setEditModalVisible(true);
    };

    const handleSaveEntry = async () => {
        try {
            await saveTimetableEntry({
                branch_id: selectedBranch.id,
                study_year: selectedYear,
                section: selectedSection,
                day_of_week: selectedCell.day,
                slot_id: selectedCell.slotId,
                subject_id: editForm.subjectId,
                teacher_id: editForm.teacherId,
                room: editForm.room,
                batch: editForm.batch
            });
            setEditModalVisible(false);
            loadTimetableData();
        } catch (error) { Alert.alert("Error", "Failed to save entry"); }
    };

    const getEntriesForCell = (dayIndex, slotId) => {
        return entries.filter(e => e.day === dayIndex && e.slot_id === slotId);
    };

    // Status Helper
    const getStatusIcon = (section) => {
        const stats = sectionStatus[section];
        if (!stats) return "⚪";
        if (stats.entries_count > 0) return "✅"; // Has entries
        if (stats.slots_count > 0) return "⚠️";   // Configured but empty
        return "⚪"; // Not configured
    };

    const getStatusText = (section) => {
        const stats = sectionStatus[section];
        if (!stats) return "Not Initialized";
        if (stats.entries_count > 0) return `${stats.slots_count} Slots, ${stats.entries_count} Classes`;
        if (stats.slots_count > 0) return `${stats.slots_count} Slots Configured`;
        return "Not Initialized";
    };

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="dark-content" backgroundColor={colors.background} />
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}><Text style={styles.backButtonText}>←</Text></TouchableOpacity>
                <Text style={styles.headerTitle}>Timetable Manager</Text>
            </View>

            <ScrollView contentContainerStyle={{ padding: spacing.md }}>
                {/* Selectors */}
                <View style={styles.card}>
                    <View style={styles.selectorRow}>
                        <TouchableOpacity style={styles.selector} onPress={() => setBranchModalVisible(true)}>
                            <Text style={styles.selectorLabel}>Branch</Text>
                            <Text style={styles.selectorValue}>{selectedBranch ? selectedBranch.code : 'Select'}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.selector} onPress={() => setYearModalVisible(true)}>
                            <Text style={styles.selectorLabel}>Year</Text>
                            <Text style={styles.selectorValue}>{selectedYear || 'Select'}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.selector} onPress={() => availableSections.length > 0 ? setSectionModalVisible(true) : Alert.alert("Select Branch/Year first")}>
                            <Text style={styles.selectorLabel}>Section</Text>
                            <Text style={styles.selectorValue}>{selectedSection || 'Select'}</Text>
                        </TouchableOpacity>
                    </View>
                    {/* Status Summary Banner if Branch/Year selected */}
                    {selectedBranch && selectedYear && !selectedSection && (
                        <View style={{ marginTop: 10, padding: 10, backgroundColor: '#f0f9ff', borderRadius: 8 }}>
                            <Text style={{ fontSize: 12, fontWeight: 'bold', color: colors.primary }}>
                                ℹ️ Select a Section to view or edit its timetable.
                                Check the status indicators in the Section list.
                            </Text>
                        </View>
                    )}
                </View>

                {selectedSection && (
                    <View>
                        {/* Status Banner */}
                        <View style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            backgroundColor: isPublished ? colors.success + '20' : colors.warning + '20',
                            padding: 8,
                            borderRadius: 8,
                            marginBottom: 10,
                            borderWidth: 1,
                            borderColor: isPublished ? colors.success + '40' : colors.warning + '40'
                        }}>
                            <Text style={{ fontSize: 14 }}>{isPublished ? '✅' : '⚠️'}</Text>
                            <Text style={{ marginLeft: 8, color: isPublished ? colors.success : colors.warning, fontWeight: '600' }}>
                                {isPublished ? 'Published - Visible to students/teachers' : 'Draft - Not yet visible'}
                            </Text>
                        </View>

                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                            <Text style={styles.sectionTitle}>Timetable Grid</Text>
                            <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'flex-end' }}>
                                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                                    <TouchableOpacity
                                        style={[styles.actionButton, { backgroundColor: isPublished ? '#FEE2E2' : '#DCFCE7' }]}
                                        onPress={handlePublish}
                                    >
                                        <Text style={{ color: isPublished ? '#DC2626' : '#166534', fontWeight: '600' }}>
                                            {isPublished ? 'Unpublish' : 'Publish'}
                                        </Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity style={styles.actionButton} onPress={() => setConfigModalVisible(true)}>
                                        <Text style={styles.actionButtonText}>⚙️ Init</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity style={[styles.actionButton, { backgroundColor: '#e0e7ff' }]} onPress={() => setBatchesModalVisible(true)}>
                                        <Text style={[styles.actionButtonText, { color: colors.primary }]}>👥 Batches</Text>
                                    </TouchableOpacity>
                                </ScrollView>
                            </View>
                        </View>

                        {loading ? <ActivityIndicator size="large" color={colors.primary} /> :
                            periodSlots.length === 0 ? (
                                <View style={styles.emptyState}>
                                    <Text style={styles.emptyStateText}>No slots configured.</Text>
                                    <Text style={styles.emptyStateSubtext}>Tap Init to generate standard slots.</Text>
                                </View>
                            ) : (
                                <ScrollView horizontal>
                                    <View>
                                        {/* Header Row (Slots) - CLICKABLE */}
                                        <View>
                                            {/* Days Rows with Independent Slots */}
                                            {DAYS.map((day, dayIndex) => {
                                                // Filter slots for this specific day
                                                const daySlots = periodSlots.filter(s => s.day === dayIndex).sort((a, b) => a.number - b.number);

                                                return (
                                                    <View key={day} style={{ flexDirection: 'row', marginBottom: 10 }}>
                                                        {/* Day Name Column */}
                                                        <View style={[styles.dayColumn, { height: 'auto', minHeight: 120, justifyContent: 'center' }]}>
                                                            <Text style={styles.dayText}>{day.substring(0, 3)}</Text>
                                                        </View>

                                                        {/* Slots for this Day */}
                                                        {daySlots.map(slot => {
                                                            const cellEntries = getEntriesForCell(dayIndex, slot.id);
                                                            const isBreak = slot.type === 'break' || slot.type === 'lunch';

                                                            return (
                                                                <TouchableOpacity
                                                                    key={slot.id}
                                                                    style={[styles.cell, {
                                                                        width: 110,
                                                                        height: 'auto',
                                                                        minHeight: 120,
                                                                        backgroundColor: isBreak ? colors.background : colors.surfaceLight,
                                                                        padding: 4,
                                                                        borderWidth: 1,
                                                                        borderColor: colors.border
                                                                    }]}
                                                                    onPress={() => isBreak ? handleSlotPress(slot) : handleCellPress(dayIndex, slot)}
                                                                    onLongPress={() => handleSlotPress(slot)} // Long press to edit slot itself
                                                                >
                                                                    {/* Slot Header Info (Name & Time) */}
                                                                    <View style={{ borderBottomWidth: 1, borderBottomColor: colors.border, marginBottom: 4, paddingBottom: 2 }}>
                                                                        <Text style={{ fontSize: 11, fontWeight: 'bold', color: isBreak ? colors.textMuted : colors.text }}>{slot.name}</Text>
                                                                        <Text style={{ fontSize: 10, color: colors.textSecondary }}>{slot.start}-{slot.end}</Text>
                                                                    </View>

                                                                    {/* Entries Content */}
                                                                    <ScrollView nestedScrollEnabled style={{ flex: 1 }}>
                                                                        {cellEntries && cellEntries.length > 0 ? (
                                                                            cellEntries.map((entry, idx) => (
                                                                                <View key={entry.id || idx} style={{
                                                                                    marginBottom: 4,
                                                                                    backgroundColor: entry.batch ? colors.primary + '20' : 'transparent',
                                                                                    borderRadius: 4,
                                                                                    padding: 2
                                                                                }}>
                                                                                    {entry.batch && <Text style={{ fontSize: 9, fontWeight: 'bold', color: colors.primaryLight }}>[{entry.batch}]</Text>}
                                                                                    <Text style={styles.cellSubject}>{entry.subject_name || 'No Subject'}</Text>
                                                                                    <Text style={styles.cellTeacher}>{entry.teacher_name || 'No Teacher'}</Text>
                                                                                    {entry.room && <Text style={styles.cellRoom}>{entry.room}</Text>}
                                                                                </View>
                                                                            ))
                                                                        ) : (
                                                                            !isBreak && (
                                                                                <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', opacity: 0.5 }}>
                                                                                    <Text style={{ color: colors.primary, fontSize: 10, fontWeight: 'bold' }}>+ Add Class</Text>
                                                                                </View>
                                                                            )
                                                                        )}
                                                                    </ScrollView>
                                                                </TouchableOpacity>
                                                            );
                                                        })}

                                                        {/* Add Slot Button (Disabled for now as UI logic is tricky for specific day insertion without context, but user asked for "Insert Between" which is Slot Action) */}
                                                    </View>
                                                );
                                            })}
                                        </View>
                                    </View>
                                </ScrollView>
                            )}
                    </View>
                )}
            </ScrollView>

            {/* --- MODALS --- */}

            {/* Slot Options Modal */}
            <Modal visible={slotOptionsModalVisible} transparent animationType="slide">
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <ScrollView contentContainerStyle={{ paddingBottom: 20 }}>
                            <Text style={styles.modalTitle}>{insertMode ? "Insert New Slot After" : `Edit Slot: ${selectedSlot?.name}`}</Text>

                            {/* Name Input */}
                            <Text style={styles.label}>Name</Text>
                            <TextInput style={styles.input} value={slotForm.name} onChangeText={t => setSlotForm({ ...slotForm, name: t })} placeholder={insertMode ? "New Slot Name" : ""} />

                            {/* Duration Input */}
                            <Text style={styles.label}>Duration (mins)</Text>
                            <TextInput style={styles.input} value={slotForm.duration} keyboardType="numeric" onChangeText={handleDurationChange} />

                            {/* Time Inputs (Only for Edit - Insert calculates auto) */}
                            {!insertMode && (
                                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                                    <View style={{ flex: 1, marginRight: 5 }}>
                                        <Text style={styles.label}>Start Time (HH:mm)</Text>
                                        <TextInput style={styles.input} value={slotForm.startTime} onChangeText={handleStartTimeChange} placeholder="09:00" />
                                    </View>
                                    <View style={{ flex: 1, marginLeft: 5 }}>
                                        <Text style={styles.label}>End Time (HH:mm)</Text>
                                        <TextInput style={styles.input} value={slotForm.endTime} onChangeText={handleEndTimeChange} placeholder="10:00" />
                                    </View>
                                </View>
                            )}

                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 15 }}>
                                <TouchableOpacity style={[styles.typeBtn, slotForm.type === 'period' && styles.typeBtnSel]} onPress={() => setSlotForm({ ...slotForm, type: 'period', duration: '45' })}><Text>Period</Text></TouchableOpacity>
                                <TouchableOpacity style={[styles.typeBtn, slotForm.type === 'lunch' && styles.typeBtnSel]} onPress={() => setSlotForm({ ...slotForm, type: 'lunch', duration: '45' })}><Text>Lunch</Text></TouchableOpacity>
                                <TouchableOpacity style={[styles.typeBtn, slotForm.type === 'break' && styles.typeBtnSel]} onPress={() => setSlotForm({ ...slotForm, type: 'break', duration: '5' })}><Text>Break</Text></TouchableOpacity>
                            </View>

                            {insertMode ? (
                                <View>
                                    <TouchableOpacity style={styles.primaryButton} onPress={handleInsertSlot}><Text style={styles.buttonText}>Confirm Insert</Text></TouchableOpacity>
                                    <TouchableOpacity style={[styles.secondaryButton, { marginTop: 10 }]} onPress={() => setInsertMode(false)}><Text>Back to Edit</Text></TouchableOpacity>
                                </View>
                            ) : showSplitInput ? (
                                <View style={{ backgroundColor: '#f9f9f9', padding: 10, borderRadius: 8, marginBottom: 10 }}>
                                    <Text style={styles.label}>First Part Duration (mins):</Text>
                                    <TextInput style={styles.input} value={splitDuration} keyboardType="numeric" placeholder="e.g. 30" onChangeText={setSplitDuration} />
                                    <TouchableOpacity style={styles.primaryButton} onPress={handleSplitSlot}><Text style={styles.buttonText}>Confirm Split</Text></TouchableOpacity>
                                    <TouchableOpacity onPress={() => setShowSplitInput(false)} style={{ alignItems: 'center', marginTop: 10 }}><Text style={{ color: 'red' }}>Cancel Split</Text></TouchableOpacity>
                                </View>
                            ) : (
                                <View>
                                    <TouchableOpacity style={styles.primaryButton} onPress={handleUpdateSlot}><Text style={styles.buttonText}>Update Slot</Text></TouchableOpacity>

                                    {/* Insert Button */}
                                    <TouchableOpacity
                                        style={[styles.secondaryButton, { backgroundColor: '#dcfce7', marginTop: 10 }]}
                                        onPress={() => {
                                            setInsertMode(true);
                                            const currentDur = getDuration(selectedSlot?.start, selectedSlot?.end) || 60;
                                            setSlotForm({ ...slotForm, name: 'New Slot', duration: String(currentDur), type: 'period' });
                                        }}
                                    >
                                        <Text style={{ color: '#166534', fontWeight: 'bold' }}>➕ Insert Slot After</Text>
                                    </TouchableOpacity>

                                    <TouchableOpacity style={[styles.secondaryButton, { backgroundColor: '#e0e7ff', marginTop: 10 }]} onPress={() => setShowSplitInput(true)}><Text style={{ color: colors.primary, fontWeight: 'bold' }}>✂️ Split Slot</Text></TouchableOpacity>
                                    <TouchableOpacity style={[styles.secondaryButton, { backgroundColor: '#fef3c7', marginTop: 10 }]} onPress={handleMergeWithNext}><Text style={{ color: '#92400e', fontWeight: 'bold' }}>🔗 Merge with Next</Text></TouchableOpacity>
                                    <TouchableOpacity style={[styles.secondaryButton, { marginTop: 10 }]} onPress={handleDeleteSlot}><Text style={{ color: 'red' }}>🗑️ Delete Slot</Text></TouchableOpacity>
                                </View>
                            )}
                            <TouchableOpacity style={{ marginTop: 15, alignItems: 'center' }} onPress={() => setSlotOptionsModalVisible(false)}><Text style={styles.textSecondary}>Close</Text></TouchableOpacity>
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            {/* Manage Batches Modal */}
            <Modal visible={batchesModalVisible} transparent animationType="fade">
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <ScrollView contentContainerStyle={{ paddingBottom: 20 }}>
                            <Text style={styles.modalTitle}>Manage Batches / Sub-Groups</Text>
                            <Text style={{ fontSize: 12, color: colors.textSecondary, marginBottom: 10 }}>
                                Define sub-groups for this section (e.g. A1, A2). These can be assigned to lab slots.
                            </Text>

                            <View style={{ maxHeight: 200, marginBottom: 15 }}>
                                <ScrollView nestedScrollEnabled>
                                    {sectionBatches.map(batch => (
                                        <View key={batch} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#eee' }}>
                                            <Text style={{ fontWeight: 'bold' }}>{batch}</Text>
                                            <TouchableOpacity onPress={() => handleDeleteBatch(batch)}>
                                                <Text style={{ color: 'red' }}>Delete</Text>
                                            </TouchableOpacity>
                                        </View>
                                    ))}
                                </ScrollView>
                            </View>

                            <Text style={styles.label}>Add New Batch</Text>
                            <View style={{ flexDirection: 'row', gap: 10, marginBottom: 15 }}>
                                <TextInput
                                    style={[styles.input, { flex: 1, marginBottom: 0 }]}
                                    value={newBatchName}
                                    onChangeText={setNewBatchName}
                                    placeholder="e.g. B3"
                                />
                                <TouchableOpacity style={[styles.primaryButton, { width: 80 }]} onPress={handleAddBatch}>
                                    <Text style={styles.buttonText}>Add</Text>
                                </TouchableOpacity>
                            </View>

                            <TouchableOpacity style={styles.secondaryButton} onPress={() => setBatchesModalVisible(false)}>
                                <Text>Close</Text>
                            </TouchableOpacity>
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            {/* Other Modals (Branch, Year, Section, Config, Edit Entry) kept simple/same logic */}

            {/* Generic Selection Modal (Subjects/Teachers) */}
            <Modal visible={selectionModalVisible} transparent animationType="slide">
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalContent, { height: '80%' }]}>
                        <Text style={styles.modalTitle}>Select {selectionType === 'subject' ? 'Subject' : 'Teacher'}</Text>

                        <ScrollView contentContainerStyle={{ paddingBottom: 20 }}>
                            {selectionType === 'subject' ? (
                                subjects.map(s => (
                                    <TouchableOpacity
                                        key={s.id}
                                        style={{
                                            padding: 15,
                                            backgroundColor: editForm.subjectId === s.id ? '#e0e7ff' : '#f9fafb',
                                            borderRadius: 8,
                                            marginBottom: 8,
                                            borderLeftWidth: 4,
                                            borderLeftColor: editForm.subjectId === s.id ? colors.primary : '#ddd'
                                        }}
                                        onPress={() => {
                                            setEditForm({ ...editForm, subjectId: s.id });
                                            setSelectionModalVisible(false);
                                        }}
                                    >
                                        <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#1f2937' }}>{s.name}</Text>
                                        <Text style={{ fontSize: 12, color: '#6b7280' }}>Code: {s.code}</Text>
                                    </TouchableOpacity>
                                ))
                            ) : (
                                teachers.map(t => (
                                    <TouchableOpacity
                                        key={t.id}
                                        style={{
                                            padding: 15,
                                            backgroundColor: editForm.teacherId === t.id ? '#e0e7ff' : '#f9fafb',
                                            borderRadius: 8,
                                            marginBottom: 8,
                                            borderLeftWidth: 4,
                                            borderLeftColor: editForm.teacherId === t.id ? colors.primary : '#ddd'
                                        }}
                                        onPress={() => {
                                            setEditForm({ ...editForm, teacherId: t.id });
                                            setSelectionModalVisible(false);
                                        }}
                                    >
                                        <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#1f2937' }}>{t.name}</Text>
                                        {t.department && <Text style={{ fontSize: 12, color: '#6b7280' }}>Dept: {t.department}</Text>}
                                    </TouchableOpacity>
                                ))
                            )}
                        </ScrollView>

                        <TouchableOpacity style={[styles.secondaryButton, { marginTop: 10 }]} onPress={() => setSelectionModalVisible(false)}>
                            <Text>Close</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>
            <Modal visible={branchModalVisible} transparent animationType="slide">
                <View style={styles.modalOverlay}><View style={styles.modalContent}><Text style={styles.modalTitle}>Select Branch</Text>{branches.map(b => (
                    <TouchableOpacity key={b.id} style={styles.modalItem} onPress={() => { setSelectedBranch(b); setBranchModalVisible(false); }}><Text>{b.name}</Text></TouchableOpacity>
                ))}</View></View>
            </Modal>
            <Modal visible={yearModalVisible} transparent animationType="slide">
                <View style={styles.modalOverlay}><View style={styles.modalContent}><Text style={styles.modalTitle}>Select Year</Text>{YEARS.map(y => (
                    <TouchableOpacity key={y} style={styles.modalItem} onPress={() => { setSelectedYear(y); setYearModalVisible(false); }}><Text>{y}</Text></TouchableOpacity>
                ))}</View></View>
            </Modal>
            <Modal visible={sectionModalVisible} transparent animationType="slide">
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>Select Section</Text>
                        <Text style={{ fontSize: 12, color: '#666', textAlign: 'center', marginBottom: 10 }}>
                            ✅ Active  ⚠️ Configured  ⚪ Empty
                        </Text>
                        {availableSections.map(s => (
                            <TouchableOpacity key={s} style={styles.modalItem} onPress={() => { setSelectedSection(s); setSectionModalVisible(false); }}>
                                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                                    <Text style={{ fontWeight: 'bold', fontSize: 16 }}>{s}</Text>
                                    <View style={{ alignItems: 'flex-end' }}>
                                        <Text>{getStatusIcon(s)}</Text>
                                        <Text style={{ fontSize: 10, color: '#888' }}>{getStatusText(s)}</Text>
                                    </View>
                                </View>
                            </TouchableOpacity>
                        ))}
                    </View>
                </View>
            </Modal>

            {/* Config Modal */}
            <Modal visible={configModalVisible} transparent animationType="fade">
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>Initialize Timetable</Text>
                        <Text style={{ color: 'red', fontSize: 12, marginBottom: 10 }}>Warning: This will clear existing entries!</Text>
                        <Text style={styles.label}>Start Time</Text>
                        <TextInput style={styles.input} value={config.startTime} onChangeText={t => setConfig({ ...config, startTime: t })} />
                        <Text style={styles.label}>Period Duration (mins)</Text>
                        <TextInput style={styles.input} value={config.duration} keyboardType="numeric" onChangeText={t => setConfig({ ...config, duration: t })} />
                        <Text style={styles.label}>Break Duration (mins)</Text>
                        <TextInput style={styles.input} value={config.breakDuration} keyboardType="numeric" onChangeText={t => setConfig({ ...config, breakDuration: t })} />

                        <View style={{ marginBottom: 10 }}>
                            <Text style={styles.label}>Periods Before Lunch</Text>
                            <TextInput style={styles.input} value={config.pbl} keyboardType="numeric" onChangeText={t => setConfig({ ...config, pbl: t, pbb: '0' })} />
                            <Text style={{ fontSize: 11, color: '#666' }}>Same number of periods will be added after lunch automatically.</Text>
                        </View>

                        <TouchableOpacity style={styles.primaryButton} onPress={handleInitialize}><Text style={styles.buttonText}>Generate</Text></TouchableOpacity>
                        <TouchableOpacity style={styles.secondaryButton} onPress={() => setConfigModalVisible(false)}><Text>Cancel</Text></TouchableOpacity>
                    </View>
                </View>
            </Modal>

            {/* Edit Entry Modal */}
            <Modal visible={editModalVisible} transparent animationType="fade">
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <ScrollView contentContainerStyle={{ paddingBottom: 20 }}>
                            <Text style={styles.modalTitle}>Assign Class</Text>
                            <Text style={styles.label}>Subject</Text>
                            <TouchableOpacity
                                style={[styles.input, { justifyContent: 'center', backgroundColor: '#f9f9f9' }]}
                                onPress={() => { setSelectionType('subject'); setSelectionModalVisible(true); }}
                            >
                                <Text style={{ fontSize: 16, color: editForm.subjectId ? colors.textPrimary : colors.textSecondary }}>
                                    {editForm.subjectId ? (subjects.find(s => s.id === editForm.subjectId)?.name || 'Unknown Subject') : 'Select Subject'}
                                </Text>
                            </TouchableOpacity>

                            <Text style={styles.label}>Teacher</Text>
                            <TouchableOpacity
                                style={[styles.input, { justifyContent: 'center', backgroundColor: '#f9f9f9' }]}
                                onPress={() => { setSelectionType('teacher'); setSelectionModalVisible(true); }}
                            >
                                <Text style={{ fontSize: 16, color: editForm.teacherId ? colors.textPrimary : colors.textSecondary }}>
                                    {editForm.teacherId ? (teachers.find(t => t.id === editForm.teacherId)?.name || 'Unknown Teacher') : 'Select Teacher'}
                                </Text>
                            </TouchableOpacity>
                            <Text style={styles.label}>Batch / Sub-Group</Text>
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 10 }}>
                                {['All', ...sectionBatches].map(b => (
                                    <TouchableOpacity
                                        key={b}
                                        style={[styles.typeBtn, { marginRight: 5, marginBottom: 5 }, (editForm.batch === (b === 'All' ? null : b)) && styles.typeBtnSel]}
                                        onPress={() => {
                                            const batchVal = b === 'All' ? null : b;
                                            const existing = entries.find(e => e.day === selectedCell.day && e.slot_id === selectedCell.slotId && e.batch === batchVal);
                                            setEditForm({
                                                ...editForm,
                                                batch: batchVal,
                                                subjectId: existing ? existing.subject_id : null,
                                                teacherId: existing ? existing.teacher_id : null,
                                                room: existing ? existing.room : ''
                                            });
                                        }}
                                    >
                                        <Text>{b}</Text>
                                    </TouchableOpacity>
                                ))}
                            </View>

                            <Text style={styles.label}>Room</Text>
                            <TextInput style={styles.input} value={editForm.room} onChangeText={t => setEditForm({ ...editForm, room: t })} placeholder="Room No." />
                            <TouchableOpacity style={styles.primaryButton} onPress={handleSaveEntry}><Text style={styles.buttonText}>Save</Text></TouchableOpacity>
                            <TouchableOpacity style={styles.secondaryButton} onPress={() => setEditModalVisible(false)}><Text>Cancel</Text></TouchableOpacity>
                        </ScrollView>
                    </View>
                </View>
            </Modal>

        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    header: { flexDirection: 'row', alignItems: 'center', padding: spacing.md, backgroundColor: colors.surface, ...shadows.sm },
    backButton: { padding: spacing.sm, marginRight: spacing.sm },
    backButtonText: { fontSize: 24, color: colors.text },
    headerTitle: { fontSize: 20, fontWeight: 'bold', color: colors.text },
    card: { backgroundColor: colors.surface, padding: spacing.md, borderRadius: borderRadius.md, marginBottom: spacing.md, ...shadows.sm },
    selectorRow: { flexDirection: 'row', justifyContent: 'space-between' },
    selector: { flex: 1, padding: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.sm, marginRight: spacing.xs, alignItems: 'center' },
    selectorLabel: { fontSize: 10, color: colors.textSecondary },
    selectorValue: { fontWeight: '600', color: colors.primary },
    sectionTitle: { fontSize: 18, fontWeight: 'bold', color: colors.text, marginBottom: spacing.sm },
    actionButton: { backgroundColor: colors.secondary, padding: spacing.sm, borderRadius: borderRadius.sm },
    actionButtonText: { color: colors.background, fontWeight: 'bold' },
    emptyState: { padding: spacing.xl, alignItems: 'center' },
    emptyStateText: { fontSize: 16, color: colors.textSecondary },
    emptyStateSubtext: { fontSize: 12, color: colors.textMuted, marginTop: 5 },

    // Grid
    headerCell: { height: 50, justifyContent: 'center', alignItems: 'center', borderRightWidth: 1, borderColor: colors.border, padding: 2 },
    headerCellText: { fontWeight: 'bold', fontSize: 12, textAlign: 'center', color: colors.text },
    headerTimeText: { fontSize: 10, color: colors.textSecondary },
    dayColumn: { width: 40, justifyContent: 'center', alignItems: 'center', borderRightWidth: 1, borderBottomWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
    dayText: { fontWeight: 'bold', fontSize: 12, color: colors.text },
    cell: { width: 100, height: 70, padding: 2, justifyContent: 'center', alignItems: 'center', borderRightWidth: 1, borderBottomWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceLight },
    breakCell: { width: 100, backgroundColor: colors.background, borderRightWidth: 1, borderBottomWidth: 1, borderColor: colors.border },
    cellSubject: { fontSize: 11, fontWeight: 'bold', textAlign: 'center', color: colors.primaryLight },
    cellTeacher: { fontSize: 10, textAlign: 'center', color: colors.textSecondary },
    cellRoom: { fontSize: 9, color: colors.textMuted, textAlign: 'center' },
    cellPlaceholder: { fontSize: 24, color: colors.border },

    // Modal
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: spacing.lg },
    modalContent: { backgroundColor: colors.surface, padding: spacing.lg, borderRadius: borderRadius.md, maxHeight: '80%', borderWidth: 1, borderColor: colors.border },
    modalTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: spacing.md, textAlign: 'center', color: colors.text },
    modalItem: { padding: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
    selectedItem: { backgroundColor: colors.primary + '20' },
    input: { borderWidth: 1, borderColor: colors.border, borderRadius: borderRadius.sm, padding: spacing.sm, marginBottom: spacing.md, backgroundColor: colors.background, color: colors.text },
    label: { fontSize: 12, marginBottom: 4, color: colors.textSecondary },
    primaryButton: { backgroundColor: colors.primary, padding: spacing.md, borderRadius: borderRadius.sm, alignItems: 'center', marginTop: spacing.md },
    secondaryButton: { padding: spacing.md, alignItems: 'center', marginTop: spacing.sm },
    buttonText: { color: '#FFF', fontWeight: 'bold' },
    typeBtn: { flex: 0.32, padding: 10, borderWidth: 1, borderColor: colors.border, alignItems: 'center', borderRadius: 5 },
    typeBtnSel: { backgroundColor: colors.primary + '40', borderColor: colors.primary },
    textSecondary: { color: colors.textSecondary }
});

export default TimetableScreen;

