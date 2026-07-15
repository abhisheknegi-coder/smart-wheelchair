/**
 * Virtual Joystick Control
 * 
 * A touch-based virtual joystick for smooth motor control:
 * - Drag in any direction for proportional speed control
 * - Distance from center = speed magnitude
 * - Angle determines left/right motor differential (steering)
 * - Returns to center on release, sends stop command
 * - Haptic feedback on touch
 */

import React, { useRef, useCallback, useState, useMemo } from 'react';
import {
  View,
  StyleSheet,
  Text,
  PanResponder,
  Animated,
  GestureResponderEvent,
  PanResponderGestureState,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import { colors, typography, spacing, borderRadius } from '../theme';
import { MQTTService } from '../services';
import { useMQTTStore, useSettingsStore } from '../stores';

const JOYSTICK_SIZE = 200;
const KNOB_SIZE = 70;
const MAX_DISTANCE = (JOYSTICK_SIZE - KNOB_SIZE) / 2;
const COMMAND_INTERVAL = 100; // Send commands at 10Hz for smooth control

interface VirtualJoystickProps {
  onTouchStart?: () => void;
  onTouchEnd?: () => void;
}

export const VirtualJoystick: React.FC<VirtualJoystickProps> = ({
  onTouchStart,
  onTouchEnd,
}) => {
  const maxSpeed = useSettingsStore((s) => s.maxSpeed);
  const deviceOnline = useMQTTStore((s) => s.deviceOnline);
  const connected = useMQTTStore((s) => s.connectionStatus === 'connected');
  
  const [isActive, setIsActive] = useState(false);
  const [currentSpeeds, setCurrentSpeeds] = useState<[number, number]>([0, 0]);
  
  const knobPosition = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const commandInterval = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastCommandRef = useRef<[number, number]>([0, 0]);
  const isDisabledRef = useRef(false);
  const onTouchStartRef = useRef(onTouchStart);
  const onTouchEndRef = useRef(onTouchEnd);
  
  // Update refs when props/state change
  isDisabledRef.current = !connected || !deviceOnline;
  onTouchStartRef.current = onTouchStart;
  onTouchEndRef.current = onTouchEnd;
  const isDisabled = isDisabledRef.current;

  /**
   * Convert joystick position to motor speeds using differential drive model
   */
  const calculateMotorSpeeds = useCallback((x: number, y: number): [number, number] => {
    // Normalize to -1 to 1 range
    const normalizedX = Math.max(-1, Math.min(1, x / MAX_DISTANCE));
    const normalizedY = Math.max(-1, Math.min(1, -y / MAX_DISTANCE)); // Invert Y (up = forward)
    
    // Calculate distance from center (0-1)
    const distance = Math.min(1, Math.sqrt(normalizedX * normalizedX + normalizedY * normalizedY));
    
    // Dead zone - ignore very small movements
    if (distance < 0.1) {
      return [0, 0];
    }
    
    // Calculate throttle and steering
    const throttle = normalizedY; // -1 (back) to 1 (forward)
    const steering = normalizedX; // -1 (left) to 1 (right)
    
    // Differential drive mixing
    let leftSpeed = throttle + steering;
    let rightSpeed = throttle - steering;
    
    // Normalize if either exceeds 1
    const maxMagnitude = Math.max(Math.abs(leftSpeed), Math.abs(rightSpeed));
    if (maxMagnitude > 1) {
      leftSpeed /= maxMagnitude;
      rightSpeed /= maxMagnitude;
    }
    
    // Scale to actual speed range
    const scaledLeft = Math.round(leftSpeed * maxSpeed);
    const scaledRight = Math.round(rightSpeed * maxSpeed);
    
    return [scaledLeft, scaledRight];
  }, [maxSpeed]);

  const sendMotorCommand = useCallback((left: number, right: number) => {
    // Only send if speeds changed to reduce MQTT traffic
    if (left === lastCommandRef.current[0] && right === lastCommandRef.current[1]) {
      return;
    }
    
    lastCommandRef.current = [left, right];
    
    if (left === 0 && right === 0) {
      MQTTService.sendStopCommand();
    } else {
      MQTTService.sendMotorCommand(left, right);
    }
  }, []);

  const stopCommandLoop = useCallback(() => {
    if (commandInterval.current) {
      clearInterval(commandInterval.current);
      commandInterval.current = null;
    }
    
    // Send stop and reset
    lastCommandRef.current = [0, 0];
    setCurrentSpeeds([0, 0]);
    MQTTService.sendStopCommand();
  }, []);

  const startCommandLoop = useCallback(() => {
    // Clear any existing interval
    if (commandInterval.current) {
      clearInterval(commandInterval.current);
    }
    
    // Set up continuous command sending
    commandInterval.current = setInterval(() => {
      // @ts-ignore - accessing internal value
      const currentX = knobPosition.x._value;
      // @ts-ignore
      const currentY = knobPosition.y._value;
      const [left, right] = calculateMotorSpeeds(currentX, currentY);
      setCurrentSpeeds([left, right]);
      sendMotorCommand(left, right);
    }, COMMAND_INTERVAL);
  }, [calculateMotorSpeeds, sendMotorCommand, knobPosition]);

  // Create PanResponder with useMemo to ensure it captures current refs
  const panResponder = useMemo(() => 
    PanResponder.create({
      // CRITICAL: These must return true to capture touches from ScrollView
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      
      onPanResponderGrant: (
        _evt: GestureResponderEvent,
        _gestureState: PanResponderGestureState
      ) => {
        if (isDisabledRef.current) return;
        
        setIsActive(true);
        onTouchStartRef.current?.();
        
        try {
          ReactNativeHapticFeedback.trigger('impactLight');
        } catch (e) {
          // Haptics not available
        }
        
        knobPosition.setValue({ x: 0, y: 0 });
        startCommandLoop();
      },
      
      onPanResponderMove: (
        _evt: GestureResponderEvent,
        gestureState: PanResponderGestureState
      ) => {
        if (isDisabledRef.current) return;
        
        // Constrain to circular area
        let x = gestureState.dx;
        let y = gestureState.dy;
        
        const distance = Math.sqrt(x * x + y * y);
        if (distance > MAX_DISTANCE) {
          const scale = MAX_DISTANCE / distance;
          x *= scale;
          y *= scale;
        }
        
        knobPosition.setValue({ x, y });
        
        // Update speeds display
        const [left, right] = calculateMotorSpeeds(x, y);
        setCurrentSpeeds([left, right]);
      },
      
      onPanResponderRelease: () => {
        setIsActive(false);
        onTouchEndRef.current?.();
        
        // Animate back to center
        Animated.spring(knobPosition, {
          toValue: { x: 0, y: 0 },
          useNativeDriver: false,
          friction: 5,
          tension: 100,
        }).start();
        
        // Stop motors
        stopCommandLoop();
        
        try {
          ReactNativeHapticFeedback.trigger('impactLight');
        } catch (e) {
          // Haptics not available
        }
      },
      
      onPanResponderTerminate: () => {
        setIsActive(false);
        onTouchEndRef.current?.();
        knobPosition.setValue({ x: 0, y: 0 });
        stopCommandLoop();
      },
    }),
  [knobPosition, startCommandLoop, stopCommandLoop, calculateMotorSpeeds]);

  return (
    <View style={styles.container}>
      {/* Status indicator */}
      {isDisabled && (
        <View style={styles.statusBanner}>
          <Icon name="wifi-off" size={16} color={colors.text.primary} />
          <Text style={styles.statusText}>
            {!connected ? 'Disconnected' : 'Device Offline'}
          </Text>
        </View>
      )}
      
      {/* Speed display */}
      <View style={styles.speedDisplay}>
        <View style={styles.speedItem}>
          <Text style={styles.speedLabel}>L</Text>
          <Text style={[
            styles.speedValue,
            currentSpeeds[0] > 0 && styles.speedPositive,
            currentSpeeds[0] < 0 && styles.speedNegative,
          ]}>
            {currentSpeeds[0]}
          </Text>
        </View>
        <View style={styles.speedItem}>
          <Text style={styles.speedLabel}>R</Text>
          <Text style={[
            styles.speedValue,
            currentSpeeds[1] > 0 && styles.speedPositive,
            currentSpeeds[1] < 0 && styles.speedNegative,
          ]}>
            {currentSpeeds[1]}
          </Text>
        </View>
      </View>
      
      {/* Joystick - use View with onStartShouldSetResponder for additional capture */}
      <View 
        style={[
          styles.joystickOuter,
          isDisabled && styles.joystickDisabled,
        ]}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        {...panResponder.panHandlers}
      >
        {/* Direction indicators */}
        <View style={styles.directionIndicators} pointerEvents="none">
          <Icon name="chevron-up" size={24} color={colors.text.muted} style={styles.indicatorUp} />
          <Icon name="chevron-down" size={24} color={colors.text.muted} style={styles.indicatorDown} />
          <Icon name="chevron-left" size={24} color={colors.text.muted} style={styles.indicatorLeft} />
          <Icon name="chevron-right" size={24} color={colors.text.muted} style={styles.indicatorRight} />
        </View>
        
        {/* Center crosshair */}
        <View style={styles.crosshair} pointerEvents="none">
          <View style={styles.crosshairH} />
          <View style={styles.crosshairV} />
        </View>
        
        {/* Movable knob */}
        <Animated.View
          style={[
            styles.knob,
            isActive && styles.knobActive,
            {
              transform: [
                { translateX: knobPosition.x },
                { translateY: knobPosition.y },
              ],
            },
          ]}
          pointerEvents="none"
        >
          <Icon 
            name="gamepad-variant" 
            size={28} 
            color={isActive ? colors.text.primary : colors.text.secondary} 
          />
        </Animated.View>
      </View>
      
      {/* Instructions */}
      <Text style={styles.instructions}>
        Drag to control • Release to stop
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    padding: spacing.lg,
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.status.warning,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    marginBottom: spacing.md,
  },
  statusText: {
    ...typography.label,
    color: colors.text.primary,
    fontWeight: '600',
  },
  speedDisplay: {
    flexDirection: 'row',
    gap: spacing.xl,
    marginBottom: spacing.lg,
  },
  speedItem: {
    alignItems: 'center',
  },
  speedLabel: {
    ...typography.caption,
    color: colors.text.muted,
    marginBottom: spacing.xs,
  },
  speedValue: {
    ...typography.h2,
    color: colors.text.primary,
    fontFamily: 'monospace',
    minWidth: 60,
    textAlign: 'center',
  },
  speedPositive: {
    color: colors.status.safe,
  },
  speedNegative: {
    color: colors.status.warning,
  },
  joystickOuter: {
    width: JOYSTICK_SIZE,
    height: JOYSTICK_SIZE,
    borderRadius: JOYSTICK_SIZE / 2,
    backgroundColor: colors.background.secondary,
    borderWidth: 3,
    borderColor: colors.background.tertiary,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  joystickDisabled: {
    opacity: 0.4,
  },
  directionIndicators: {
    position: 'absolute',
    width: '100%',
    height: '100%',
  },
  indicatorUp: {
    position: 'absolute',
    top: 8,
    left: JOYSTICK_SIZE / 2 - 12,
  },
  indicatorDown: {
    position: 'absolute',
    bottom: 8,
    left: JOYSTICK_SIZE / 2 - 12,
  },
  indicatorLeft: {
    position: 'absolute',
    left: 8,
    top: JOYSTICK_SIZE / 2 - 12,
  },
  indicatorRight: {
    position: 'absolute',
    right: 8,
    top: JOYSTICK_SIZE / 2 - 12,
  },
  crosshair: {
    position: 'absolute',
    width: JOYSTICK_SIZE - 60,
    height: JOYSTICK_SIZE - 60,
    justifyContent: 'center',
    alignItems: 'center',
  },
  crosshairH: {
    position: 'absolute',
    width: '100%',
    height: 1,
    backgroundColor: colors.background.tertiary,
  },
  crosshairV: {
    position: 'absolute',
    width: 1,
    height: '100%',
    backgroundColor: colors.background.tertiary,
  },
  knob: {
    width: KNOB_SIZE,
    height: KNOB_SIZE,
    borderRadius: KNOB_SIZE / 2,
    backgroundColor: colors.background.tertiary,
    borderWidth: 3,
    borderColor: colors.accent.primary,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  knobActive: {
    backgroundColor: colors.accent.primary,
    borderColor: colors.accent.secondary,
  },
  instructions: {
    ...typography.caption,
    color: colors.text.muted,
    marginTop: spacing.lg,
  },
});
