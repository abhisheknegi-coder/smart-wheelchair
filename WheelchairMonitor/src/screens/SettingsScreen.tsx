/**
 * Settings Screen
 * 
 * Allows users to:
 * - Change role (with confirmation)
 * - Adjust RPM limit (caregiver)
 * - View connection status
 * - Clear alert history
 */

import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Alert,
  Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import Slider from '@react-native-community/slider';

import { colors, typography, spacing, borderRadius } from '../theme';
import { useSettingsStore, useMQTTStore, useAlertStore } from '../stores';
import { MQTTService } from '../services';
import { MQTT_BROKER, MQTT_PORT, DEVICE_ID } from '../constants/mqtt';

interface SettingRowProps {
  icon: string;
  label: string;
  value?: string;
  onPress?: () => void;
  children?: React.ReactNode;
  danger?: boolean;
}

const SettingRow: React.FC<SettingRowProps> = ({
  icon,
  label,
  value,
  onPress,
  children,
  danger,
}) => {
  const content = (
    <View style={styles.settingRow}>
      <View style={styles.settingLeft}>
        <Icon
          name={icon}
          size={24}
          color={danger ? colors.status.critical : colors.text.secondary}
        />
        <Text style={[styles.settingLabel, danger && styles.dangerText]}>
          {label}
        </Text>
      </View>
      {children || (
        <View style={styles.settingRight}>
          {value && <Text style={styles.settingValue}>{value}</Text>}
          {onPress && (
            <Icon name="chevron-right" size={20} color={colors.text.muted} />
          )}
        </View>
      )}
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => pressed && styles.pressed}
      >
        {content}
      </Pressable>
    );
  }

  return content;
};

export const SettingsScreen: React.FC = () => {
  const role = useSettingsStore((s) => s.role);
  const maxSpeed = useSettingsStore((s) => s.maxSpeed);
  const setMaxSpeed = useSettingsStore((s) => s.setMaxSpeed);
  const resetSettings = useSettingsStore((s) => s.resetSettings);
  const indoorMode = useSettingsStore((s) => s.indoorMode);
  const setIndoorMode = useSettingsStore((s) => s.setIndoorMode);
  
  const connectionStatus = useMQTTStore((s) => s.connectionStatus);
  const isDeviceOnline = useMQTTStore((s) => s.deviceOnline);
  
  const clearAllAlerts = useAlertStore((s) => s.clearAlerts);
  const alertCount = useAlertStore((s) => s.alerts.length);

  const [localMaxSpeed, setLocalMaxSpeed] = useState(maxSpeed);

  const handleChangeRole = useCallback(() => {
    Alert.alert(
      'Change Role',
      'Are you sure you want to change your role? This will return you to the role selection screen.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Change Role',
          onPress: () => {
            resetSettings();
          },
        },
      ]
    );
  }, [resetSettings]);

  const handleClearAlerts = useCallback(() => {
    if (alertCount === 0) {
      Alert.alert('No Alerts', 'There are no alerts to clear.');
      return;
    }

    Alert.alert(
      'Clear All Alerts',
      `Are you sure you want to clear all ${alertCount} alert(s)?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear All',
          style: 'destructive',
          onPress: clearAllAlerts,
        },
      ]
    );
  }, [alertCount, clearAllAlerts]);

  const handleSpeedChange = useCallback((value: number) => {
    setLocalMaxSpeed(Math.round(value));
  }, []);

  const handleSpeedChangeComplete = useCallback((value: number) => {
    const speed = Math.round(value);
    setMaxSpeed(speed);
    MQTTService.sendMaxSpeedConfig(speed);
  }, [setMaxSpeed]);

  const handleReconnect = useCallback(() => {
    MQTTService.disconnect();
    setTimeout(() => {
      MQTTService.connect();
    }, 500);
  }, []);

  const connectionStatusText = connectionStatus === 'connected'
    ? isDeviceOnline ? 'Connected' : 'Broker OK, Device Offline'
    : connectionStatus === 'connecting'
    ? 'Connecting...'
    : 'Disconnected';

  const connectionColor = connectionStatus === 'connected'
    ? isDeviceOnline ? colors.status.safe : colors.status.warning
    : colors.status.critical;

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        {/* Account Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Account</Text>
          <View style={styles.sectionContent}>
            <SettingRow
              icon="account"
              label="Current Role"
              value={role === 'caregiver' ? 'Caregiver' : 'Wheelchair User'}
            />
            <SettingRow
              icon="swap-horizontal"
              label="Change Role"
              onPress={handleChangeRole}
            />
          </View>
        </View>

        {/* Connection Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Connection</Text>
          <View style={styles.sectionContent}>
            <SettingRow icon="server" label="MQTT Broker" value={MQTT_BROKER} />
            <SettingRow icon="ethernet" label="Port" value={String(MQTT_PORT)} />
            <SettingRow icon="identifier" label="Device ID" value={DEVICE_ID} />
            <SettingRow icon="connection" label="Status">
              <View style={styles.statusContainer}>
                <View
                  style={[styles.statusDot, { backgroundColor: connectionColor }]}
                />
                <Text style={[styles.settingValue, { color: connectionColor }]}>
                  {connectionStatusText}
                </Text>
              </View>
            </SettingRow>
            {connectionStatus !== 'connected' && (
              <SettingRow
                icon="refresh"
                label="Reconnect"
                onPress={handleReconnect}
              />
            )}
          </View>
        </View>

        {/* Control Section (Caregiver only) */}
        {role === 'caregiver' && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Control</Text>
            <View style={styles.sectionContent}>
              <View style={styles.sliderRow}>
                <View style={styles.sliderHeader}>
                  <Icon name="engine" size={24} color={colors.text.secondary} />
                  <Text style={styles.settingLabel}>RPM Limit</Text>
                  <Text style={styles.sliderValue}>{localMaxSpeed}</Text>
                </View>
                <Slider
                  style={styles.slider}
                  minimumValue={50}
                  maximumValue={255}
                  value={maxSpeed}
                  onValueChange={handleSpeedChange}
                  onSlidingComplete={handleSpeedChangeComplete}
                  minimumTrackTintColor={colors.accent.primary}
                  maximumTrackTintColor={colors.background.tertiary}
                  thumbTintColor={colors.accent.primary}
                />
                <View style={styles.sliderLabels}>
                  <Text style={styles.sliderLabel}>Slow</Text>
                  <Text style={styles.sliderLabel}>Fast</Text>
                </View>
              </View>
            </View>
          </View>
        )}

        {/* GPS Settings Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>GPS Settings</Text>
          <View style={styles.sectionContent}>
            <View style={styles.toggleRow}>
              <View style={styles.toggleInfo}>
                <Icon name="home" size={24} color={colors.text.secondary} />
                <View style={styles.toggleTextContainer}>
                  <Text style={styles.settingLabel}>Indoor Mode</Text>
                  <Text style={styles.toggleDescription}>
                    Ignore GPS speed data when indoors (GPS signals are unreliable inside buildings)
                  </Text>
                </View>
              </View>
              <Switch
                value={indoorMode}
                onValueChange={setIndoorMode}
                trackColor={{
                  false: colors.background.tertiary,
                  true: colors.accent.primary,
                }}
                thumbColor={colors.text.primary}
              />
            </View>
          </View>
        </View>

        {/* Alerts Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Alerts</Text>
          <View style={styles.sectionContent}>
            <SettingRow
              icon="bell"
              label="Alert History"
              value={`${alertCount} alert(s)`}
            />
            <SettingRow
              icon="delete"
              label="Clear All Alerts"
              onPress={handleClearAlerts}
              danger
            />
          </View>
        </View>

        {/* About Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>About</Text>
          <View style={styles.sectionContent}>
            <SettingRow
              icon="information"
              label="App Version"
              value="1.0.0"
            />
            <SettingRow
              icon="chip"
              label="Firmware"
              value="ESP32 v1.0.0"
            />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background.primary,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: spacing.md,
    paddingBottom: spacing.xxl,
  },
  section: {
    marginBottom: spacing.lg,
  },
  sectionTitle: {
    ...typography.caption,
    color: colors.text.muted,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: spacing.sm,
    marginLeft: spacing.sm,
  },
  sectionContent: {
    backgroundColor: colors.background.secondary,
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.background.tertiary,
  },
  settingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  settingRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  settingLabel: {
    ...typography.body,
    color: colors.text.primary,
  },
  settingValue: {
    ...typography.body,
    color: colors.text.secondary,
  },
  dangerText: {
    color: colors.status.critical,
  },
  pressed: {
    backgroundColor: colors.background.tertiary,
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  sliderRow: {
    padding: spacing.md,
  },
  sliderHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  slider: {
    width: '100%',
    height: 40,
  },
  sliderValue: {
    ...typography.bodyBold,
    color: colors.accent.primary,
    marginLeft: 'auto',
  },
  sliderLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  sliderLabel: {
    ...typography.caption,
    color: colors.text.muted,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
  },
  toggleInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: spacing.md,
  },
  toggleTextContainer: {
    flex: 1,
    marginRight: spacing.md,
  },
  toggleDescription: {
    ...typography.caption,
    color: colors.text.muted,
    marginTop: spacing.xs,
  },
});
