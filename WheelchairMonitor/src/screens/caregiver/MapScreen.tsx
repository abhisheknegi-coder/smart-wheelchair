/**
 * Map Screen
 * 
 * Shows GPS location of wheelchair on a map
 * - Live marker updates from GPS data
 * - Device offline indicator
 * - Graceful error handling if map fails to load or API key missing
 * - Indoor mode hides speed display (GPS unreliable indoors)
 */

import React, { useEffect, useRef, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  Platform,
  Pressable,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors, typography, spacing, borderRadius } from '../../theme';
import { useSensorStore, useMQTTStore, useSettingsStore } from '../../stores';
import { ConnectionStatusBar, EmergencyStopButton } from '../../components';
import type { RouteProp } from '@react-navigation/native';

// Check if react-native-maps is installed and can be loaded
let MapViewComponent: any = null;
let MarkerComponent: any = null;
let PROVIDER_GOOGLE_CONST: any = null;
let mapsLoadError: string | null = null;

try {
  // Attempt to require the maps module
  const maps = require('react-native-maps');
  MapViewComponent = maps.default;
  MarkerComponent = maps.Marker;
  PROVIDER_GOOGLE_CONST = maps.PROVIDER_GOOGLE;
} catch (e: any) {
  console.warn('[MapScreen] react-native-maps failed to load:', e?.message);
  mapsLoadError = e?.message || 'Maps module not available';
}

interface MapScreenProps {
  route?: RouteProp<{ Map: { lat?: number; lon?: number } }, 'Map'>;
}

export const MapScreen: React.FC<MapScreenProps> = ({ route }) => {
  const mapRef = useRef<any>(null);
  const gps = useSensorStore((s) => s.gps);
  const deviceOnline = useMQTTStore((s) => s.deviceOnline);
  const connected = useMQTTStore((s) => s.connectionStatus === 'connected');
  const indoorMode = useSettingsStore((s) => s.indoorMode);
  
  // Track if map has crashed at runtime
  const [mapCrashed, setMapCrashed] = useState(false);
  const [mapReady, setMapReady] = useState(false);

  // Use passed coordinates or current GPS
  const targetLat = route?.params?.lat ?? gps?.lat;
  const targetLon = route?.params?.lon ?? gps?.lon;

  const hasLocation = targetLat !== undefined && targetLon !== undefined;

  // Default region (centered on initial location or world)
  const initialRegion = useMemo(() => ({
    latitude: targetLat ?? 0,
    longitude: targetLon ?? 0,
    latitudeDelta: 0.005,
    longitudeDelta: 0.005,
  }), []);

  // Animate to new position when GPS updates
  useEffect(() => {
    if (gps && mapRef.current && mapReady && !mapCrashed) {
      try {
        mapRef.current.animateToRegion({
          latitude: gps.lat,
          longitude: gps.lon,
          latitudeDelta: 0.005,
          longitudeDelta: 0.005,
        }, 500);
      } catch (e) {
        console.warn('[MapScreen] Failed to animate map:', e);
      }
    }
  }, [gps?.lat, gps?.lon, mapReady, mapCrashed]);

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
        <Text style={styles.statusText}>Live Tracking</Text>
      </View>
    );
  };

  const openInExternalMaps = () => {
    if (!hasLocation) return;
    
    const url = Platform.select({
      ios: `maps:0,0?q=${targetLat},${targetLon}`,
      android: `geo:${targetLat},${targetLon}?q=${targetLat},${targetLon}`,
    });
    
    if (url) {
      Linking.openURL(url).catch(() => {
        // Fallback to Google Maps web
        Linking.openURL(`https://www.google.com/maps?q=${targetLat},${targetLon}`);
      });
    }
  };

  // Fallback view when maps not available or API key missing
  const renderMapFallback = (reason: string) => (
    <View style={styles.fallbackContainer}>
      <Icon name="map-marker-alert" size={64} color={colors.status.warning} />
      <Text style={styles.fallbackTitle}>Map Unavailable</Text>
      <Text style={styles.fallbackText}>{reason}</Text>
      
      {hasLocation && (
        <View style={styles.fallbackCoords}>
          <Text style={styles.fallbackCoordsLabel}>Current Location:</Text>
          <Text style={styles.fallbackCoordsValue}>
            {targetLat?.toFixed(6)}, {targetLon?.toFixed(6)}
          </Text>
          {gps && !indoorMode && (
            <Text style={styles.fallbackSpeed}>
              Speed: {gps.speed.toFixed(1)} km/h
            </Text>
          )}
          {gps?.satellites !== undefined && (
            <Text style={styles.fallbackSatellites}>
              Satellites: {gps.satellites}
            </Text>
          )}
          
          <Pressable 
            style={styles.externalMapButton}
            onPress={openInExternalMaps}
          >
            <Icon name="map-marker-radius" size={20} color={colors.text.primary} />
            <Text style={styles.externalMapButtonText}>Open in Maps App</Text>
          </Pressable>
        </View>
      )}
      
      {!hasLocation && (
        <View style={styles.noDataHint}>
          <Icon name="information-outline" size={20} color={colors.text.muted} />
          <Text style={styles.noDataHintText}>
            Waiting for GPS data from wheelchair...
          </Text>
        </View>
      )}
    </View>
  );

  // Determine if we should try to render the map
  const shouldRenderMap = MapViewComponent !== null && !mapCrashed && !mapsLoadError;

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <StatusBar barStyle="light-content" backgroundColor={colors.background.primary} />
      
      <ConnectionStatusBar />
      
      <View style={styles.mapContainer}>
        {shouldRenderMap && hasLocation ? (
          <>
            <MapViewComponent
              ref={mapRef}
              style={styles.map}
              provider={Platform.OS === 'android' ? PROVIDER_GOOGLE_CONST : undefined}
              initialRegion={initialRegion}
              showsUserLocation={false}
              showsCompass={true}
              showsScale={true}
              onMapReady={() => {
                console.log('[MapScreen] Map ready');
                setMapReady(true);
              }}
              onError={(e: any) => {
                console.error('[MapScreen] Map runtime error:', e?.nativeEvent?.error || e);
                setMapCrashed(true);
              }}
            >
              {targetLat && targetLon && MarkerComponent && (
                <MarkerComponent
                  coordinate={{
                    latitude: targetLat,
                    longitude: targetLon,
                  }}
                  title="Wheelchair"
                  description={deviceOnline ? 'Current location' : 'Last known location'}
                >
                  <View style={[
                    styles.markerContainer,
                    !deviceOnline && styles.markerOffline,
                  ]}>
                    <Icon
                      name="wheelchair-accessibility"
                      size={24}
                      color={colors.text.primary}
                    />
                  </View>
                </MarkerComponent>
              )}
            </MapViewComponent>
            
            {/* Status overlay */}
            <View style={styles.statusOverlay}>
              {renderStatusBadge()}
            </View>
            
            {/* Coordinates display - hide speed in indoor mode */}
            <View style={styles.coordsOverlay}>
              <Text style={styles.coordsText}>
                {targetLat?.toFixed(6)}, {targetLon?.toFixed(6)}
              </Text>
              {gps && !indoorMode && (
                <Text style={styles.speedText}>
                  {gps.speed.toFixed(1)} km/h
                </Text>
              )}
              {indoorMode && (
                <Text style={styles.indoorText}>Indoor</Text>
              )}
            </View>
          </>
        ) : !hasLocation ? (
          <View style={styles.noLocation}>
            <Icon name="map-marker-off" size={64} color={colors.text.muted} />
            <Text style={styles.noLocationTitle}>No Location Data</Text>
            <Text style={styles.noLocationText}>
              Waiting for GPS coordinates from wheelchair...
            </Text>
          </View>
        ) : mapCrashed ? (
          renderMapFallback('Map crashed. This usually means Google Maps API key is not configured.')
        ) : mapsLoadError ? (
          renderMapFallback(`Maps module error: ${mapsLoadError}`)
        ) : (
          renderMapFallback('Google Maps API key not configured. Add your API key to android/app/src/main/AndroidManifest.xml')
        )}
      </View>

      <EmergencyStopButton />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background.primary,
  },
  mapContainer: {
    flex: 1,
    position: 'relative',
  },
  map: {
    flex: 1,
  },
  statusOverlay: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.md,
    right: spacing.md,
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
  coordsOverlay: {
    position: 'absolute',
    bottom: spacing.md,
    left: spacing.md,
    right: spacing.md,
    backgroundColor: colors.background.overlay,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  coordsText: {
    ...typography.label,
    color: colors.text.primary,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  speedText: {
    ...typography.bodyBold,
    color: colors.status.safe,
  },
  indoorText: {
    ...typography.label,
    color: colors.status.warning,
    fontWeight: '600',
  },
  markerContainer: {
    backgroundColor: colors.status.safe,
    borderRadius: 20,
    padding: spacing.sm,
    borderWidth: 3,
    borderColor: colors.text.primary,
  },
  markerOffline: {
    backgroundColor: colors.status.offline,
  },
  noLocation: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  noLocationTitle: {
    ...typography.h2,
    color: colors.text.primary,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  noLocationText: {
    ...typography.body,
    color: colors.text.secondary,
    textAlign: 'center',
  },
  // Fallback styles
  fallbackContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
    backgroundColor: colors.background.secondary,
  },
  fallbackTitle: {
    ...typography.h2,
    color: colors.text.primary,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  fallbackText: {
    ...typography.body,
    color: colors.text.secondary,
    textAlign: 'center',
    marginBottom: spacing.lg,
    paddingHorizontal: spacing.md,
  },
  fallbackCoords: {
    backgroundColor: colors.background.tertiary,
    padding: spacing.lg,
    borderRadius: borderRadius.lg,
    alignItems: 'center',
    width: '100%',
  },
  fallbackCoordsLabel: {
    ...typography.caption,
    color: colors.text.muted,
    marginBottom: spacing.xs,
  },
  fallbackCoordsValue: {
    ...typography.h3,
    color: colors.text.primary,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  fallbackSpeed: {
    ...typography.body,
    color: colors.status.safe,
    marginTop: spacing.sm,
  },
  fallbackSatellites: {
    ...typography.caption,
    color: colors.text.muted,
    marginTop: spacing.xs,
  },
  externalMapButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.accent.primary,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: borderRadius.md,
    marginTop: spacing.lg,
  },
  externalMapButtonText: {
    ...typography.bodyBold,
    color: colors.text.primary,
  },
  noDataHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.lg,
    padding: spacing.md,
    backgroundColor: colors.background.tertiary,
    borderRadius: borderRadius.md,
  },
  noDataHintText: {
    ...typography.body,
    color: colors.text.muted,
    flex: 1,
  },
});
