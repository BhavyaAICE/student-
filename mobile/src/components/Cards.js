import React from 'react';
import { View, StyleSheet } from 'react-native';
import { colors, borderRadius, shadows, glass } from '../styles/theme';

/**
 * Premium Glass Card Component
 * Features: Glassmorphism effect, subtle borders, premium shadows
 */
export const GlassCard = ({ children, style, variant = 'medium', shadow = 'md' }) => {
    const variantStyle = glass[variant] || glass.medium;
    const shadowStyle = shadows[shadow] || shadows.md;

    return (
        <View style={[styles.card, variantStyle, shadowStyle, style]}>
            {children}
        </View>
    );
};

/**
 * Gradient Card Component  
 * Features: Subtle gradient background, premium elevation
 */
export const GradientCard = ({ children, style, shadow = 'md' }) => {
    return (
        <View style={[styles.gradientCard, shadows[shadow], style]}>
            {children}
        </View>
    );
};

/**
 * Stats Card for displaying metrics
 */
export const StatsCard = ({ children, style }) => {
    return (
        <View style={[styles.statsCard, shadows.lg, style]}>
            {children}
        </View>
    );
};

const styles = StyleSheet.create({
    card: {
        borderRadius: borderRadius.lg,
        padding: 16,
        overflow: 'hidden',
    },
    gradientCard: {
        backgroundColor: colors.card,
        borderRadius: borderRadius.xl,
        padding: 20,
        borderWidth: 1,
        borderColor: colors.glassBorder,
    },
    statsCard: {
        backgroundColor: colors.cardLight,
        borderRadius: borderRadius.xl,
        padding: 24,
        borderWidth: 1,
        borderColor: colors.glassBorder,
    },
});

export default { GlassCard, GradientCard, StatsCard };
