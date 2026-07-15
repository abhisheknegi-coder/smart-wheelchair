/**
 * Sensor Data Store - OPTIMIZED
 * 
 * Holds latest sensor readings from the wheelchair.
 * 
 * PERFORMANCE OPTIMIZATIONS:
 * 1. Removed lastUpdated from every update (caused cascading re-renders)
 * 2. Timestamps stored as primitives, not spread objects
 * 3. GPS data compared before updating to prevent unnecessary re-renders
 * 4. Shallow equality for unchanged values
 */

import { create } from 'zustand';
import type { FallState, GPSData, EStopSourceState } from '../types';

interface SensorState {
  // Speed from GPS (km/h)
  speed: number | null;
  
  // Slope from IMU pitch (degrees)
  slope: number | null;
  slopeLimited: boolean;
  effectiveMaxSpeed: number | null;
  slopeMultiplier: number | null;
  accelX: number | null;
  accelY: number | null;
  accelZ: number | null;
  accelMagnitude: number | null;
  
  // Battery (ESP32 cell: 3.0-4.2V range)
  batteryPercent: number | null;
  batteryVoltage: number | null;
  
  // Obstacle distance (cm)
  obstacleDistance: number | null;
  
  // GPS position
  gps: GPSData | null;
  
  // Fall detection state
  fallState: FallState;
  
  // Emergency stop active
  estopActive: boolean;
  estopSource: EStopSourceState;
  
  // Per-sensor timestamps (as individual primitives for granular subscriptions)
  timestampImu: number | null;
  timestampGps: number | null;
  timestampBattery: number | null;
  timestampUltrasonic: number | null;
  
  // Connection state (updated less frequently)
  isStale: boolean;
}

interface SensorActions {
  // Update methods for each sensor type
  updateIMU: (
    pitch: number,
    timestamp: number,
    slopeLimited: boolean,
    effectiveMaxSpeed: number | null,
    slopeMultiplier: number | null,
    accelX: number | null,
    accelY: number | null,
    accelZ: number | null,
    accelMagnitude: number | null
  ) => void;
  updateGPS: (gps: GPSData, timestamp: number) => void;
  updateBattery: (voltage: number, percent: number, timestamp: number) => void;
  updateUltrasonic: (distance: number, timestamp: number) => void;
  
  // State changes
  setFallState: (state: FallState) => void;
  setEstopActive: (active: boolean, source?: EStopSourceState) => void;
  setEstopSource: (source: EStopSourceState) => void;
  setStale: (stale: boolean) => void;
  
  // Reset on disconnect
  reset: () => void;
}

export type SensorStore = SensorState & SensorActions;

const initialState: SensorState = {
  speed: null,
  slope: null,
  slopeLimited: false,
  effectiveMaxSpeed: null,
  slopeMultiplier: null,
  accelX: null,
  accelY: null,
  accelZ: null,
  accelMagnitude: null,
  batteryPercent: null,
  batteryVoltage: null,
  obstacleDistance: null,
  gps: null,
  fallState: 'NORMAL',
  estopActive: false,
  estopSource: 'none',
  timestampImu: null,
  timestampGps: null,
  timestampBattery: null,
  timestampUltrasonic: null,
  isStale: true,
};

// Threshold for considering values "changed" (prevents micro-updates)
const SLOPE_THRESHOLD = 0.5;      // degrees
const DISTANCE_THRESHOLD = 2;     // cm
const SPEED_THRESHOLD = 0.2;      // km/h
const BATTERY_THRESHOLD = 1;      // percent
const ACCEL_THRESHOLD = 0.05;     // m/s²

const hasSignificantDelta = (
  previous: number | null,
  next: number | null,
  threshold: number
) => {
  if (previous === null || next === null) {
    return previous !== next;
  }
  return Math.abs(previous - next) >= threshold;
};

export const useSensorStore = create<SensorStore>((set, get) => ({
  ...initialState,

  updateIMU: (
    pitch,
    timestamp,
    slopeLimited,
    effectiveMaxSpeed,
    slopeMultiplier,
    accelX,
    accelY,
    accelZ,
    accelMagnitude
  ) => {
    const state = get();
    const slopeChanged =
      state.slope === null || Math.abs(pitch - state.slope) >= SLOPE_THRESHOLD;
    const slopeLimitChanged =
      state.slopeLimited !== slopeLimited ||
      state.effectiveMaxSpeed !== effectiveMaxSpeed ||
      state.slopeMultiplier !== slopeMultiplier;
    const accelChanged =
      hasSignificantDelta(state.accelX, accelX, ACCEL_THRESHOLD) ||
      hasSignificantDelta(state.accelY, accelY, ACCEL_THRESHOLD) ||
      hasSignificantDelta(state.accelZ, accelZ, ACCEL_THRESHOLD) ||
      hasSignificantDelta(state.accelMagnitude, accelMagnitude, ACCEL_THRESHOLD);

    if (slopeChanged || slopeLimitChanged || accelChanged) {
      set({
        slope: pitch,
        slopeLimited,
        effectiveMaxSpeed,
        slopeMultiplier,
        accelX,
        accelY,
        accelZ,
        accelMagnitude,
        timestampImu: timestamp,
        isStale: false,
      });
    } else if (state.isStale) {
      // Still mark as not stale even if value didn't change much
      set({ isStale: false });
    }
  },

  updateGPS: (gps, timestamp) => {
    const state = get();
    // Only update if position or speed changed significantly
    const posChanged = !state.gps || 
      Math.abs(gps.lat - state.gps.lat) > 0.00001 || 
      Math.abs(gps.lon - state.gps.lon) > 0.00001;
    const speedChanged = state.speed === null || 
      Math.abs(gps.speed - state.speed) >= SPEED_THRESHOLD;
    
    if (posChanged || speedChanged) {
      set({
        gps,
        speed: gps.speed,
        timestampGps: timestamp,
        isStale: false,
      });
    } else if (state.isStale) {
      set({ isStale: false });
    }
  },

  updateBattery: (voltage, percent, timestamp) => {
    const state = get();
    // Only update if battery changed significantly
    if (state.batteryPercent === null || 
        Math.abs(percent - state.batteryPercent) >= BATTERY_THRESHOLD) {
      set({
        batteryVoltage: voltage,
        batteryPercent: percent,
        timestampBattery: timestamp,
        isStale: false,
      });
    } else if (state.isStale) {
      set({ isStale: false });
    }
  },

  updateUltrasonic: (distance, timestamp) => {
    const state = get();
    // Only update if distance changed significantly
    if (state.obstacleDistance === null || 
        Math.abs(distance - state.obstacleDistance) >= DISTANCE_THRESHOLD) {
      set({
        obstacleDistance: distance,
        timestampUltrasonic: timestamp,
        isStale: false,
      });
    } else if (state.isStale) {
      set({ isStale: false });
    }
  },

  setFallState: (fallState) => set({ fallState }),

  setEstopActive: (estopActive, source = 'none') =>
    set({
      estopActive,
      estopSource: estopActive ? source : 'none',
    }),

  setEstopSource: (estopSource) => set({ estopSource }),
  
  setStale: (isStale) => set({ isStale }),

  reset: () => set(initialState),
}));

// Legacy compatibility - timestamps object getter
// Components should migrate to using individual timestamp selectors
export const getTimestamps = () => {
  const state = useSensorStore.getState();
  return {
    imu: state.timestampImu,
    gps: state.timestampGps,
    battery: state.timestampBattery,
    ultrasonic: state.timestampUltrasonic,
  };
};
