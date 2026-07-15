/**
 * MQTT Configuration Constants
 * 
 * Extracted from firmware/src/config.h
 * DO NOT hardcode topic strings - derive from these constants
 */

// From firmware/src/config.h lines 219-222
export const MQTT_BROKER = '10.255.110.167';
export const MQTT_PORT = 1883;
export const DEVICE_ID = '001';

// No auth required (nullptr in firmware)
export const MQTT_USER: string | undefined = undefined;
export const MQTT_PASS: string | undefined = undefined;

// Reconnection settings (from config.h lines 224-225)
export const MQTT_RECONNECT_MIN_MS = 1000;
export const MQTT_RECONNECT_MAX_MS = 30000;
export const MQTT_HEARTBEAT_TIMEOUT_MS = 10000;

// Topic base (from config.h line 232)
export const MQTT_BASE = `wheelchair/${DEVICE_ID}`;

// Subscription topics (ESP32 publishes, app receives)
export const TOPICS = {
  // Sensors
  IMU: `${MQTT_BASE}/sensors/imu`,
  GPS: `${MQTT_BASE}/sensors/gps`,
  ULTRASONIC: `${MQTT_BASE}/sensors/ultrasonic`,
  BATTERY: `${MQTT_BASE}/sensors/battery`,
  JOYSTICK: `${MQTT_BASE}/sensors/joystick`,
  
  // Alerts
  FALL: `${MQTT_BASE}/alerts/fall`,
  EMERGENCY: `${MQTT_BASE}/alerts/emergency`,
  OBSTACLE: `${MQTT_BASE}/alerts/obstacle`,
  SOS: `${MQTT_BASE}/alerts/sos`,
  
  // Status
  STATUS: `${MQTT_BASE}/status`,
  HEARTBEAT: `${MQTT_BASE}/heartbeat`,
  
  // Control (app publishes, ESP32 receives) - Caregiver only
  CONTROL_MOTOR: `${MQTT_BASE}/control/motor`,
  CONTROL_ESTOP: `${MQTT_BASE}/control/estop`,
  CONTROL_CONFIG: `${MQTT_BASE}/control/config`,
} as const;

// All topics to subscribe to on connect
export const SUBSCRIPTION_TOPICS = [
  TOPICS.IMU,
  TOPICS.GPS,
  TOPICS.ULTRASONIC,
  TOPICS.BATTERY,
  TOPICS.JOYSTICK,
  TOPICS.FALL,
  TOPICS.EMERGENCY,
  TOPICS.OBSTACLE,
  TOPICS.SOS,
  TOPICS.STATUS,
  TOPICS.HEARTBEAT,
];

// Battery thresholds for UI (single 18650 cell: 3.0-4.2V)
export const BATTERY = {
  VOLTAGE_FULL: 4.20,
  VOLTAGE_WARNING: 3.50,    // ~40% - yellow warning
  VOLTAGE_CRITICAL: 3.30,   // ~15% - red critical
  VOLTAGE_EMPTY: 3.00,
  PERCENT_WARNING: 40,
  PERCENT_CRITICAL: 15,
} as const;

// Obstacle thresholds
export const OBSTACLE = {
  STOP_CM: 50,              // Auto-stop distance (red)
  WARNING_CM: 100,          // Warning distance (yellow)
} as const;

// Slope thresholds
export const SLOPE = {
  WARNING_DEG: 10,          // Yellow warning
  CRITICAL_DEG: 20,         // Red critical
} as const;
