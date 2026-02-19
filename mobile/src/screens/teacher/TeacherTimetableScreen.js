import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    StatusBar,
    SafeAreaView,
    ActivityIndicator,
} from 'react-native';
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import { getTeacherTimetable, checkTeacherTimetableVersion } from '../../services/api';
import { useFocusEffect } from '@react-navigation/native';

const TeacherTimetableScreen = ({ navigation }) => {
    const [loading, setLoading] = useState(true);
    const [schedule, setSchedule] = useState([]);
    const timetableVersionRef = useRef(0);
    const pollingIntervalRef = useRef(null);

    useEffect(() => {
        loadSchedule();
    }, []);

    // Refresh schedule when screen gains focus
    useFocusEffect(
        useCallback(() => {
            loadSchedule();

            // Start polling for timetable version changes every 30 seconds
            pollingIntervalRef.current = setInterval(async () => {
                try {
                    const data = await checkTeacherTimetableVersion();
                    if (data.version !== timetableVersionRef.current && timetableVersionRef.current !== 0) {
                        loadSchedule();
                    }
                } catch (e) {
                    // Silently ignore polling errors
                }
            }, 30000);

            return () => {
                if (pollingIntervalRef.current) {
                    clearInterval(pollingIntervalRef.current);
                    pollingIntervalRef.current = null;
                }
            };
        }, [])
    );

    const loadSchedule = async () => {
        try {
            const data = await getTeacherTimetable();
            setSchedule(data.schedule || []);
            // Track version for auto-refresh polling
            if (data.version !== undefined) {
                timetableVersionRef.current = data.version;
            }
        } catch (error) {
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    const getDayName = (dayIndex) => {
        const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
        return days[dayIndex] || 'Unknown';
    };

    // Group by Day
    const groupedSchedule = schedule.reduce((acc, curr) => {
        const day = curr.day;
        if (!acc[day]) acc[day] = [];
        acc[day].push(curr);
        return acc;
    }, {});

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="dark-content" backgroundColor={colors.background} />
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <Text style={styles.backButtonText}>←</Text>
                </TouchableOpacity>
                <Text style={styles.headerTitle}>My Teaching Schedule</Text>
            </View>

            {loading ? (
                <View style={styles.loadingContainer}>
                    <ActivityIndicator size="large" color={colors.teacher} />
                </View>
            ) : schedule.length === 0 ? (
                <View style={styles.emptyState}>
                    <Text style={styles.emptyText}>No classes scheduled.</Text>
                </View>
            ) : (
                <ScrollView contentContainerStyle={styles.scrollContent}>
                    {Object.keys(groupedSchedule).sort().map(dayIndex => (
                        <View key={dayIndex} style={styles.daySection}>
                            <View style={styles.dayHeader}>
                                <Text style={styles.dayHeaderText}>{getDayName(parseInt(dayIndex))}</Text>
                            </View>
                            {groupedSchedule[dayIndex].map((cls, idx) => (
                                <View key={idx} style={styles.classCard}>
                                    <View style={styles.timeColumn}>
                                        <Text style={styles.timeText}>{cls.start_time}</Text>
                                        <Text style={styles.endTimeText}>{cls.end_time}</Text>
                                    </View>
                                    <View style={styles.infoColumn}>
                                        <Text style={styles.subjectText}>{cls.subject}</Text>
                                        <Text style={styles.detailText}>{cls.section}</Text>
                                        <Text style={styles.roomText}>{cls.slot_name} • {cls.room || 'No Room'}</Text>
                                    </View>
                                </View>
                            ))}
                        </View>
                    ))}
                </ScrollView>
            )}
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    header: { flexDirection: 'row', alignItems: 'center', padding: spacing.md, backgroundColor: colors.surface, ...shadows.sm },
    backButton: { padding: spacing.sm, marginRight: spacing.sm },
    backButtonText: { fontSize: 24, color: colors.text },
    headerTitle: { fontSize: 20, fontWeight: 'bold', color: colors.text },
    loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    scrollContent: { padding: spacing.md },
    emptyState: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.xl },
    emptyText: { color: colors.textSecondary, fontSize: 16 },

    daySection: { marginBottom: spacing.lg },
    dayHeader: { backgroundColor: colors.teacher + '20', padding: spacing.sm, borderRadius: borderRadius.sm, marginBottom: spacing.sm },
    dayHeaderText: { color: colors.teacher, fontWeight: 'bold', fontSize: 16 },

    classCard: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: borderRadius.md, padding: spacing.md, marginBottom: spacing.sm, ...shadows.sm },
    timeColumn: { width: 70, borderRightWidth: 1, borderColor: colors.border, justifyContent: 'center', marginRight: spacing.md },
    timeText: { fontWeight: 'bold', fontSize: 14, color: colors.text },
    endTimeText: { fontSize: 12, color: colors.textMuted },

    infoColumn: { flex: 1, justifyContent: 'center' },
    subjectText: { fontWeight: 'bold', fontSize: 16, color: colors.text },
    detailText: { fontSize: 14, color: colors.textSecondary, marginTop: 2 },
    roomText: { fontSize: 12, color: colors.textMuted, marginTop: 4 }
});

export default TeacherTimetableScreen;
