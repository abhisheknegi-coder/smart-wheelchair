/**
 * User Dashboard Screen
 * 
 * Simplified, glanceable dashboard for wheelchair users:
 * - Large metric cards (speed, slope, obstacle, status)
 * - Battery status
 * - Emergency stop button (always visible at bottom)
 */

import React, { useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  StatusBar,
} from 'react-native';
import { colors, typography, spacing } from '../../theme';
import { useSensorStore, useMQTTStore, useSettingsStore } from '../../stores';
import {
  ConnectionStatusBar,
  MetricCard,
  EmergencyStopButton,
  AlertModal,
} from '../../components';
import { OBSTACLE, SLOPE } from '../../constants/mqtt';

export const UserDashboardScreen: React.FC = () => {
  const speed = useSensorStore((s) => s.speed);
  const slope = useSensorStore((s) => s.slope);
  const slopeLimited = useSensorStore((s) => s.slopeLimited);
  const slopeMultiplier = useSensorStore((s) => s.slopeMultiplier);
  const accelX = useSensorStore((s) => s.accelX);
  const accelY = useSensorStore((s) => s.accelY);
  const accelZ = useSensorStore((s) => s.accelZ);
  const accelMagnitude = useSensorStore((s) => s.accelMagnitude);
  const obstacleDistance = useSensorStore((s) => s.obstacleDistance);
  const fallState = useSensorStore((s) => s.fallState);
  const estopActive = useSensorStore((s) => s.estopActive);
  // Use individual timestamp selectors for better performance
  const timestampGps = useSensorStore((s) => s.timestampGps);
  const timestampImu = useSensorStore((s) => s.timestampImu);
  const timestampUltrasonic = useSensorStore((s) => s.timestampUltrasonic);
  const deviceOnline = useMQTTStore((s) => s.deviceOnline);
  const indoorMode = useSettingsStore((s) => s.indoorMode);

  // Use indoor mode to determine if speed should be shown
  const displaySpeed = indoorMode ? null : speed;

  // Calculate status colors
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

  // Overall status text
  const statusText = useMemo(() => {
    if (estopActive) return 'E-STOP';
    if (fallState === 'ALERT_SENT') return 'FALL!';
    if (!deviceOnline) return 'OFFLINE';
    if (obstacleStatus === 'critical') return 'OBSTACLE';
    if (slopeStatus === 'critical') return 'STEEP';
    return 'NORMAL';
  }, [estopActive, fallState, deviceOnline, obstacleStatus, slopeStatus]);

  const statusColor = useMemo(() => {
    if (estopActive || fallState === 'ALERT_SENT') return 'critical';
    if (!deviceOnline) return 'normal';
    if (obstacleStatus === 'critical' || slopeStatus === 'critical') return 'critical';
    if (obstacleStatus === 'warning' || slopeStatus === 'warning') return 'warning';
    return 'normal';
  }, [estopActive, fallState, deviceOnline, obstacleStatus, slopeStatus]);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.background.primary} />
      
      <ConnectionStatusBar />
      
      <ScrollView 
        style={styles.content}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
      >
        {/* Metrics Grid */}
        <View style={styles.metricsGrid}>
          <View style={styles.metricRow}>
            <MetricCard
              label={indoorMode ? 'Indoor' : 'Speed'}
              value={displaySpeed}
              unit={indoorMode ? 'Mode' : 'km/h'}
              lastUpdated={indoorMode ? null : timestampGps}
            />
            <MetricCard
              label="Slope"
              value={slope !== null ? Math.abs(slope) : null}
              unit="°"
              status={slopeStatus}
              lastUpdated={timestampImu}
            />
          </View>
          {slopeLimited && slopeMultiplier !== null && (
            <Text style={styles.slopeLimitedText}>
              Speed limited to {Math.round(slopeMultiplier * 100)}%
            </Text>
          )}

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
          
          <View style={styles.metricRow}>
            <MetricCard
              label="Obstacle"
              value={obstacleDistance}
              unit="cm"
              status={obstacleStatus}
              lastUpdated={timestampUltrasonic}
              showDecimals={0}
            />
            <MetricCard
              label="Status"
              value={statusText}
              unit=""
              status={statusColor}
            />
          </View>
        </View>

        {/* Info note about battery */}
        <View style={styles.infoBox}>
          <Text style={styles.infoText}>
            Battery shows ESP32 controller power.{'\n'}
            Motor battery is monitored separately.
          </Text>
        </View>
      </ScrollView>

      {/* Emergency Stop - Always at bottom */}
      <EmergencyStopButton />
      
      {/* Alert Modal */}
      <AlertModal />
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
  metricsGrid: {
    gap: spacing.md,
  },
  metricRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  slopeLimitedText: {
    ...typography.caption,
    color: colors.status.warning,
    marginTop: -spacing.xs,
    marginBottom: spacing.xs,
  },
  accelCard: {
    backgroundColor: colors.background.secondary,
    borderRadius: 12,
    padding: spacing.md,
    marginBottom: spacing.xs,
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
  infoBox: {
    backgroundColor: colors.background.secondary,
    borderRadius: 12,
    padding: spacing.md,
    marginTop: spacing.lg,
    borderLeftWidth: 3,
    borderLeftColor: colors.accent.primary,
  },
  infoText: {
    ...typography.caption,
    color: colors.text.secondary,
    lineHeight: 18,
  },
});
