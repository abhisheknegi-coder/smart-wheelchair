/**
 * Alert Modal
 * 
 * Full-screen modal overlay for critical alerts (fall detected, SOS)
 * Cannot be dismissed for 3 seconds
 * Shows: warning icon, GPS coordinates, timestamp, "View on Map" button
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Pressable,
  Vibration,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors, typography, spacing, borderRadius } from '../theme';
import { useAlertStore, useSettingsStore } from '../stores';
import type { Alert } from '../types';

const DISMISS_DELAY = 3000; // 3 seconds before can dismiss

interface AlertModalProps {
  onViewMap?: (lat: number, lon: number) => void;
}

export const AlertModal: React.FC<AlertModalProps> = ({ onViewMap }) => {
  const activeModal = useAlertStore((s) => s.activeModal);
  const dismissModal = useAlertStore((s) => s.dismissModal);
  const acknowledgeAlert = useAlertStore((s) => s.acknowledgeAlert);
  const role = useSettingsStore((s) => s.role);
  
  const [canDismiss, setCanDismiss] = useState(false);
  const [countdown, setCountdown] = useState(3);

  useEffect(() => {
    if (activeModal) {
      setCanDismiss(false);
      setCountdown(3);
      
      // Countdown timer
      const interval = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(interval);
            setCanDismiss(true);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);

      return () => clearInterval(interval);
    }
  }, [activeModal]);

  const handleDismiss = useCallback(() => {
    if (!canDismiss || !activeModal) return;
    
    acknowledgeAlert(activeModal.id);
    dismissModal();
  }, [canDismiss, activeModal, acknowledgeAlert, dismissModal]);

  const handleViewMap = useCallback(() => {
    if (!activeModal || !onViewMap) return;
    
    const { lat, lon } = activeModal.data.location as { lat: number; lon: number } || {};
    if (lat && lon) {
      acknowledgeAlert(activeModal.id);
      dismissModal();
      onViewMap(lat, lon);
    }
  }, [activeModal, onViewMap, acknowledgeAlert, dismissModal]);

  if (!activeModal) return null;

  const isFallAlert = activeModal.type === 'fall';
  const isSOSAlert = activeModal.type === 'sos';
  const isCritical = isFallAlert || isSOSAlert;
  const timestamp = new Date(activeModal.timestamp).toLocaleString();
  const location = activeModal.data.location as { lat: number; lon: number } | undefined;

  // Determine alert appearance based on type
  const alertConfig = {
    fall: {
      icon: 'alert',
      title: 'FALL DETECTED',
      color: colors.status.critical,
      bgColor: 'rgba(255, 59, 59, 0.15)',
    },
    sos: {
      icon: 'hand-wave',
      title: 'SOS - HELP NEEDED',
      color: '#FF6600',
      bgColor: 'rgba(255, 102, 0, 0.15)',
    },
    default: {
      icon: 'alert-circle',
      title: 'ALERT',
      color: colors.status.warning,
      bgColor: 'rgba(255, 184, 0, 0.15)',
    },
  };

  const config = alertConfig[activeModal.type as keyof typeof alertConfig] || alertConfig.default;

  return (
    <Modal
      visible={true}
      transparent
      animationType="fade"
      statusBarTranslucent
    >
      <View style={styles.overlay}>
        <View style={[styles.modal, { borderColor: config.color }]}>
          {/* Icon */}
          <View style={[styles.iconContainer, { backgroundColor: config.bgColor }]}>
            <Icon 
              name={config.icon}
              size={64}
              color={config.color}
            />
          </View>

          {/* Title */}
          <Text style={[styles.title, { color: config.color }]}>
            {config.title}
          </Text>

          {/* SOS specific message */}
          {isSOSAlert && (
            <Text style={styles.sosMessage}>
              The wheelchair user is requesting assistance!
            </Text>
          )}

          {/* Details */}
          <View style={styles.details}>
            {location && (
              <View style={styles.detailRow}>
                <Icon name="map-marker" size={20} color={colors.text.secondary} />
                <Text style={styles.detailText}>
                  {location.lat.toFixed(6)}, {location.lon.toFixed(6)}
                </Text>
              </View>
            )}
            
            <View style={styles.detailRow}>
              <Icon name="clock-outline" size={20} color={colors.text.secondary} />
              <Text style={styles.detailText}>{timestamp}</Text>
            </View>

            {isFallAlert && (activeModal.data.sensor_snapshot as { accel_magnitude?: number } | undefined) !== undefined && (
              <View style={styles.detailRow}>
                <Icon name="gauge" size={20} color={colors.text.secondary} />
                <Text style={styles.detailText}>
                  Impact: {((activeModal.data.sensor_snapshot as { accel_magnitude?: number })?.accel_magnitude ?? 0).toFixed(1)} g
                </Text>
              </View>
            )}
          </View>

          {/* Buttons */}
          <View style={styles.buttons}>
            {role === 'caregiver' && location && onViewMap && (
              <Pressable
                style={[styles.button, styles.mapButton]}
                onPress={handleViewMap}
                disabled={!canDismiss}
              >
                <Icon name="map" size={20} color={colors.text.primary} />
                <Text style={styles.buttonText}>View on Map</Text>
              </Pressable>
            )}

            <Pressable
              style={[
                styles.button,
                styles.dismissButton,
                !canDismiss && styles.buttonDisabled,
              ]}
              onPress={handleDismiss}
              disabled={!canDismiss}
            >
              <Text style={styles.buttonText}>
                {canDismiss ? 'Dismiss' : `Wait ${countdown}s`}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: colors.background.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  modal: {
    backgroundColor: colors.background.secondary,
    borderRadius: borderRadius.xl,
    padding: spacing.xl,
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
    borderWidth: 2,
  },
  iconContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  title: {
    ...typography.h1,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  sosMessage: {
    ...typography.body,
    color: colors.text.secondary,
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  details: {
    width: '100%',
    gap: spacing.sm,
    marginBottom: spacing.xl,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  detailText: {
    ...typography.body,
    color: colors.text.secondary,
    flex: 1,
  },
  buttons: {
    width: '100%',
    gap: spacing.md,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: borderRadius.md,
  },
  mapButton: {
    backgroundColor: colors.accent.primary,
  },
  dismissButton: {
    backgroundColor: colors.background.tertiary,
    borderWidth: 1,
    borderColor: colors.text.muted,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    ...typography.bodyBold,
    color: colors.text.primary,
  },
});
