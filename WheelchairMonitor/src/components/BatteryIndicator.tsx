/**
 * Battery Indicator
 * 
 * Shows ESP32 battery status (single 18650 cell: 3.0-4.2V)
 * Color-coded: green > 40%, yellow 15-40%, red < 15%
 */

import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors, typography, spacing } from '../theme';
import { BATTERY } from '../constants/mqtt';

interface BatteryIndicatorProps {
  percent: number | null;
  voltage: number | null;
  showVoltage?: boolean;
}

export const BatteryIndicator: React.FC<BatteryIndicatorProps> = ({
  percent,
  voltage,
  showVoltage = true,
}) => {
  const { color, icon } = useMemo(() => {
    if (percent === null) {
      return { color: colors.text.muted, icon: 'battery-unknown' };
    }
    
    if (percent <= BATTERY.PERCENT_CRITICAL) {
      return { color: colors.battery.critical, icon: 'battery-alert' };
    }
    if (percent <= BATTERY.PERCENT_WARNING) {
      return { color: colors.battery.warning, icon: 'battery-low' };
    }
    if (percent <= 60) {
      return { color: colors.battery.warning, icon: 'battery-medium' };
    }
    return { color: colors.battery.full, icon: 'battery-high' };
  }, [percent]);

  return (
    <View style={styles.container}>
      <Icon name={icon} size={20} color={color} />
      <Text style={[styles.percent, { color }]}>
        {percent !== null ? `${percent}%` : '--'}
      </Text>
      {showVoltage && voltage !== null && (
        <Text style={styles.voltage}>{voltage.toFixed(2)}V</Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  percent: {
    ...typography.label,
    fontWeight: '600',
  },
  voltage: {
    ...typography.caption,
    color: colors.text.secondary,
  },
});
