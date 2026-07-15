/**
 * Emergency Stop Button
 * 
 * A prominent, well-designed emergency stop button that:
 * - Uses a circular design with pulsing animation when active
 * - Requires 500ms hold to prevent accidental activation
 * - Shows clear visual progress during hold
 * - Works for both user and caregiver roles
 * - Has a prominent clear button when E-stop is active
 */

import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Animated,
  Vibration,
  Modal,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import ReactNativeHapticFeedback from 'react-native-haptic-feedback';
import { colors, typography, borderRadius, spacing } from '../theme';
import { MQTTService } from '../services';
import { useSettingsStore, useSensorStore, useMQTTStore } from '../stores';

const HOLD_DURATION = 500; // ms to hold for activation

interface EmergencyStopButtonProps {
  disabled?: boolean;
}

export const EmergencyStopButton: React.FC<EmergencyStopButtonProps> = ({ disabled }) => {
  const [isHolding, setIsHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const holdTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const startTime = useRef<number>(0);
  const animatedScale = useRef(new Animated.Value(1)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  
  const role = useSettingsStore((s) => s.role);
  const estopActive = useSensorStore((s) => s.estopActive);
  const estopSource = useSensorStore((s) => s.estopSource);
  const connected = useMQTTStore((s) => s.connectionStatus === 'connected');

  const hapticOptions = useMemo(
    () => ({
      enableVibrateFallback: true,
      ignoreAndroidSystemSettings: false,
    }),
    []
  );

  // Pulsing animation when E-stop is active
  useEffect(() => {
    if (estopActive) {
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.05,
            duration: 800,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 800,
            useNativeDriver: true,
          }),
        ])
      );
      pulse.start();
      return () => pulse.stop();
    } else {
      pulseAnim.setValue(1);
    }
  }, [estopActive, pulseAnim]);

  const triggerEmergencyStop = useCallback(() => {
    // Trigger strong haptic feedback
    ReactNativeHapticFeedback.trigger('notificationError', hapticOptions);
    Vibration.vibrate([0, 100, 50, 100]);

    // Send emergency stop command
    const source = role === 'caregiver' ? 'app_caregiver' : 'app_user';
    MQTTService.sendEmergencyStop(source);
  }, [hapticOptions, role]);

  const handlePressIn = useCallback(() => {
    if (disabled || estopActive || !connected) return;

    setIsHolding(true);
    startTime.current = Date.now();

    // Light haptic on touch
    ReactNativeHapticFeedback.trigger('impactLight', hapticOptions);

    // Animate scale
    Animated.spring(animatedScale, {
      toValue: 0.95,
      useNativeDriver: true,
    }).start();

    // Start progress tracking
    holdTimer.current = setInterval(() => {
      const elapsed = Date.now() - startTime.current;
      const newProgress = Math.min(elapsed / HOLD_DURATION, 1);
      setProgress(newProgress);

      if (newProgress >= 1) {
        clearInterval(holdTimer.current!);
        triggerEmergencyStop();
        setIsHolding(false);
        setProgress(0);
      }
    }, 16); // ~60fps
  }, [disabled, estopActive, connected, animatedScale, triggerEmergencyStop, hapticOptions]);

  const handlePressOut = useCallback(() => {
    if (holdTimer.current) {
      clearInterval(holdTimer.current);
      holdTimer.current = null;
    }

    setIsHolding(false);
    setProgress(0);

    Animated.spring(animatedScale, {
      toValue: 1,
      useNativeDriver: true,
    }).start();
  }, [animatedScale]);

  const sourceLabel = useCallback(() => {
    switch (estopSource) {
      case 'fall':
        return 'Stopped by: Fall Detection';
      case 'hardware':
        return 'Stopped by: Hardware Button';
      case 'mqtt':
        return 'Stopped by: App';
      case 'none':
      default:
        return 'Stopped by: Unknown';
    }
  }, [estopSource]);

  const handleConfirmClear = useCallback(() => {
    ReactNativeHapticFeedback.trigger('impactMedium', hapticOptions);
    const source = role === 'caregiver' ? 'app_caregiver' : 'app_user';
    MQTTService.clearEmergencyStop(source);
    
    // Optimistic update for immediate feedback
    useSensorStore.getState().setEstopActive(false);
    
    setShowClearConfirm(false);
  }, [hapticOptions, role]);

  const isDisabled = disabled || !connected;

  // E-stop is active - show active state with clear button (for both roles)
  if (estopActive) {
    return (
      <View style={styles.container}>
        <Animated.View 
          style={[
            styles.activeContainer,
            { transform: [{ scale: pulseAnim }] }
          ]}
        >
          <View style={styles.activeHeader}>
            <View style={styles.warningIconContainer}>
              <Icon name="alert-octagon" size={32} color={colors.text.primary} />
            </View>
            <View style={styles.activeTextContainer}>
              <Text style={styles.activeTitle}>EMERGENCY STOP</Text>
              <Text style={styles.activeSubtitle}>{sourceLabel()}</Text>
            </View>
          </View>
          
          <Pressable
            style={({ pressed }) => [
              styles.clearButton,
              !connected && styles.clearButtonDisabled,
              pressed && styles.clearButtonPressed,
            ]}
            onPress={() => setShowClearConfirm(true)}
            disabled={!connected}
          >
            <Icon name="refresh" size={20} color={colors.text.primary} />
            <Text style={styles.clearButtonText}>CLEAR EMERGENCY STOP</Text>
          </Pressable>
        </Animated.View>

        <Modal
          visible={showClearConfirm}
          transparent
          animationType="fade"
          onRequestClose={() => setShowClearConfirm(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Clear Emergency Stop</Text>
              <Text style={styles.modalText}>
                Are you sure you want to clear the emergency stop?
              </Text>
              <View style={styles.modalActions}>
                <Pressable
                  style={[styles.modalButton, styles.modalCancel]}
                  onPress={() => setShowClearConfirm(false)}
                >
                  <Text style={styles.modalCancelText}>CANCEL</Text>
                </Pressable>
                <Pressable
                  style={[styles.modalButton, styles.modalConfirm]}
                  onPress={handleConfirmClear}
                >
                  <Text style={styles.modalConfirmText}>CONFIRM</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      </View>
    );
  }

  // Normal state - show E-stop button
  return (
    <View style={styles.container}>
      <Animated.View 
        style={[
          styles.buttonWrapper,
          { transform: [{ scale: animatedScale }] }
        ]}
      >
        <Pressable
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          disabled={isDisabled}
          style={[
            styles.button,
            isDisabled && styles.buttonDisabled,
          ]}
        >
          {/* Progress ring */}
          {isHolding && (
            <View style={styles.progressContainer}>
              <View 
                style={[
                  styles.progressFill,
                  { 
                    width: `${progress * 100}%`,
                    backgroundColor: progress > 0.8 
                      ? 'rgba(255, 255, 255, 0.4)' 
                      : 'rgba(255, 255, 255, 0.2)'
                  }
                ]} 
              />
            </View>
          )}
          
          <View style={styles.buttonContent}>
            <View style={[
              styles.iconContainer,
              isDisabled && styles.iconContainerDisabled,
            ]}>
              <Icon 
                name="hand-back-left" 
                size={28} 
                color={isDisabled ? colors.text.muted : colors.text.primary} 
              />
            </View>
            
            <View style={styles.textContainer}>
              <Text style={[
                styles.buttonTitle,
                isDisabled && styles.textDisabled
              ]}>
                {isHolding ? 'RELEASE TO CANCEL' : 'EMERGENCY STOP'}
              </Text>
              <Text style={[
                styles.buttonSubtitle,
                isDisabled && styles.textDisabled
              ]}>
                {isHolding 
                  ? `${Math.round(progress * 100)}% - Keep holding...`
                  : !connected 
                    ? 'Disconnected'
                    : 'Hold for 0.5s to activate'
                }
              </Text>
            </View>
          </View>
        </Pressable>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    paddingTop: spacing.sm,
  },
  buttonWrapper: {
    width: '100%',
  },
  button: {
    backgroundColor: '#B91C1C',
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 2,
    borderColor: '#DC2626',
  },
  buttonDisabled: {
    backgroundColor: colors.background.tertiary,
    borderColor: colors.background.tertiary,
  },
  progressContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.2)',
  },
  progressFill: {
    position: 'absolute',
    top: 0,
    left: 0,
    bottom: 0,
  },
  buttonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    gap: spacing.md,
  },
  iconContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  iconContainerDisabled: {
    backgroundColor: colors.background.secondary,
    borderColor: colors.background.tertiary,
  },
  textContainer: {
    flex: 1,
  },
  buttonTitle: {
    ...typography.h3,
    color: colors.text.primary,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  buttonSubtitle: {
    ...typography.caption,
    color: 'rgba(255, 255, 255, 0.7)',
    marginTop: 2,
  },
  textDisabled: {
    color: colors.text.muted,
  },
  // Active state styles
  activeContainer: {
    backgroundColor: '#166534',
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    borderWidth: 2,
    borderColor: '#22C55E',
  },
  activeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  warningIconContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  activeTextContainer: {
    flex: 1,
  },
  activeTitle: {
    ...typography.h3,
    color: colors.text.primary,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  activeSubtitle: {
    ...typography.caption,
    color: 'rgba(255, 255, 255, 0.85)',
    marginTop: 2,
  },
  clearButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  clearButtonPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
  },
  clearButtonDisabled: {
    opacity: 0.6,
  },
  clearButtonText: {
    ...typography.bodyBold,
    color: colors.text.primary,
    letterSpacing: 0.5,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: colors.background.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    width: '100%',
    backgroundColor: colors.background.secondary,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.background.tertiary,
  },
  modalTitle: {
    ...typography.h3,
    color: colors.text.primary,
    marginBottom: spacing.sm,
  },
  modalText: {
    ...typography.body,
    color: colors.text.secondary,
    marginBottom: spacing.lg,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
  modalButton: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
  },
  modalCancel: {
    backgroundColor: colors.background.tertiary,
  },
  modalConfirm: {
    backgroundColor: colors.status.warning,
  },
  modalCancelText: {
    ...typography.bodyBold,
    color: colors.text.primary,
  },
  modalConfirmText: {
    ...typography.bodyBold,
    color: colors.text.inverse,
  },
});
