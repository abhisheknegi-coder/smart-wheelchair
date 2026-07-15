/**
 * Metric Card Component
 * 
 * Displays a single sensor metric with:
 * - Large, legible number
 * - Unit label
 * - Status color (normal/warning/critical)
 * - Staleness indicator ("3s ago")
 */

import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors, typography, borderRadius, spacing, shadows } from '../theme';

type MetricStatus = 'normal' | 'warning' | 'critical';

interface MetricCardProps {
  label: string;
  value: number | string | null;
  unit: string;
  status?: MetricStatus;
  lastUpdated?: number | null;
  showDecimals?: number;
  fullWidth?: boolean;
}

export const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  unit,
  status = 'normal',
  lastUpdated,
  showDecimals = 1,
  fullWidth = false,
}) => {
  // Calculate staleness
  const staleness = useMemo(() => {
    if (!lastUpdated) return null;
    const seconds = Math.floor((Date.now() - lastUpdated) / 1000);
    if (seconds < 5) return null; // Fresh data
    if (seconds < 60) return `${seconds}s ago`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    return 'Stale';
  }, [lastUpdated]);

  const isStale = staleness !== null;

  // Format value
  const displayValue = useMemo(() => {
    if (value === null || value === undefined) return '--';
    if (typeof value === 'string') return value;
    return value.toFixed(showDecimals);
  }, [value, showDecimals]);

  // Get status color
  const statusColor = useMemo(() => {
    if (isStale) return colors.text.muted;
    switch (status) {
      case 'warning':
        return colors.status.warning;
      case 'critical':
        return colors.status.critical;
      default:
        return colors.text.primary;
    }
  }, [status, isStale]);

  return (
    <View style={[
      styles.container,
      fullWidth && styles.containerFullWidth,
    ]}>
      <Text style={styles.label}>{label}</Text>
      
      <View style={styles.valueRow}>
        <Text style={[styles.value, { color: statusColor }]}>
          {displayValue}
        </Text>
        <Text style={[styles.unit, isStale && styles.unitStale]}>
          {unit}
        </Text>
      </View>
      
      {staleness && (
        <Text style={styles.staleness}>{staleness}</Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.background.secondary,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    flex: 1,
    minWidth: 140,
    ...shadows.sm,
  },
  containerFullWidth: {
    flex: 0,
    width: '100%',
  },
  label: {
    ...typography.label,
    color: colors.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing.sm,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  value: {
    ...typography.metric,
    color: colors.text.primary,
  },
  unit: {
    ...typography.metricUnit,
    color: colors.text.secondary,
    marginLeft: spacing.xs,
  },
  unitStale: {
    color: colors.text.muted,
  },
  staleness: {
    ...typography.caption,
    color: colors.status.warning,
    marginTop: spacing.xs,
  },
});
