/**
 * Alert History Screen
 * 
 * Shows list of past alerts with:
 * - Alert type icon and color
 * - Timestamp
 * - Details
 * - Acknowledged status
 */

import React, { useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  FlatList,
  StatusBar,
  Pressable,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors, typography, spacing, borderRadius } from '../theme';
import { useAlertStore } from '../stores';
import { ConnectionStatusBar, EmergencyStopButton } from '../components';
import type { Alert, AlertType } from '../types';

const getAlertConfig = (type: AlertType) => {
  switch (type) {
    case 'fall':
      return {
        icon: 'alert',
        color: colors.status.critical,
        label: 'Fall Detected',
      };
    case 'battery':
      return {
        icon: 'battery-alert',
        color: colors.status.warning,
        label: 'Low Battery',
      };
    case 'obstacle':
      return {
        icon: 'radar',
        color: colors.status.warning,
        label: 'Obstacle Detected',
      };
    case 'emergency':
      return {
        icon: 'stop-circle',
        color: colors.status.critical,
        label: 'Emergency Stop',
      };
    case 'offline':
      return {
        icon: 'wifi-off',
        color: colors.status.offline,
        label: 'Device Offline',
      };
    default:
      return {
        icon: 'alert-circle',
        color: colors.text.muted,
        label: 'Alert',
      };
  }
};

interface AlertItemProps {
  alert: Alert;
  onAcknowledge: (id: string) => void;
}

const AlertItem: React.FC<AlertItemProps> = ({ alert, onAcknowledge }) => {
  const config = getAlertConfig(alert.type);
  const timestamp = new Date(alert.timestamp).toLocaleString();

  const getDetailText = () => {
    switch (alert.type) {
      case 'fall':
        const loc = alert.data.location as { lat: number; lon: number } | undefined;
        return loc ? `Location: ${loc.lat.toFixed(4)}, ${loc.lon.toFixed(4)}` : '';
      case 'battery':
        return `${alert.data.percent}% (${(alert.data.voltage as number)?.toFixed(2)}V)`;
      case 'obstacle':
        return `Distance: ${alert.data.distance}cm`;
      case 'emergency':
        return `Source: ${alert.data.source}`;
      default:
        return '';
    }
  };

  return (
    <View style={[
      styles.alertItem,
      !alert.acknowledged && styles.alertItemUnread,
    ]}>
      <View style={[styles.alertIcon, { backgroundColor: `${config.color}20` }]}>
        <Icon name={config.icon} size={24} color={config.color} />
      </View>
      
      <View style={styles.alertContent}>
        <View style={styles.alertHeader}>
          <Text style={styles.alertLabel}>{config.label}</Text>
          {!alert.acknowledged && (
            <View style={styles.unreadDot} />
          )}
        </View>
        <Text style={styles.alertTime}>{timestamp}</Text>
        {getDetailText() && (
          <Text style={styles.alertDetail}>{getDetailText()}</Text>
        )}
      </View>
      
      {!alert.acknowledged && (
        <Pressable
          style={styles.ackButton}
          onPress={() => onAcknowledge(alert.id)}
        >
          <Icon name="check" size={20} color={colors.text.primary} />
        </Pressable>
      )}
    </View>
  );
};

export const AlertHistoryScreen: React.FC = () => {
  const alerts = useAlertStore((s) => s.alerts);
  const acknowledgeAlert = useAlertStore((s) => s.acknowledgeAlert);
  const clearAlerts = useAlertStore((s) => s.clearAlerts);

  const handleAcknowledge = useCallback((id: string) => {
    acknowledgeAlert(id);
  }, [acknowledgeAlert]);

  const renderItem = useCallback(({ item }: { item: Alert }) => (
    <AlertItem alert={item} onAcknowledge={handleAcknowledge} />
  ), [handleAcknowledge]);

  const keyExtractor = useCallback((item: Alert) => item.id, []);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.background.primary} />
      
      <ConnectionStatusBar />
      
      <View style={styles.header}>
        <Text style={styles.title}>Alert History</Text>
        {alerts.length > 0 && (
          <Pressable style={styles.clearButton} onPress={clearAlerts}>
            <Text style={styles.clearButtonText}>Clear All</Text>
          </Pressable>
        )}
      </View>

      {alerts.length > 0 ? (
        <FlatList
          data={alerts}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      ) : (
        <View style={styles.emptyState}>
          <Icon name="bell-off-outline" size={64} color={colors.text.muted} />
          <Text style={styles.emptyTitle}>No Alerts</Text>
          <Text style={styles.emptyText}>
            Alert history will appear here when events occur
          </Text>
        </View>
      )}

      <EmergencyStopButton />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background.primary,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  title: {
    ...typography.h2,
    color: colors.text.primary,
  },
  clearButton: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  clearButtonText: {
    ...typography.label,
    color: colors.accent.primary,
  },
  listContent: {
    padding: spacing.md,
    paddingTop: 0,
  },
  alertItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background.secondary,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  alertItemUnread: {
    borderLeftWidth: 3,
    borderLeftColor: colors.accent.primary,
  },
  alertIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  alertContent: {
    flex: 1,
  },
  alertHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  alertLabel: {
    ...typography.bodyBold,
    color: colors.text.primary,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.accent.primary,
  },
  alertTime: {
    ...typography.caption,
    color: colors.text.muted,
    marginTop: 2,
  },
  alertDetail: {
    ...typography.caption,
    color: colors.text.secondary,
    marginTop: spacing.xs,
  },
  ackButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.background.tertiary,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: spacing.sm,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  emptyTitle: {
    ...typography.h2,
    color: colors.text.primary,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  emptyText: {
    ...typography.body,
    color: colors.text.secondary,
    textAlign: 'center',
  },
});
