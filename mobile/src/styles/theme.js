// Professional Premium Theme
export const colors = {
    // Primary gradient colors
    primary: '#6366F1',
    primaryDark: '#4F46E5',
    primaryLight: '#818CF8',

    // Secondary colors (missing - needed by other screens)
    secondary: '#10B981',
    secondaryDark: '#059669',

    // Background with depth
    background: '#0A0E1A',        // Deep navy
    backgroundLight: '#131827',   // Lighter navy
    backgroundGradient: ['#0A0E1A', '#1a1f35'],

    // Premium card backgrounds
    card: '#1a1f35',
    cardLight: '#232943',
    cardHover: '#334155',
    cardGradient: ['rgba(99, 102, 241, 0.05)', 'rgba(139, 92, 246, 0.05)'],

    // Glass morphism
    glass: 'rgba(26, 31, 53, 0.7)',
    glassBorder: 'rgba(255, 255, 255, 0.1)',

    // Surface colors
    surface: '#232943',
    surfaceLight: '#2d3555',

    // Border color (missing - needed by many screens)
    border: '#334155',

    // Text with hierarchy
    text: '#F8FAFC',
    textSecondary: '#B4B9C8',
    textMuted: '#6B7280',

    // Status colors with gradients
    success: '#10B981',
    successGradient: ['#10B981', '#34D399'],
    warning: '#F59E0B',
    warningGradient: ['#F59E0B', '#FBBF24'],
    error: '#EF4444',
    errorGradient: ['#EF4444', '#F87171'],
    info: '#3B82F6',

    // Portal-specific premium gradients
    student: '#6366F1',
    studentGradient: ['#6366F1', '#8B5CF6', '#A855F7'],
    studentLight: 'rgba(99, 102, 241, 0.1)',

    teacher: '#10B981',
    teacherGradient: ['#10B981', '#14B8A6', '#06B6D4'],
    teacherLight: 'rgba(16, 185, 129, 0.1)',

    admin: '#F59E0B',
    adminGradient: ['#F59E0B', '#F97316', '#FB923C'],
    adminLight: 'rgba(245, 158, 11, 0.1)',

    superAdmin: '#EF4444',
    superAdminGradient: ['#EF4444', '#EC4899', '#F472B6'],
    superAdminLight: 'rgba(239, 68, 68, 0.1)',

    // Accent colors
    accent: '#8B5CF6',
    accentLight: '#FCD34D',
    accentSecondary: '#14B8A6',

    // Overlay
    overlay: 'rgba(10, 14, 26, 0.8)',
    overlayLight: 'rgba(10, 14, 26, 0.6)',
};

export const gradients = {
    primary: {
        colors: ['#6366F1', '#8B5CF6'],
        start: { x: 0, y: 0 },
        end: { x: 1, y: 1 }
    },
    student: {
        colors: ['#6366F1', '#8B5CF6', '#A855F7'],
        start: { x: 0, y: 0 },
        end: { x: 1, y: 1 }
    },
    teacher: {
        colors: ['#10B981', '#14B8A6', '#06B6D4'],
        start: { x: 0, y: 0 },
        end: { x: 1, y: 1 }
    },
    admin: {
        colors: ['#F59E0B', '#F97316', '#FB923C'],
        start: { x: 0, y: 0 },
        end: { x: 1, y: 1 }
    },
    success: {
        colors: ['#10B981', '#34D399'],
        start: { x: 0, y: 0 },
        end: { x: 1, y: 0 }
    },
    warning: {
        colors: ['#F59E0B', '#FBBF24'],
        start: { x: 0, y: 0 },
        end: { x: 1, y: 0 }
    },
    error: {
        colors: ['#EF4444', '#F87171'],
        start: { x: 0, y: 0 },
        end: { x: 1, y: 0 }
    },
    card: {
        colors: ['rgba(99, 102, 241, 0.08)', 'rgba(139, 92, 246, 0.08)'],
        start: { x: 0, y: 0 },
        end: { x: 1, y: 1 }
    }
};

export const spacing = {
    xs: 4,
    sm: 8,
    md: 16,
    lg: 24,
    xl: 32,
    xxl: 48,
    xxxl: 64,
};

export const borderRadius = {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    xxl: 24,
    full: 9999,
};

export const typography = {
    h1: {
        fontSize: 36,
        fontWeight: '800',
        color: colors.text,
        letterSpacing: -0.5,
    },
    h2: {
        fontSize: 28,
        fontWeight: '700',
        color: colors.text,
        letterSpacing: -0.3,
    },
    h3: {
        fontSize: 22,
        fontWeight: '600',
        color: colors.text,
    },
    h4: {
        fontSize: 18,
        fontWeight: '600',
        color: colors.text,
    },
    body: {
        fontSize: 16,
        fontWeight: '400',
        color: colors.text,
        lineHeight: 24,
    },
    bodyMedium: {
        fontSize: 16,
        fontWeight: '500',
        color: colors.text,
    },
    bodySmall: {
        fontSize: 14,
        fontWeight: '400',
        color: colors.textSecondary,
        lineHeight: 20,
    },
    caption: {
        fontSize: 12,
        fontWeight: '400',
        color: colors.textMuted,
        lineHeight: 16,
    },
    captionBold: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textSecondary,
    },
};

export const shadows = {
    sm: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.15,
        shadowRadius: 4,
        elevation: 2,
    },
    md: {
        shadowColor: '#6366F1',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 12,
        elevation: 4,
    },
    lg: {
        shadowColor: '#6366F1',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.25,
        shadowRadius: 20,
        elevation: 8,
    },
    xl: {
        shadowColor: '#6366F1',
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.3,
        shadowRadius: 28,
        elevation: 12,
    },
    colored: (color) => ({
        shadowColor: color,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.3,
        shadowRadius: 16,
        elevation: 6,
    }),
};

// Glass morphism effect
export const glass = {
    light: {
        backgroundColor: 'rgba(26, 31, 53, 0.6)',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.1)',
    },
    medium: {
        backgroundColor: 'rgba(26, 31, 53, 0.8)',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.15)',
    },
    dark: {
        backgroundColor: 'rgba(10, 14, 26, 0.9)',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.1)',
    }
};

// Animation durations
export const animations = {
    fast: 200,
    normal: 300,
    slow: 500,
};

export default {
    colors,
    gradients,
    spacing,
    borderRadius,
    typography,
    shadows,
    glass,
    animations
};
