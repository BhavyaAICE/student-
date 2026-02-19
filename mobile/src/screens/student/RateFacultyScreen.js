import React, { useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    TextInput,
    ScrollView,
    StatusBar,
    SafeAreaView,
    ActivityIndicator,
    Alert,
    Animated,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { colors, spacing, borderRadius, typography, shadows } from '../../styles/theme';
import { submitFacultyRating, getStudentSession } from '../../services/api';

const RateFacultyScreen = ({ route, navigation }) => {
    const { classData, onSubmitSuccess } = route.params || {};

    const [rating, setRating] = useState(0);
    const [hoveredRating, setHoveredRating] = useState(0);
    const [comment, setComment] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const handleStarPress = (value) => {
        setRating(value);
    };

    const handleSubmit = async () => {
        if (rating === 0) {
            Alert.alert('Rating Required', 'Please rate the faculty before submitting');
            return;
        }

        setSubmitting(true);
        try {
            // Get student ID from session
            const session = await getStudentSession();

            if (!session || !session.studentId) {
                Alert.alert('Error', 'Student information not found. Please login again.');
                setSubmitting(false);
                return;
            }

            await submitFacultyRating({
                student_id: session.studentId,
                class_id: classData.class_id,
                teacher_id: classData.teacher_id,
                rating: rating,
                comment: comment.trim() || null
            });

            Alert.alert('Success', 'Thank you for your feedback!', [
                {
                    text: 'OK',
                    onPress: () => {
                        if (onSubmitSuccess) onSubmitSuccess();
                        navigation.goBack();
                    }
                }
            ]);
        } catch (error) {
            console.error('Rating submission error:', error);
            Alert.alert('Error', error.response?.data?.detail || 'Failed to submit rating. Please try again');
        } finally {
            setSubmitting(false);
        }
    };

    const getRatingColor = () => {
        if (rating >= 8) return colors.success;
        if (rating >= 5) return colors.warning;
        return colors.error;
    };

    const getRatingText = () => {
        if (rating === 0) return 'Tap stars to rate';
        if (rating <= 3) return 'Needs Improvement';
        if (rating <= 5) return 'Average';
        if (rating <= 7) return 'Good';
        if (rating <= 9) return 'Excellent';
        return 'Outstanding!';
    };

    const renderStars = () => {
        const stars = [];
        for (let i = 1; i <= 10; i++) {
            const isFilled = i <= (hoveredRating || rating);
            stars.push(
                <TouchableOpacity
                    key={i}
                    onPress={() => handleStarPress(i)}
                    onPressIn={() => setHoveredRating(i)}
                    onPressOut={() => setHoveredRating(0)}
                    style={styles.starButton}
                >
                    <Text style={[styles.star, isFilled && styles.starFilled]}>
                        {isFilled ? '★' : '☆'}
                    </Text>
                </TouchableOpacity>
            );
        }
        return stars;
    };

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor={colors.background} />

            <ScrollView style={styles.scrollView} contentContainerStyle={styles.content}>
                {/* Header */}
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => navigation.goBack()}>
                        <Text style={styles.backText}>← Back</Text>
                    </TouchableOpacity>
                    <Text style={styles.title}>⭐ Rate Your Faculty</Text>
                </View>

                {/* Faculty Info Card */}
                <View style={styles.infoCard}>
                    <View style={styles.teacherIcon}>
                        <Text style={styles.teacherIconText}>👨‍🏫</Text>
                    </View>
                    <Text style={styles.teacherName}>{classData?.teacher_name || 'Faculty Name'}</Text>
                    <Text style={styles.subjectName}>{classData?.subject_name || 'Subject'}</Text>
                    <View style={styles.metaRow}>
                        <Text style={styles.metaText}>
                            {classData?.study_year || '2nd Year'} • Section {classData?.section || 'A'}
                        </Text>
                    </View>
                    {classData?.date && (
                        <Text style={styles.dateText}>📅 {classData.date}</Text>
                    )}
                </View>

                {/* Rating Section */}
                <View style={styles.ratingSection}>
                    <Text style={styles.questionText}>How was today's class?</Text>

                    {/* Stars */}
                    <View style={styles.starsContainer}>
                        {renderStars()}
                    </View>

                    {/* Rating Value Display */}
                    <View style={[styles.ratingDisplay, { backgroundColor: getRatingColor() + '20' }]}>
                        <Text style={[styles.ratingValue, { color: getRatingColor() }]}>
                            {rating}/10
                        </Text>
                        <Text style={[styles.ratingLabel, { color: getRatingColor() }]}>
                            {getRatingText()}
                        </Text>
                    </View>

                    {/* Slider */}
                    <View style={styles.sliderContainer}>
                        <View style={styles.sliderTrack}>
                            <View
                                style={[
                                    styles.sliderFill,
                                    {
                                        width: `${(rating / 10) * 100}%`,
                                        backgroundColor: getRatingColor()
                                    }
                                ]}
                            />
                        </View>
                        <View style={styles.sliderLabels}>
                            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(num => (
                                <TouchableOpacity
                                    key={num}
                                    onPress={() => setRating(num)}
                                    style={styles.sliderLabel}
                                >
                                    <Text style={[
                                        styles.sliderLabelText,
                                        rating >= num && styles.sliderLabelActive
                                    ]}>
                                        {num}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    </View>
                </View>

                {/* Comment Section */}
                <View style={styles.commentSection}>
                    <Text style={styles.commentLabel}>💬 Share your thoughts (Optional)</Text>
                    <TextInput
                        style={styles.commentInput}
                        placeholder="What did you like or what could be improved?"
                        placeholderTextColor={colors.textMuted}
                        value={comment}
                        onChangeText={setComment}
                        multiline
                        numberOfLines={4}
                        maxLength={500}
                    />
                    <Text style={styles.charCount}>{comment.length}/500</Text>
                </View>

                {/* Submit Button */}
                <TouchableOpacity
                    style={[
                        styles.submitButton,
                        rating === 0 && styles.submitButtonDisabled,
                        { backgroundColor: getRatingColor() }
                    ]}
                    onPress={handleSubmit}
                    disabled={submitting || rating === 0}
                >
                    {submitting ? (
                        <ActivityIndicator color="#FFFFFF" />
                    ) : (
                        <Text style={styles.submitButtonText}>Submit Rating</Text>
                    )}
                </TouchableOpacity>

                <Text style={styles.privacyText}>
                    🔒 Your rating is anonymous and helps improve teaching quality
                </Text>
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
    content: {
        padding: spacing.lg,
    },
    header: {
        marginBottom: spacing.lg,
    },
    backText: {
        color: colors.textSecondary,
        fontSize: 16,
        marginBottom: spacing.sm,
    },
    title: {
        ...typography.h1,
    },
    infoCard: {
        backgroundColor: colors.card,
        borderRadius: borderRadius.lg,
        padding: spacing.xl,
        alignItems: 'center',
        marginBottom: spacing.xl,
        ...shadows.md,
    },
    teacherIcon: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: colors.primary + '20',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: spacing.md,
    },
    teacherIconText: {
        fontSize: 48,
    },
    teacherName: {
        ...typography.h2,
        marginBottom: spacing.xs,
        textAlign: 'center',
    },
    subjectName: {
        fontSize: 16,
        color: colors.primary,
        fontWeight: '600',
        marginBottom: spacing.xs,
    },
    metaRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    metaText: {
        ...typography.bodySmall,
        color: colors.textSecondary,
    },
    dateText: {
        ...typography.caption,
        color: colors.textMuted,
        marginTop: spacing.xs,
    },
    ratingSection: {
        backgroundColor: colors.card,
        borderRadius: borderRadius.lg,
        padding: spacing.xl,
        marginBottom: spacing.lg,
        ...shadows.md,
    },
    questionText: {
        fontSize: 18,
        fontWeight: '600',
        color: colors.text,
        textAlign: 'center',
        marginBottom: spacing.lg,
    },
    starsContainer: {
        flexDirection: 'row',
        justifyContent: 'center',
        flexWrap: 'wrap',
        marginBottom: spacing.lg,
    },
    starButton: {
        padding: spacing.xs,
    },
    star: {
        fontSize: 40,
        color: colors.textMuted,
    },
    starFilled: {
        color: '#FFD700',
    },
    ratingDisplay: {
        borderRadius: borderRadius.md,
        padding: spacing.md,
        alignItems: 'center',
        marginBottom: spacing.lg,
    },
    ratingValue: {
        fontSize: 32,
        fontWeight: '700',
    },
    ratingLabel: {
        fontSize: 16,
        fontWeight: '600',
        marginTop: spacing.xs,
    },
    sliderContainer: {
        marginTop: spacing.md,
    },
    sliderTrack: {
        height: 8,
        backgroundColor: colors.surface,
        borderRadius: 4,
        overflow: 'hidden',
        marginBottom: spacing.sm,
    },
    sliderFill: {
        height: '100%',
        borderRadius: 4,
    },
    sliderLabels: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    sliderLabel: {
        flex: 1,
        alignItems: 'center',
    },
    sliderLabelText: {
        fontSize: 12,
        color: colors.textMuted,
        fontWeight: '600',
    },
    sliderLabelActive: {
        color: colors.text,
    },
    commentSection: {
        backgroundColor: colors.card,
        borderRadius: borderRadius.lg,
        padding: spacing.lg,
        marginBottom: spacing.lg,
        ...shadows.md,
    },
    commentLabel: {
        fontSize: 16,
        fontWeight: '600',
        color: colors.text,
        marginBottom: spacing.md,
    },
    commentInput: {
        backgroundColor: colors.background,
        borderRadius: borderRadius.md,
        padding: spacing.md,
        color: colors.text,
        fontSize: 15,
        minHeight: 100,
        textAlignVertical: 'top',
    },
    charCount: {
        ...typography.caption,
        color: colors.textMuted,
        textAlign: 'right',
        marginTop: spacing.xs,
    },
    submitButton: {
        borderRadius: borderRadius.md,
        paddingVertical: spacing.md,
        alignItems: 'center',
        marginBottom: spacing.md,
        ...shadows.lg,
    },
    submitButtonDisabled: {
        backgroundColor: colors.textMuted,
        opacity: 0.5,
    },
    submitButtonText: {
        color: '#FFFFFF',
        fontSize: 18,
        fontWeight: '700',
    },
    privacyText: {
        ...typography.caption,
        color: colors.textSecondary,
        textAlign: 'center',
        marginTop: spacing.sm,
    },
});

export default RateFacultyScreen;
