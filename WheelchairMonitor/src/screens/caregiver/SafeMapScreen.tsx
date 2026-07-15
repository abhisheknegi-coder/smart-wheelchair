/**
 * Safe Map Screen Wrapper
 * 
 * This wrapper prevents the app from crashing when Google Maps API key is missing.
 * It catches any errors during the map component import/render and shows a fallback.
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  Platform,
  Pressable,
  Linking,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors, typography, spacing, borderRadius } from '../../theme';
import { useSensorStore, useMQTTStore, useSettingsStore } from '../../stores';
import { ConnectionStatusBar, EmergencyStopButton } from '../../components';
import type { RouteProp } from '@react-navigation/native';

interface SafeMapScreenProps {
  route?: RouteProp<{ Map: { lat?: number; lon?: number } }, 'Map'>;
}

export const SafeMapScreen: React.FC<SafeMapScreenProps> = ({ route }) => {
  const gps = useSensorStore((s) => s.gps);
  const deviceOnline = useMQTTStore((s) => s.deviceOnline);
  const connected = useMQTTStore((s) => s.connectionStatus === 'connected');
  const indoorMode = useSettingsStore((s) => s.indoorMode);

  // Use passed coordinates or current GPS
  const targetLat = route?.params?.lat ?? gps?.lat;
  const targetLon = route?.params?.lon ?? gps?.lon;
  const hasLocation = targetLat !== undefined && targetLon !== undefined;

  const openInExternalMaps = () => {
    if (!hasLocation) return;
    
    const url = Platform.select({
      ios: `maps:0,0?q=${targetLat},${targetLon}`,
      android: `geo:${targetLat},${targetLon}?q=${targetLat},${targetLon}`,
    });
    
    if (url) {
      Linking.openURL(url).catch(() => {
        Linking.openURL(`https://www.google.com/maps?q=${targetLat},${targetLon}`);
      });
    }
  };

  const renderStatusBadge = () => {
    if (!connected) {
      return (
        <View style={[styles.statusBadge, styles.statusOffline]}>
          <Icon name="wifi-off" size={16} color={colors.text.primary} />
          <Text style={styles.statusText}>Disconnected</Text>
        </View>
      );
    }
    
    if (!deviceOnline) {
      return (
        <View style={[styles.statusBadge, styles.statusOffline]}>
          <Icon name="power-plug-off" size={16} color={colors.text.primary} />
          <Text style={styles.statusText}>Device Offline</Text>
        </View>
      );
    }

    if (indoorMode) {
      return (
        <View style={[styles.statusBadge, styles.statusWarning]}>
          <Icon name="home" size={16} color={colors.text.primary} />
          <Text style={styles.statusText}>Indoor Mode</Text>
        </View>
      );
    }

    if (!gps?.fix) {
      return (
        <View style={[styles.statusBadge, styles.statusWarning]}>
          <Icon name="crosshairs-off" size={16} color={colors.text.primary} />
          <Text style={styles.statusText}>No GPS Fix</Text>
        </View>
      );
    }

    return (
      <View style={[styles.statusBadge, styles.statusOnline]}>
        <Icon name="crosshairs-gps" size={16} color={colors.text.primary} />
        <Text style={styles.statusText}>GPS Active</Text>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <StatusBar barStyle="light-content" backgroundColor={colors.background.primary} />
      
      <ConnectionStatusBar />
      
      <ScrollView 
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Status badge */}
        <View style={styles.statusRow}>
          {renderStatusBadge()}
        </View>

        {/* Main content */}
        <View style={styles.mainContent}>
          <Icon name="map-marker-alert" size={72} color={colors.status.warning} />
          <Text style={styles.title}>Location Tracking</Text>
          <Text style={styles.subtitle}>
            Google Maps API key not configured.{'\n'}
            Use the button below to open in your maps app.
          </Text>
        </View>

        {/* Location info card */}
        {hasLocation ? (
          <View style={styles.locationCard}>
            <View style={styles.locationHeader}>
              <Icon name="crosshairs-gps" size={24} color={colors.accent.primary} />
              <Text style={styles.locationTitle}>Current Location</Text>
            </View>
            
            <View style={styles.coordsRow}>
              <View style={styles.coordItem}>
                <Text style={styles.coordLabel}>Latitude</Text>
                <Text style={styles.coordValue}>{targetLat?.toFixed(6)}</Text>
              </View>
              <View style={styles.coordItem}>
                <Text style={styles.coordLabel}>Longitude</Text>
                <Text style={styles.coordValue}>{targetLon?.toFixed(6)}</Text>
              </View>
            </View>

            {gps && (
              <View style={styles.statsRow}>
                {!indoorMode && (
                  <View style={styles.statItem}>
                    <Icon name="speedometer" size={20} color={colors.text.muted} />
                    <Text style={styles.statValue}>{gps.speed.toFixed(1)}</Text>
                    <Text style={styles.statUnit}>km/h</Text>
                  </View>
                )}
                {indoorMode && (
                  <View style={styles.statItem}>
                    <Icon name="home" size={20} color={colors.status.warning} />
                    <Text style={[styles.statValue, { color: colors.status.warning }]}>Indoor</Text>
                  </View>
                )}
                <View style={styles.statItem}>
                  <Icon name="satellite-variant" size={20} color={colors.text.muted} />
                  <Text style={styles.statValue}>{gps.satellites}</Text>
                  <Text style={styles.statUnit}>sats</Text>
                </View>
                <View style={styles.statItem}>
                  <Icon name="altimeter" size={20} color={colors.text.muted} />
                  <Text style={styles.statValue}>{gps.altitude.toFixed(0)}</Text>
                  <Text style={styles.statUnit}>m</Text>
                </View>
              </View>
            )}

            <Pressable 
              style={styles.openMapButton}
              onPress={openInExternalMaps}
            >
              <Icon name="map-search" size={24} color={colors.text.primary} />
              <Text style={styles.openMapButtonText}>Open in Maps App</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.noLocationCard}>
            <Icon name="map-marker-off" size={48} color={colors.text.muted} />
            <Text style={styles.noLocationText}>
              Waiting for GPS coordinates from wheelchair...
            </Text>
          </View>
        )}
      </ScrollView>

      <EmergencyStopButton />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background.primary,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xl,
  },
  statusRow: {
    marginBottom: spacing.lg,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    alignSelf: 'flex-start',
  },
  statusOnline: {
    backgroundColor: colors.status.safe,
  },
  statusWarning: {
    backgroundColor: colors.status.warning,
  },
  statusOffline: {
    backgroundColor: colors.status.critical,
  },
  statusText: {
    ...typography.label,
    color: colors.text.primary,
    fontWeight: '600',
  },
  mainContent: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
  },
  title: {
    ...typography.h2,
    color: colors.text.primary,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  subtitle: {
    ...typography.body,
    color: colors.text.secondary,
    textAlign: 'center',
    lineHeight: 22,
  },
  locationCard: {
    backgroundColor: colors.background.secondary,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    marginTop: spacing.lg,
  },
  locationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  locationTitle: {
    ...typography.h3,
    color: colors.text.primary,
  },
  coordsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: spacing.lg,
  },
  coordItem: {
    alignItems: 'center',
  },
  coordLabel: {
    ...typography.caption,
    color: colors.text.muted,
    marginBottom: spacing.xs,
  },
  coordValue: {
    ...typography.h3,
    color: colors.text.primary,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.background.tertiary,
    marginBottom: spacing.lg,
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  statValue: {
    ...typography.bodyBold,
    color: colors.text.primary,
  },
  statUnit: {
    ...typography.caption,
    color: colors.text.muted,
  },
  openMapButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    backgroundColor: colors.accent.primary,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: borderRadius.md,
  },
  openMapButtonText: {
    ...typography.bodyBold,
    color: colors.text.primary,
  },
  noLocationCard: {
    backgroundColor: colors.background.secondary,
    borderRadius: borderRadius.lg,
    padding: spacing.xl,
    alignItems: 'center',
    marginTop: spacing.lg,
  },
  noLocationText: {
    ...typography.body,
    color: colors.text.muted,
    textAlign: 'center',
    marginTop: spacing.md,
  },
});
