/**
 * Caregiver Dashboard Screen
 * 
 * Full monitoring dashboard with:
 * - All sensor metrics
 * - Fall status
 * - Alert summary
 * - Emergency stop button
 */

import React, { useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  StatusBar,
  Pressable,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors, typography, spacing, borderRadius } from '../../theme';
import { useSensorStore, useAlertStore, useSettingsStore } from '../../stores';
import {
  ConnectionStatusBar,
  MetricCard,
  EmergencyStopButton,
  AlertModal,
  BatteryIndicator,
} from '../../components';
import { BATTERY, OBSTACLE, SLOPE } from '../../constants/mqtt';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

interface CaregiverDashboardScreenProps {
  navigation: NativeStackNavigationProp<any>;
}

export const CaregiverDashboardScreen: React.FC<CaregiverDashboardScreenProps> = ({ 
  navigation 
}) => {
  const speed = useSensorStore((s) => s.speed);
  const slope = useSensorStore((s) => s.slope);
  const slopeLimited = useSensorStore((s) => s.slopeLimited);
  const slopeMultiplier = useSensorStore((s) => s.slopeMultiplier);
  const accelX = useSensorStore((s) => s.accelX);
  const accelY = useSensorStore((s) => s.accelY);
  const accelZ = useSensorStore((s) => s.accelZ);
  const accelMagnitude = useSensorStore((s) => s.accelMagnitude);
  const obstacleDistance = useSensorStore((s) => s.obstacleDistance);
  const batteryPercent = useSensorStore((s) => s.batteryPercent);
  const batteryVoltage = useSensorStore((s) => s.batteryVoltage);
  const fallState = useSensorStore((s) => s.fallState);
  const estopActive = useSensorStore((s) => s.estopActive);
  const gps = useSensorStore((s) => s.gps);
  // Individual timestamp selectors for better performance
  const timestampUltrasonic = useSensorStore((s) => s.timestampUltrasonic);
  const timestampBattery = useSensorStore((s) => s.timestampBattery);
  const alerts = useAlertStore((s) => s.alerts);
  const unacknowledgedCount = useAlertStore((s) => s.getUnacknowledgedCount());
  const indoorMode = useSettingsStore((s) => s.indoorMode);

  // Use indoor mode to determine if speed should be shown
  const displaySpeed = indoorMode ? null : speed;

  // Calculate status
  const slopeStatus = useMemo(() => {
    if (slope === null) return 'normal';
    const absSlope = Math.abs(slope);
    if (absSlope >= SLOPE.CRITICAL_DEG) return 'critical';
    if (absSlope >= SLOPE.WARNING_DEG) return 'warning';
    return 'normal';
  }, [slope]);

  const obstacleStatus = useMemo(() => {
    if (obstacleDistance === null) return 'normal';
    if (obstacleDistance <= OBSTACLE.STOP_CM) return 'critical';
    if (obstacleDistance <= OBSTACLE.WARNING_CM) return 'warning';
    return 'normal';
  }, [obstacleDistance]);

  const batteryStatus = useMemo(() => {
    if (batteryPercent === null) return 'normal';
    if (batteryPercent <= BATTERY.PERCENT_CRITICAL) return 'critical';
    if (batteryPercent <= BATTERY.PERCENT_WARNING) return 'warning';
    return 'normal';
  }, [batteryPercent]);

  // Last alert info
  const lastAlert = alerts[0];
  const lastAlertText = useMemo(() => {
    if (!lastAlert) return 'None';
    const time = new Date(lastAlert.timestamp).toLocaleTimeString();
    return `${lastAlert.type.toUpperCase()} at ${time}`;
  }, [lastAlert]);

  const handleViewMap = () => {
    if (gps) {
      navigation.navigate('Map', { lat: gps.lat, lon: gps.lon });
    } else {
      navigation.navigate('Map');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.background.primary} />
      
      <ConnectionStatusBar />
      
      <ScrollView 
        style={styles.content}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
      >
        {/* Quick Stats Row */}
        <View style={styles.quickStats}>
          <View style={styles.statItem}>
            <Text style={styles.statLabel}>{indoorMode ? 'Indoor' : 'Speed'}</Text>
            <Text style={styles.statValue}>
              {displaySpeed !== null ? displaySpeed.toFixed(1) : '--'}
            </Text>
            <Text style={styles.statUnit}>{indoorMode ? 'Mode' : 'km/h'}</Text>
          </View>
          
          <View style={styles.statDivider} />
          
          <View style={styles.statItem}>
            <Text style={styles.statLabel}>Slope</Text>
            <Text style={[
              styles.statValue,
              slopeStatus === 'warning' && styles.statWarning,
              slopeStatus === 'critical' && styles.statCritical,
            ]}>
              {slope !== null ? Math.abs(slope).toFixed(1) : '--'}
            </Text>
            <Text style={styles.statUnit}>°</Text>
            {slopeLimited && slopeMultiplier !== null && (
              <Text style={styles.slopeLimitedText}>
                Speed limited to {Math.round(slopeMultiplier * 100)}%
              </Text>
            )}
          </View>
          
          <View style={styles.statDivider} />
          
          <View style={styles.statItem}>
            <Text style={styles.statLabel}>Battery</Text>
            <BatteryIndicator 
              percent={batteryPercent} 
              voltage={batteryVoltage}
              showVoltage={false}
            />
          </View>
        </View>

        {/* Detailed Metrics */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Sensors</Text>
          <View style={styles.accelCard}>
            <Text style={styles.accelTitle}>Acceleration</Text>
            <View style={styles.accelRow}>
              <Text style={styles.accelLabel}>X</Text>
              <Text style={styles.accelValue}>
                {accelX !== null ? `${accelX.toFixed(2)} m/s²` : '—'}
              </Text>
            </View>
            <View style={styles.accelRow}>
              <Text style={styles.accelLabel}>Y</Text>
              <Text style={styles.accelValue}>
                {accelY !== null ? `${accelY.toFixed(2)} m/s²` : '—'}
              </Text>
            </View>
            <View style={styles.accelRow}>
              <Text style={styles.accelLabel}>Z</Text>
              <Text style={styles.accelValue}>
                {accelZ !== null ? `${accelZ.toFixed(2)} m/s²` : '—'}
              </Text>
            </View>
            <View style={styles.accelRow}>
              <Text style={styles.accelLabel}>Magnitude</Text>
              <Text style={styles.accelValue}>
                {accelMagnitude !== null ? `${accelMagnitude.toFixed(2)} m/s²` : '—'}
              </Text>
            </View>
          </View>
          <View style={styles.metricsRow}>
            <MetricCard
              label="Obstacle"
              value={obstacleDistance}
              unit="cm"
              status={obstacleStatus}
              lastUpdated={timestampUltrasonic}
              showDecimals={0}
            />
            <MetricCard
              label="Battery"
              value={batteryVoltage}
              unit="V"
              status={batteryStatus}
              lastUpdated={timestampBattery}
              showDecimals={2}
            />
          </View>
        </View>

        {/* Status Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Status</Text>
          
          <View style={styles.statusRow}>
            <View style={styles.statusItem}>
              <Text style={styles.statusLabel}>Fall Detection</Text>
              <View style={[
                styles.statusBadge,
                fallState === 'ALERT_SENT' && styles.statusBadgeCritical,
              ]}>
                <Text style={styles.statusBadgeText}>
                  {fallState === 'NORMAL' ? 'NORMAL' : 'ALERT SENT'}
                </Text>
              </View>
            </View>
            
            <View style={styles.statusItem}>
              <Text style={styles.statusLabel}>E-Stop</Text>
              <View style={[
                styles.statusBadge,
                estopActive && styles.statusBadgeCritical,
              ]}>
                <Text style={styles.statusBadgeText}>
                  {estopActive ? 'ACTIVE' : 'CLEAR'}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* GPS Section */}
        <Pressable style={styles.section} onPress={handleViewMap}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Location</Text>
            <Icon name="chevron-right" size={20} color={colors.text.secondary} />
          </View>
          
          {gps ? (
            <View style={styles.gpsInfo}>
              <Icon name="map-marker" size={20} color={colors.status.safe} />
              <Text style={styles.gpsText}>
                {gps.lat.toFixed(6)}, {gps.lon.toFixed(6)}
              </Text>
              {!gps.fix && (
                <Text style={styles.gpsNoFix}>No GPS Fix</Text>
              )}
            </View>
          ) : (
            <Text style={styles.gpsNoData}>No GPS data available</Text>
          )}
        </Pressable>

        {/* Alerts Section */}
        <Pressable 
          style={styles.section} 
          onPress={() => navigation.navigate('AlertHistory')}
        >
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Alerts</Text>
            {unacknowledgedCount > 0 && (
              <View style={styles.alertBadge}>
                <Text style={styles.alertBadgeText}>{unacknowledgedCount}</Text>
              </View>
            )}
            <Icon name="chevron-right" size={20} color={colors.text.secondary} />
          </View>
          
          <Text style={styles.lastAlert}>Last: {lastAlertText}</Text>
        </Pressable>
      </ScrollView>

      {/* Emergency Stop */}
      <EmergencyStopButton />
      
      {/* Alert Modal */}
      <AlertModal onViewMap={(lat, lon) => navigation.navigate('Map', { lat, lon })} />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background.primary,
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: spacing.md,
    paddingBottom: spacing.lg,
  },
  quickStats: {
    flexDirection: 'row',
    backgroundColor: colors.background.secondary,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statDivider: {
    width: 1,
    backgroundColor: colors.background.tertiary,
    marginHorizontal: spacing.sm,
  },
  statLabel: {
    ...typography.caption,
    color: colors.text.secondary,
    marginBottom: spacing.xs,
  },
  statValue: {
    ...typography.h2,
    color: colors.text.primary,
  },
  statWarning: {
    color: colors.status.warning,
  },
  statCritical: {
    color: colors.status.critical,
  },
  statUnit: {
    ...typography.caption,
    color: colors.text.muted,
  },
  slopeLimitedText: {
    ...typography.caption,
    color: colors.status.warning,
    marginTop: spacing.xs,
    textAlign: 'center',
  },
  section: {
    backgroundColor: colors.background.secondary,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    ...typography.label,
    color: colors.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing.sm,
    flex: 1,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  accelCard: {
    backgroundColor: colors.background.tertiary,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  accelTitle: {
    ...typography.label,
    color: colors.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing.sm,
  },
  accelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
  accelLabel: {
    ...typography.caption,
    color: colors.text.secondary,
  },
  accelValue: {
    ...typography.body,
    color: colors.text.primary,
    fontFamily: 'monospace',
  },
  statusRow: {
    flexDirection: 'row',
    gap: spacing.lg,
  },
  statusItem: {
    flex: 1,
  },
  statusLabel: {
    ...typography.caption,
    color: colors.text.secondary,
    marginBottom: spacing.xs,
  },
  statusBadge: {
    backgroundColor: colors.status.safe,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.sm,
    alignSelf: 'flex-start',
  },
  statusBadgeCritical: {
    backgroundColor: colors.status.critical,
  },
  statusBadgeText: {
    ...typography.caption,
    color: colors.text.primary,
    fontWeight: '700',
  },
  gpsInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  gpsText: {
    ...typography.body,
    color: colors.text.primary,
    flex: 1,
  },
  gpsNoFix: {
    ...typography.caption,
    color: colors.status.warning,
  },
  gpsNoData: {
    ...typography.body,
    color: colors.text.muted,
  },
  alertBadge: {
    backgroundColor: colors.status.critical,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.sm,
  },
  alertBadgeText: {
    ...typography.caption,
    color: colors.text.primary,
    fontWeight: '700',
  },
  lastAlert: {
    ...typography.body,
    color: colors.text.secondary,
  },
});
