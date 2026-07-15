/**
 * MQTT Message Types
 * 
 * These interfaces match the JSON schemas from the ESP32 firmware
 * See README.md for full documentation
 */

// ============================================================================
// Incoming Sensor Data (ESP32 → App)
// ============================================================================

export interface IMUData {
  accel: { x: number; y: number; z: number };
  gyro: { x: number; y: number; z: number };
  pitch: number;
  roll: number;
}

export interface GPSData {
  lat: number;
  lon: number;
  speed: number;  // km/h
  altitude: number;
  satellites: number;
  fix: boolean;
}

export interface UltrasonicData {
  distance: number;  // cm
}

// Battery monitors ESP32 power only (single 18650 cell: 3.0-4.2V)
// Motor battery (2S 18650 pack: 7.4V) is separate and unmonitored
export interface BatteryData {
  voltage: number;  // 3.0-4.2V for single cell
  percent: number;  // 0-100
  warning: boolean;
  critical: boolean;
}

export interface JoystickData {
  x: number;
  y: number;
  button: boolean;
  active: boolean;
}

// Sensor payloads - FLAT structure (no nested wrappers)
// These match the ESP32 firmware JSON output exactly
export interface IMUPayload {
  timestamp: number;
  accel: { x: number; y: number; z: number };
  gyro: { x: number; y: number; z: number };
  pitch: number;
  roll: number;
  slope?: number;
  slope_limited: boolean;
  effective_max_speed: number;
  slope_multiplier: number;
}

export interface GPSPayload {
  timestamp: number;
  lat: number;
  lon: number;
  speed: number;
  altitude: number;
  satellites: number;
  fix: boolean;
}

export interface UltrasonicPayload {
  timestamp: number;
  distance: number;
}

export interface BatteryPayload {
  timestamp: number;
  voltage: number;
  percent: number;
  warning: boolean;
  critical: boolean;
}

export interface JoystickPayload {
  timestamp: number;
  x: number;
  y: number;
  button: boolean;
  active: boolean;
}

// ============================================================================
// Alert Payloads (ESP32 → App)
// ============================================================================

export interface FallAlertPayload {
  timestamp: number;
  event: 'fall_detected';
  severity: 'critical';
  location: { lat: number; lon: number };
  sensor_snapshot: {
    accel_magnitude: number;
    gyro_magnitude: number;
  };
}

export interface EmergencyAlertPayload {
  timestamp: number;
  event: 'emergency_stop';
  source: 'hardware' | 'hardware_button' | 'app_user' | 'app_caregiver' | 'mqtt' | 'fall_detection';
}

export interface SOSAlertPayload {
  timestamp: number;
  event: 'sos_triggered';
  severity: 'warning';
  source: 'joystick_button';
  location: { lat: number; lon: number };
}

export interface ObstacleAlertPayload {
  timestamp: number;
  event: 'obstacle_detected';
  distance: number;
}

// ============================================================================
// Status Payloads (ESP32 → App)
// ============================================================================

export interface StatusPayload {
  status: 'online' | 'offline';
  uptime?: number;
  wifi_rssi?: number;
  estop_active?: boolean;
  estop_source?: EStopSourceState;
}

export interface HeartbeatPayload {
  timestamp: number;
  uptime: number;
}

// ============================================================================
// Outgoing Commands (App → ESP32) - Caregiver Only
// ============================================================================

export interface MotorCommand {
  command: 'move';
  left_speed: number;   // -255 to 255
  right_speed: number;  // -255 to 255
}

export interface MotorStopCommand {
  command: 'stop';
}

export interface EStopCommand {
  command: 'estop' | 'clear';
  source: 'app_user' | 'app_caregiver';
}

export interface ConfigCommand {
  max_speed: number;  // 0-255
}

// ============================================================================
// App Internal Types
// ============================================================================

export type AlertType = 'fall' | 'battery' | 'obstacle' | 'emergency' | 'sos' | 'offline';

export interface Alert {
  id: string;
  type: AlertType;
  timestamp: number;
  data: Record<string, unknown>;
  acknowledged: boolean;
}

export type UserRole = 'user' | 'caregiver';

export type FallState = 'NORMAL' | 'ALERT_SENT';
export type EStopSourceState = 'none' | 'hardware' | 'mqtt' | 'fall';

export type ConnectionStatus = 'connected' | 'disconnected' | 'connecting';
