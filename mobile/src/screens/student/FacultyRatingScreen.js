import React, { useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TextInput,
    TouchableOpacity,
    SafeAreaView,
    StatusBar,
    ActivityIndicator,
    Alert
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import { submitFacultyRating, getStudentSession } from '../../services/api';

const FacultyRatingScreen = ({ route, navigation }) => {
    const { classId, subjectName, teacherName, teacherId } = route.params || {};
    const [rating, setRating] = useState(0);
    const [comment, setComment] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async () => {
        if (rating === 0) {
            Alert.alert("Rating Required", "Please select a star rating.");
            return;
        }

        setLoading(true);
        try {
            const session = await getStudentSession();
            if (!session) {
                Alert.alert("Error", "Session expired.");
                return;
            }

            // Student ID from session
            const studentId = session.studentId;

            await submitFacultyRating({
                class_id: classId,
                student_id: studentId,
                teacher_id: teacherId,
                rating: rating,
                comment: comment
            });

            Alert.alert("Success", "Thank you for your feedback!", [
                { text: "OK", onPress: () => navigation.goBack() }
            ]);
        } catch (error) {
            console.error(error);
            Alert.alert("Error", "Failed to submit rating.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="light-content" />

            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <Ionicons name="arrow-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Rate Class</Text>
            </View>

            <View style={styles.content}>
                <View style={styles.infoCard}>
                    <Text style={styles.subjectText}>{subjectName || "Class Session"}</Text>
                    <Text style={styles.teacherText}>{teacherName || "Faculty"}</Text>
                    <Text style={styles.subtext}>How was today's class?</Text>
                </View>

                <View style={styles.starsContainer}>
                    {[1, 2, 3, 4, 5].map((star) => (
                        <TouchableOpacity key={star} onPress={() => setRating(star)}>
                            <Ionicons
                                name={star <= rating ? "star" : "star-outline"}
                                size={40}
                                color={star <= rating ? "#FFD700" : colors.textMuted}
                                style={styles.star}
                            />
                        </TouchableOpacity>
                    ))}
                </View>

                <View style={styles.inputContainer}>
                    <Text style={styles.label}>Comments (Optional)</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="Share your thoughts..."
                        placeholderTextColor={colors.textMuted}
                        multiline
                        numberOfLines={4}
                        value={comment}
                        onChangeText={setComment}
                    />
                </View>

                <TouchableOpacity
                    style={[styles.submitButton, loading && styles.disabledButton]}
                    onPress={handleSubmit}
                    disabled={loading}
                >
                    <LinearGradient
                        colors={colors.primaryGradient}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.gradient}
                    >
                        {loading ? (
                            <ActivityIndicator color="#FFF" />
                        ) : (
                            <Text style={styles.submitText}>Submit Feedback</Text>
                        )}
                    </LinearGradient>
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: spacing.lg,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    backButton: {
        marginRight: spacing.md,
    },
    headerTitle: {
        ...typography.h2,
        color: colors.text,
    },
    content: {
        padding: spacing.lg,
    },
    infoCard: {
        marginBottom: spacing.xxl,
        alignItems: 'center',
    },
    subjectText: {
        ...typography.h1,
        color: colors.primary,
        marginBottom: spacing.xs,
    },
    teacherText: {
        ...typography.body,
        color: colors.text,
        marginBottom: spacing.md,
    },
    subtext: {
        ...typography.bodySmall,
        color: colors.textSecondary,
    },
    starsContainer: {
        flexDirection: 'row',
        justifyContent: 'center',
        marginBottom: spacing.xxl,
    },
    star: {
        marginHorizontal: spacing.sm,
        // glow effect could be added here
    },
    inputContainer: {
        marginBottom: spacing.xxl,
    },
    label: {
        ...typography.bodyBold,
        color: colors.text,
        marginBottom: spacing.sm,
    },
    input: {
        backgroundColor: colors.card,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        color: colors.text,
        textAlignVertical: 'top',
        height: 120,
        borderWidth: 1,
        borderColor: colors.border,
    },
    submitButton: {
        borderRadius: borderRadius.lg,
        overflow: 'hidden',
        ...shadows.md,
    },
    disabledButton: {
        opacity: 0.7,
    },
    gradient: {
        paddingVertical: spacing.lg,
        alignItems: 'center',
    },
    submitText: {
        color: '#FFF',
        fontSize: 18,
        fontWeight: 'bold',
    },
});

export default FacultyRatingScreen;
