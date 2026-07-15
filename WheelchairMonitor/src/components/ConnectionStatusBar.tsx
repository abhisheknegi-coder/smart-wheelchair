/**
 * Connection Status Bar
 * 
 * Shows connection status at top of screen:
 * - Green dot = connected
 * - Red dot = disconnected
 * - Yellow dot = connecting/reconnecting
 * 
 * Also shows "Device offline" banner if heartbeat lost
 */

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors, typography, spacing } from '../theme';
import { useMQTTStore, useSensorStore } from '../stores';
import { DEVICE_ID } from '../constants/mqtt';
import { BatteryIndicator } from './BatteryIndicator';

export const ConnectionStatusBar: React.FC = () => {
  const connectionStatus = useMQTTStore((s) => s.connectionStatus);
  const deviceOnline = useMQTTStore((s) => s.deviceOnline);
  const batteryPercent = useSensorStore((s) => s.batteryPercent);
  const batteryVoltage = useSensorStore((s) => s.batteryVoltage);

  const getStatusColor = () => {
    if (connectionStatus === 'connected' && deviceOnline) {
      return colors.status.safe;
    }
    if (connectionStatus === 'connecting') {
      return colors.status.warning;
    }
    return colors.status.critical;
  };

  const getStatusText = () => {
    if (connectionStatus === 'disconnected') {
      return 'Disconnected';
    }
    if (connectionStatus === 'connecting') {
      return 'Connecting...';
    }
    if (!deviceOnline) {
      return 'Device Offline';
    }
    return 'Connected';
  };

  return (
    <View style={styles.container}>
      {/* Disconnected/Offline Banner */}
      {(connectionStatus !== 'connected' || !deviceOnline) && (
        <View style={styles.banner}>
          <Text style={styles.bannerText}>
            {connectionStatus !== 'connected' 
              ? 'Disconnected — reconnecting...'
              : 'Device offline — no heartbeat'}
          </Text>
        </View>
      )}
      
      {/* Status Row */}
      <View style={styles.statusRow}>
        <View style={styles.leftSection}>
          <View style={[styles.statusDot, { backgroundColor: getStatusColor() }]} />
          <Text style={styles.statusText}>{getStatusText()}</Text>
        </View>
        
        <View style={styles.rightSection}>
          <BatteryIndicator 
            percent={batteryPercent} 
            voltage={batteryVoltage}
          />
          <Text style={styles.deviceId}>Device: {DEVICE_ID}</Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.background.secondary,
    borderBottomWidth: 1,
    borderBottomColor: colors.background.tertiary,
  },
  banner: {
    backgroundColor: colors.status.critical,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  bannerText: {
    ...typography.caption,
    color: colors.text.primary,
    textAlign: 'center',
    fontWeight: '600',
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  leftSection: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: spacing.sm,
  },
  statusText: {
    ...typography.label,
    color: colors.text.primary,
  },
  rightSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  deviceId: {
    ...typography.caption,
    color: colors.text.secondary,
  },
});
