/**
 * Remote Control Screen
 * 
 * Caregiver remote control with:
 * - Analog joystick directional control
 * - RPM limit slider (max_speed config)
 * - Current sensor readings
 * - Emergency stop
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  ScrollView,
  PanResponder,
  PanResponderGestureState,
  GestureResponderEvent,
} from 'react-native';
import Slider from '@react-native-community/slider';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors, typography, spacing, borderRadius } from '../../theme';
import { useSensorStore, useMQTTStore, useSettingsStore } from '../../stores';
import { MQTTService } from '../../services';
import { OBSTACLE } from '../../constants/mqtt';
import {
  ConnectionStatusBar,
  EmergencyStopButton,
  AlertModal,
} from '../../components';

const JOYSTICK_SIZE = 210;
const THUMB_SIZE = 70;
const JOYSTICK_RADIUS = (JOYSTICK_SIZE - THUMB_SIZE) / 2;
const COMMAND_INTERVAL_MS = 150;

export const RemoteControlScreen: React.FC = () => {
  const maxSpeed = useSettingsStore((s) => s.maxSpeed);
  const setMaxSpeed = useSettingsStore((s) => s.setMaxSpeed);
  
  const speed = useSensorStore((s) => s.speed);
  const obstacleDistance = useSensorStore((s) => s.obstacleDistance);
  const estopActive = useSensorStore((s) => s.estopActive);
  const slopeLimited = useSensorStore((s) => s.slopeLimited);
  const effectiveMaxSpeed = useSensorStore((s) => s.effectiveMaxSpeed);
  const deviceOnline = useMQTTStore((s) => s.deviceOnline);
  const connected = useMQTTStore((s) => s.connectionStatus === 'connected');

  const isUnavailable = !connected || !deviceOnline;
  const controlsLocked = isUnavailable || estopActive;
  const forwardBlocked =
    obstacleDistance !== null && obstacleDistance < OBSTACLE.STOP_CM;
  const [joystick, setJoystick] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [previewLeftSpeed, setPreviewLeftSpeed] = useState(0);
  const [previewRightSpeed, setPreviewRightSpeed] = useState(0);
  const lastPublishAtRef = useRef(0);
  const lastSentCommandRef = useRef<[number, number]>([0, 0]);
  const stopRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleSpeedChange = useCallback((value: number) => {
    const roundedValue = Math.round(value);
    setMaxSpeed(roundedValue);
  }, [setMaxSpeed]);

  const handleSpeedChangeComplete = useCallback((value: number) => {
    const roundedValue = Math.round(value);
    setMaxSpeed(roundedValue);
    // Send config update to ESP32
    MQTTService.sendMaxSpeedConfig(roundedValue);
  }, [setMaxSpeed]);

  const clampToRing = useCallback((x: number, y: number) => {
    const distance = Math.sqrt((x * x) + (y * y));
    if (distance <= JOYSTICK_RADIUS) {
      return { x, y };
    }

    const scale = JOYSTICK_RADIUS / distance;
    return {
      x: x * scale,
      y: y * scale,
    };
  }, []);

  const toDriveSpeeds = useCallback((x: number, y: number): [number, number] => {
    const forward = -y / JOYSTICK_RADIUS;
    const turn = x / JOYSTICK_RADIUS;
    const rawLeft = (forward + turn) * maxSpeed;
    const rawRight = (forward - turn) * maxSpeed;
    const left = Math.max(-maxSpeed, Math.min(maxSpeed, Math.round(rawLeft)));
    const right = Math.max(-maxSpeed, Math.min(maxSpeed, Math.round(rawRight)));
    return [left, right];
  }, [maxSpeed]);

  const publishDriveCommand = useCallback((left: number, right: number, force: boolean) => {
    if (controlsLocked) return;
    if (forwardBlocked && left > 0 && right > 0) return;

    const now = Date.now();
    if (!force && (now - lastPublishAtRef.current) < COMMAND_INTERVAL_MS) {
      return;
    }

    if (
      !force &&
      left === lastSentCommandRef.current[0] &&
      right === lastSentCommandRef.current[1]
    ) {
      return;
    }

    if (left === 0 && right === 0) {
      MQTTService.sendStopCommand();
    } else {
      MQTTService.sendMotorCommand(left, right);
    }

    lastPublishAtRef.current = now;
    lastSentCommandRef.current = [left, right];
  }, [controlsLocked, forwardBlocked]);

  const clearStopRetry = useCallback(() => {
    if (stopRetryTimerRef.current) {
      clearTimeout(stopRetryTimerRef.current);
      stopRetryTimerRef.current = null;
    }
  }, []);

  const sendStopCommandReliable = useCallback(() => {
    if (!connected) return;

    // Send immediate stop
    MQTTService.sendStopCommand();
    
    // Clear any pending retries
    clearStopRetry();
    
    // Triple-send for high reliability on lossy networks
    let count = 0;
    const sendBurst = () => {
      if (count < 2 && connected) {
        count++;
        MQTTService.sendStopCommand();
        stopRetryTimerRef.current = setTimeout(sendBurst, 100);
      } else {
        stopRetryTimerRef.current = null;
      }
    };
    
    stopRetryTimerRef.current = setTimeout(sendBurst, 100);
  }, [clearStopRetry, connected]);

  const resetJoystick = useCallback((sendStop: boolean) => {
    setIsDragging(false);
    setJoystick({ x: 0, y: 0 });
    setPreviewLeftSpeed(0);
    setPreviewRightSpeed(0);

    if (sendStop) {
      sendStopCommandReliable();
    }

    // Reset throttle and last sent command
    lastPublishAtRef.current = 0; 
    lastSentCommandRef.current = [0, 0];
  }, [sendStopCommandReliable]);

  useEffect(() => {
    if (controlsLocked) {
      resetJoystick(true);
    }
  }, [controlsLocked, resetJoystick]);

  useEffect(() => () => {
    clearStopRetry();
    if (connected) {
      MQTTService.sendStopCommand();
    }
  }, [clearStopRetry, connected]);

  /*
   * Edge-case reasoning (joystick command gate):
   * 1) Finger leaves the control circle: clampToRing() projects the thumb to the
   *    ring boundary, so speed never exceeds maxSpeed and direction remains stable.
   * 2) Obstacle-forward block with analog input: when both mixed speeds are positive,
   *    publishDriveCommand() rejects that command; turns/pivots/reverse still publish.
   */
  const panResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onStartShouldSetPanResponderCapture: () => true,
    onMoveShouldSetPanResponderCapture: () => true,
    onPanResponderTerminationRequest: () => true,
    onShouldBlockNativeResponder: () => true,
    onPanResponderGrant: (
      _event: GestureResponderEvent,
      _gestureState: PanResponderGestureState
    ) => {
      if (controlsLocked) return;
      setIsDragging(true);
    },
    onPanResponderMove: (
      _event: GestureResponderEvent,
      gestureState: PanResponderGestureState
    ) => {
      if (controlsLocked) return;

      const clamped = clampToRing(gestureState.dx, gestureState.dy);
      setJoystick(clamped);

      const [left, right] = toDriveSpeeds(clamped.x, clamped.y);
      if (forwardBlocked && left > 0 && right > 0) {
        setPreviewLeftSpeed(0);
        setPreviewRightSpeed(0);
      } else {
        setPreviewLeftSpeed(left);
        setPreviewRightSpeed(right);
      }

      publishDriveCommand(left, right, false);
    },
    onPanResponderRelease: () => {
      resetJoystick(true);
    },
    onPanResponderTerminate: () => {
      resetJoystick(true);
    },
  }), [
    clampToRing,
    controlsLocked,
    forwardBlocked,
    publishDriveCommand,
    resetJoystick,
    toDriveSpeeds,
  ]);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.background.primary} />
      
      <ConnectionStatusBar />
      
      <ScrollView 
        style={styles.content}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
        scrollEnabled={!isDragging}
      >
        {/* Status Warning */}
        {isUnavailable && (
          <View style={styles.warningBanner}>
            <Icon name="alert-circle" size={20} color={colors.text.primary} />
            <Text style={styles.warningText}>
              {!connected ? 'Not connected to broker' :
               'Wheelchair device offline'}
            </Text>
          </View>
        )}

        {estopActive && (
          <View style={styles.lockBanner}>
            <Icon name="lock" size={20} color={colors.text.primary} />
            <Text style={styles.warningText}>
              🔒 Emergency stop active — controls locked
            </Text>
          </View>
        )}

        {/* RPM Configuration */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>RPM Limit</Text>
          <View style={styles.speedRow}>
            <Text style={styles.speedValue}>{maxSpeed}</Text>
            <Text style={styles.speedUnit}>/ 255</Text>
          </View>
          <Slider
            style={styles.slider}
            minimumValue={0}
            maximumValue={255}
            step={5}
            value={maxSpeed}
            onValueChange={handleSpeedChange}
            onSlidingComplete={handleSpeedChangeComplete}
            minimumTrackTintColor={colors.accent.primary}
            maximumTrackTintColor={colors.background.tertiary}
            thumbTintColor={colors.accent.primary}
            disabled={!connected}
          />
          <View style={styles.sliderLabels}>
            <Text style={styles.sliderLabel}>Slow</Text>
            <Text style={styles.sliderLabel}>Fast</Text>
          </View>
          {slopeLimited && effectiveMaxSpeed !== null && (
            <Text style={styles.slopeLimitLabel}>
              Max: {effectiveMaxSpeed}/255 — slope limited
            </Text>
          )}
        </View>

        {/* Live Stats */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Icon name="speedometer" size={24} color={colors.text.secondary} />
            <Text style={styles.statValue}>
              {speed !== null ? speed.toFixed(1) : '--'}
            </Text>
            <Text style={styles.statLabel}>km/h</Text>
          </View>
          
          <View style={styles.statCard}>
            <Icon 
              name="radar" 
              size={24} 
              color={obstacleDistance !== null && obstacleDistance < OBSTACLE.STOP_CM
                ? colors.status.critical 
                : colors.text.secondary
              } 
            />
            <Text style={[
              styles.statValue,
              obstacleDistance !== null && obstacleDistance < OBSTACLE.STOP_CM && styles.statCritical,
            ]}>
              {obstacleDistance !== null ? Math.round(obstacleDistance) : '--'}
            </Text>
            <Text style={styles.statLabel}>cm ahead</Text>
          </View>
        </View>

        {/* Joystick Control */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Motor Control</Text>
          {forwardBlocked && !estopActive && (
            <View style={styles.obstacleBanner}>
              <Text style={styles.warningText}>
                ⚠️ Obstacle detected — forward blocked
              </Text>
            </View>
          )}
          <View style={styles.speedPreviewRow}>
            <View style={styles.speedPreviewItem}>
              <Text style={styles.speedPreviewLabel}>Left</Text>
              <Text style={styles.speedPreviewValue}>{previewLeftSpeed}</Text>
            </View>
            <View style={styles.speedPreviewItem}>
              <Text style={styles.speedPreviewLabel}>Right</Text>
              <Text style={styles.speedPreviewValue}>{previewRightSpeed}</Text>
            </View>
          </View>
          <View
            style={[
              styles.joystickBase,
              controlsLocked && styles.joystickDisabled,
            ]}
            {...panResponder.panHandlers}
          >
            <View style={styles.crosshairHorizontal} />
            <View style={styles.crosshairVertical} />
            <Icon name="chevron-up" size={26} color={colors.text.muted} style={styles.arrowUp} />
            <Icon name="chevron-right" size={26} color={colors.text.muted} style={styles.arrowRight} />
            <Icon name="chevron-down" size={26} color={colors.text.muted} style={styles.arrowDown} />
            <Icon name="chevron-left" size={26} color={colors.text.muted} style={styles.arrowLeft} />
            <View
              style={[
                styles.joystickThumb,
                {
                  transform: [
                    { translateX: joystick.x },
                    { translateY: joystick.y },
                  ],
                },
              ]}
              pointerEvents="none"
            >
              <Icon name="gamepad-variant" size={30} color={colors.text.primary} />
            </View>
            {estopActive && (
              <View style={styles.lockOverlay} pointerEvents="none">
                <Icon name="lock" size={36} color={colors.text.primary} />
              </View>
            )}
          </View>
          <Text style={styles.joystickHint}>Drag to drive • Release to stop</Text>
        </View>

        {/* Safety Note */}
        <View style={styles.safetyNote}>
          <Icon name="shield-alert" size={20} color={colors.status.warning} />
          <Text style={styles.safetyText}>
            Remote control is for assistance only.{'\n'}
            Always maintain visual contact with wheelchair user.
          </Text>
        </View>
      </ScrollView>

      <EmergencyStopButton />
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
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.status.critical,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.md,
  },
  warningText: {
    ...typography.body,
    color: colors.text.primary,
    flex: 1,
  },
  lockBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.background.tertiary,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.status.offline,
    marginBottom: spacing.md,
  },
  section: {
    backgroundColor: colors.background.secondary,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  sectionTitle: {
    ...typography.label,
    color: colors.text.secondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing.sm,
  },
  speedRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: spacing.md,
  },
  speedValue: {
    ...typography.metric,
    color: colors.text.primary,
  },
  speedUnit: {
    ...typography.body,
    color: colors.text.muted,
    marginLeft: spacing.xs,
  },
  slider: {
    width: '100%',
    height: 40,
  },
  sliderLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  sliderLabel: {
    ...typography.caption,
    color: colors.text.muted,
  },
  slopeLimitLabel: {
    ...typography.caption,
    color: colors.status.warning,
    marginTop: spacing.sm,
  },
  statsRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  statCard: {
    flex: 1,
    backgroundColor: colors.background.secondary,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    alignItems: 'center',
  },
  statValue: {
    ...typography.h2,
    color: colors.text.primary,
    marginTop: spacing.xs,
  },
  statCritical: {
    color: colors.status.critical,
  },
  statLabel: {
    ...typography.caption,
    color: colors.text.muted,
  },
  obstacleBanner: {
    backgroundColor: 'rgba(255, 184, 0, 0.15)',
    borderWidth: 1,
    borderColor: colors.status.warning,
    borderRadius: borderRadius.md,
    padding: spacing.sm,
    marginBottom: spacing.md,
  },
  speedPreviewRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  speedPreviewItem: {
    flex: 1,
    backgroundColor: colors.background.tertiary,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.sm,
    alignItems: 'center',
  },
  speedPreviewLabel: {
    ...typography.caption,
    color: colors.text.muted,
  },
  speedPreviewValue: {
    ...typography.h3,
    color: colors.text.primary,
    marginTop: spacing.xs,
    fontFamily: 'monospace',
  },
  joystickBase: {
    width: JOYSTICK_SIZE,
    height: JOYSTICK_SIZE,
    alignSelf: 'center',
    borderRadius: JOYSTICK_SIZE / 2,
    backgroundColor: colors.background.tertiary,
    borderWidth: 2,
    borderColor: colors.background.primary,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  joystickDisabled: {
    opacity: 0.45,
  },
  crosshairHorizontal: {
    position: 'absolute',
    width: JOYSTICK_SIZE - 40,
    height: 1,
    backgroundColor: colors.background.secondary,
  },
  crosshairVertical: {
    position: 'absolute',
    width: 1,
    height: JOYSTICK_SIZE - 40,
    backgroundColor: colors.background.secondary,
  },
  arrowUp: {
    position: 'absolute',
    top: 8,
  },
  arrowRight: {
    position: 'absolute',
    right: 8,
  },
  arrowDown: {
    position: 'absolute',
    bottom: 8,
  },
  arrowLeft: {
    position: 'absolute',
    left: 8,
  },
  joystickThumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    backgroundColor: colors.accent.primary,
    borderWidth: 2,
    borderColor: colors.accent.secondary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  lockOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    borderRadius: JOYSTICK_SIZE / 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  joystickHint: {
    ...typography.caption,
    color: colors.text.muted,
    textAlign: 'center',
    marginTop: spacing.md,
  },
  safetyNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: 'rgba(255, 184, 0, 0.1)',
    padding: spacing.md,
    borderRadius: borderRadius.md,
    borderLeftWidth: 3,
    borderLeftColor: colors.status.warning,
  },
  safetyText: {
    ...typography.caption,
    color: colors.text.secondary,
    flex: 1,
    lineHeight: 18,
  },
});
