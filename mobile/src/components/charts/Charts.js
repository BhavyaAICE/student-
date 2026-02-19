/**
 * Custom chart components for React Native
 * Pure View-based — no external dependencies needed
 */
import React from 'react';
import { View, Text, StyleSheet, Dimensions } from 'react-native';
import { colors, spacing, borderRadius, typography } from '../../styles/theme';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// ========================================
// PIE CHART (Conic approximation via segments)
// ========================================
export const PieChart = ({ data = [], size = 160, innerRadius = 0.55, showLabels = true }) => {
    const total = data.reduce((sum, d) => sum + (d.value || 0), 0);
    if (total === 0) return null;

    const segments = [];
    let cumulativeAngle = 0;

    data.forEach((item, i) => {
        const angle = (item.value / total) * 360;
        const segmentCount = Math.max(1, Math.ceil(angle / 3)); // 3° per micro-segment for smooth arcs
        const segAngle = angle / segmentCount;

        for (let j = 0; j < segmentCount; j++) {
            const currentAngle = cumulativeAngle + j * segAngle;
            segments.push({
                angle: currentAngle,
                color: item.color,
            });
        }
        cumulativeAngle += angle;
    });

    const r = size / 2;
    const innerR = r * innerRadius;

    return (
        <View style={{ alignItems: 'center' }}>
            <View style={{ width: size, height: size, position: 'relative' }}>
                {/* Colored segments using rotated thin slices */}
                {segments.map((seg, i) => (
                    <View
                        key={i}
                        style={{
                            position: 'absolute',
                            width: size,
                            height: size,
                            transform: [{ rotate: `${seg.angle}deg` }],
                        }}
                    >
                        <View style={{
                            position: 'absolute',
                            top: 0,
                            left: r - 1.5,
                            width: 3,
                            height: r,
                            backgroundColor: seg.color,
                        }} />
                    </View>
                ))}
                {/* Inner circle (donut hole) */}
                <View style={{
                    position: 'absolute',
                    top: r - innerR,
                    left: r - innerR,
                    width: innerR * 2,
                    height: innerR * 2,
                    borderRadius: innerR,
                    backgroundColor: colors.card,
                    justifyContent: 'center',
                    alignItems: 'center',
                }}>
                    <Text style={{ fontSize: 20, fontWeight: '800', color: colors.text }}>
                        {total}
                    </Text>
                    <Text style={{ fontSize: 10, color: colors.textMuted }}>Total</Text>
                </View>
                {/* Outer mask to make circle */}
                <View style={{
                    position: 'absolute',
                    width: size,
                    height: size,
                    borderRadius: r,
                    borderWidth: 0,
                    overflow: 'hidden',
                }} pointerEvents="none" />
            </View>

            {/* Legend */}
            {showLabels && (
                <View style={pieStyles.legend}>
                    {data.map((item, i) => (
                        <View key={i} style={pieStyles.legendItem}>
                            <View style={[pieStyles.legendDot, { backgroundColor: item.color }]} />
                            <Text style={pieStyles.legendLabel}>{item.label}</Text>
                            <Text style={[pieStyles.legendValue, { color: item.color }]}>
                                {item.value} ({total > 0 ? Math.round((item.value / total) * 100) : 0}%)
                            </Text>
                        </View>
                    ))}
                </View>
            )}
        </View>
    );
};

const pieStyles = StyleSheet.create({
    legend: { marginTop: spacing.md, width: '100%' },
    legendItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 3 },
    legendDot: { width: 10, height: 10, borderRadius: 5, marginRight: spacing.sm },
    legendLabel: { ...typography.bodySmall, color: colors.textSecondary, flex: 1 },
    legendValue: { fontSize: 13, fontWeight: '700' },
});

// ========================================
// BAR CHART
// ========================================
export const BarChart = ({
    data = [],
    height = 160,
    barWidth = null,
    showValues = true,
    horizontal = false,
}) => {
    const maxValue = Math.max(...data.map(d => d.value || 0), 1);
    const chartWidth = SCREEN_WIDTH - spacing.lg * 4;
    const bWidth = barWidth || Math.min(30, (chartWidth / data.length) - 8);

    if (horizontal) {
        return (
            <View>
                {data.map((item, i) => {
                    const barPct = Math.min(100, (item.value / maxValue) * 100);
                    return (
                        <View key={i} style={barStyles.hRow}>
                            <Text style={barStyles.hLabel} numberOfLines={1}>{item.label}</Text>
                            <View style={barStyles.hBarBg}>
                                <View style={[barStyles.hBar, {
                                    width: `${barPct}%`,
                                    backgroundColor: item.color || colors.primary,
                                }]} />
                            </View>
                            {showValues && (
                                <Text style={[barStyles.hValue, { color: item.color || colors.primary }]}>
                                    {item.value}
                                </Text>
                            )}
                        </View>
                    );
                })}
            </View>
        );
    }

    return (
        <View style={{ height: height + 30 }}>
            <View style={[barStyles.container, { height }]}>
                {/* Grid lines */}
                {[0, 0.25, 0.5, 0.75, 1].map((pct, i) => (
                    <View key={i} style={[barStyles.gridLine, { bottom: pct * height }]} />
                ))}
                {/* Bars */}
                <View style={barStyles.barsRow}>
                    {data.map((item, i) => {
                        const barH = Math.max(4, (item.value / maxValue) * (height - 20));
                        return (
                            <View key={i} style={barStyles.barCol}>
                                {showValues && (
                                    <Text style={barStyles.barValue}>{item.value}</Text>
                                )}
                                <View style={[barStyles.bar, {
                                    height: barH,
                                    width: bWidth,
                                    backgroundColor: item.color || colors.primary,
                                }]} />
                            </View>
                        );
                    })}
                </View>
            </View>
            {/* Labels */}
            <View style={barStyles.labelsRow}>
                {data.map((item, i) => (
                    <View key={i} style={[barStyles.labelCol, { width: bWidth + 8 }]}>
                        <Text style={barStyles.label} numberOfLines={1}>{item.label}</Text>
                    </View>
                ))}
            </View>
        </View>
    );
};

const barStyles = StyleSheet.create({
    container: { position: 'relative', justifyContent: 'flex-end' },
    gridLine: {
        position: 'absolute', left: 0, right: 0,
        height: 1, backgroundColor: `${colors.surface}60`,
    },
    barsRow: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'flex-end', flex: 1 },
    barCol: { alignItems: 'center' },
    bar: { borderRadius: 4 },
    barValue: { fontSize: 9, color: colors.textMuted, marginBottom: 2, fontWeight: '600' },
    labelsRow: { flexDirection: 'row', justifyContent: 'space-around', marginTop: 4 },
    labelCol: { alignItems: 'center' },
    label: { fontSize: 9, color: colors.textMuted, textAlign: 'center' },
    // Horizontal
    hRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
    hLabel: { width: 70, ...typography.caption, color: colors.textSecondary, fontSize: 11 },
    hBarBg: { flex: 1, height: 14, backgroundColor: colors.surface, borderRadius: 7, overflow: 'hidden', marginHorizontal: spacing.sm },
    hBar: { height: '100%', borderRadius: 7 },
    hValue: { width: 35, fontSize: 12, fontWeight: '700', textAlign: 'right' },
});

// ========================================
// LINE CHART (View-based approximation)
// ========================================
export const LineChart = ({
    data = [],
    height = 140,
    lineColor = colors.superAdmin,
    fillColor = `${colors.superAdmin}15`,
    showDots = true,
    showValues = false,
}) => {
    if (data.length < 2) return null;

    const values = data.map(d => d.value || 0);
    const maxVal = Math.max(...values, 1);
    const minVal = Math.min(...values, 0);
    const range = maxVal - minVal || 1;
    const chartWidth = SCREEN_WIDTH - spacing.lg * 4;
    const stepX = chartWidth / (data.length - 1);

    const points = values.map((v, i) => ({
        x: i * stepX,
        y: height - ((v - minVal) / range) * (height - 20) - 10,
    }));

    return (
        <View style={{ height: height + 30, position: 'relative' }}>
            {/* Fill area (stacked columns) */}
            <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height, flexDirection: 'row' }}>
                {points.map((p, i) => (
                    <View key={i} style={{
                        position: 'absolute',
                        left: p.x - stepX / 2,
                        top: p.y,
                        width: stepX,
                        height: height - p.y,
                        backgroundColor: fillColor,
                    }} />
                ))}
            </View>

            {/* Line segments */}
            {points.map((p, i) => {
                if (i === 0) return null;
                const prev = points[i - 1];
                const dx = p.x - prev.x;
                const dy = p.y - prev.y;
                const len = Math.sqrt(dx * dx + dy * dy);
                const angle = Math.atan2(dy, dx) * (180 / Math.PI);

                return (
                    <View
                        key={`line-${i}`}
                        style={{
                            position: 'absolute',
                            left: prev.x,
                            top: prev.y,
                            width: len,
                            height: 2.5,
                            backgroundColor: lineColor,
                            borderRadius: 1,
                            transform: [
                                { translateY: -1 },
                                { rotate: `${angle}deg` },
                            ],
                            transformOrigin: 'left center',
                        }}
                    />
                );
            })}

            {/* Dots */}
            {showDots && points.map((p, i) => (
                <View key={`dot-${i}`} style={{
                    position: 'absolute',
                    left: p.x - 4,
                    top: p.y - 4,
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: lineColor,
                    borderWidth: 2,
                    borderColor: colors.card,
                }} />
            ))}

            {/* Labels */}
            <View style={{ position: 'absolute', top: height + 4, flexDirection: 'row' }}>
                {data.map((d, i) => (
                    <View key={i} style={{
                        position: 'absolute',
                        left: points[i].x - 15,
                        width: 30,
                        alignItems: 'center',
                    }}>
                        <Text style={{ fontSize: 8, color: colors.textMuted }}>{d.label}</Text>
                    </View>
                ))}
            </View>

            {/* Values */}
            {showValues && points.map((p, i) => (
                <View key={`val-${i}`} style={{
                    position: 'absolute',
                    left: p.x - 15,
                    top: p.y - 16,
                    width: 30,
                    alignItems: 'center',
                }}>
                    <Text style={{ fontSize: 8, fontWeight: '700', color: lineColor }}>{values[i]}</Text>
                </View>
            ))}
        </View>
    );
};

// ========================================
// PROGRESS RING
// ========================================
export const ProgressRing = ({ percentage = 0, size = 100, strokeWidth = 10, color = colors.success, label = '' }) => {
    const r = size / 2;
    const segCount = 60;
    const filledSegs = Math.round((Math.min(percentage, 100) / 100) * segCount);

    return (
        <View style={{ alignItems: 'center' }}>
            <View style={{ width: size, height: size, position: 'relative' }}>
                {/* Background ring segments */}
                {Array.from({ length: segCount }).map((_, i) => {
                    const angle = (i / segCount) * 360 - 90;
                    const isFilled = i < filledSegs;
                    return (
                        <View
                            key={i}
                            style={{
                                position: 'absolute',
                                width: size,
                                height: size,
                                transform: [{ rotate: `${angle}deg` }],
                            }}
                        >
                            <View style={{
                                position: 'absolute',
                                top: 0,
                                left: r - 1.5,
                                width: 3,
                                height: strokeWidth,
                                backgroundColor: isFilled ? color : `${colors.surface}80`,
                                borderRadius: 1.5,
                            }} />
                        </View>
                    );
                })}
                {/* Center */}
                <View style={{
                    position: 'absolute',
                    top: strokeWidth + 2,
                    left: strokeWidth + 2,
                    width: size - (strokeWidth + 2) * 2,
                    height: size - (strokeWidth + 2) * 2,
                    borderRadius: (size - (strokeWidth + 2) * 2) / 2,
                    justifyContent: 'center',
                    alignItems: 'center',
                }}>
                    <Text style={{ fontSize: size * 0.22, fontWeight: '800', color }}>{Math.round(percentage)}%</Text>
                    {label ? <Text style={{ fontSize: 9, color: colors.textMuted }}>{label}</Text> : null}
                </View>
            </View>
        </View>
    );
};
