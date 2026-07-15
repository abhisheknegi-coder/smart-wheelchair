#ifndef CONFIG_H
#define CONFIG_H

#include <Arduino.h>

// ============================================================================
//  SYSTEM
// ============================================================================

#define FW_VERSION "1.0.0"
#define DEVICE_ID "001"
#define DEBUG_ENABLED 1  // Serial debug output (0 = disabled)
#define WDT_TIMEOUT_S 10 // Hardware watchdog timeout
#define SERIAL_BAUD 115200
#define SERIAL_CMD_BUF 64

// ============================================================================
//  PIN ASSIGNMENTS
// ============================================================================

// I2C — MPU6050
#define PIN_I2C_SDA 21
#define PIN_I2C_SCL 22
#define I2C_CLOCK_HZ 400000 // Fast-mode 400 kHz

// UART2 — GPS (Neo-6M)
#define PIN_GPS_RX 16 // ESP32 RX2 ← GPS TX
#define PIN_GPS_TX 17 // ESP32 TX2 → GPS RX
#define GPS_BAUD 9600

// Ultrasonic HC-SR04 (single forward-facing sensor)
#define PIN_USS_TRIG 4 // Moved from GPIO5 (conflict with joystick button)
#define PIN_USS_ECHO 18

// Joystick (ADC1 channels — safe while WiFi active)
#define PIN_JOY_X 34 // ADC1_CH6
#define PIN_JOY_Y 35 // ADC1_CH7
#define PIN_JOY_SW                                                             \
    5 // Button, internal pullup (GPIO5 - matches working test code)

// Motor driver L298N (single dual H-bridge for 2 × 150 RPM BO motors)
// Left motor (Channel A on L298N)
#define PIN_MOTOR_L_EN 25  // PWM (ENA on L298N)
#define PIN_MOTOR_L_IN1 27 // IN1 on L298N (swapped: GPIO26 forward didn't work)
#define PIN_MOTOR_L_IN2 26 // IN2 on L298N (swapped)
// Right motor (Channel B on L298N)
#define PIN_MOTOR_R_EN 14  // PWM (ENB on L298N)
#define PIN_MOTOR_R_IN1 12 // IN3 on L298N
#define PIN_MOTOR_R_IN2 13 // IN4 on L298N

// Battery voltage divider → ADC
#define PIN_BATTERY_ADC 36 // VP, input-only

// Hardware emergency stop (active LOW, internal pullup)
#define PIN_ESTOP 33

// ============================================================================
//  SENSOR TIMING  (milliseconds)
// ============================================================================
// Note: These are MQTT publish intervals, not sensor sampling rates.
// Internal safety checks may sample faster than these intervals.

#define IMU_INTERVAL_MS 250   // 4 Hz (was 10 Hz - UI doesn't need 10Hz)
#define GPS_INTERVAL_MS 1000  // 1 Hz (unchanged)
#define USS_INTERVAL_MS 250   // 4 Hz (was 5 Hz - slightly reduced)
#define BATT_INTERVAL_MS 5000 // 0.2 Hz (unchanged)
#define JOY_INTERVAL_MS 100   // 10 Hz (faster for responsive control)

// ============================================================================
//  MPU6050 IMU
// ============================================================================

#define IMU_ACCEL_RANGE 8  // ±8 g
#define IMU_GYRO_RANGE 500 // ±500 °/s
#define IMU_CALIBRATION_SAMPLES 500
#define IMU_COMPLEMENTARY_ALPHA 0.96f

// ============================================================================
//  GPS
// ============================================================================

#define GPS_FIX_TIMEOUT_MS 120000 // 2 min to acquire fix

// ============================================================================
//  ULTRASONIC
// ============================================================================

#define USS_TIMEOUT_US 6000 // 6 ms ≈ 1 m round-trip (prevents network blocking)
#define USS_MIN_CM 2.0f
#define USS_MAX_CM 100.0f
#define USS_MEDIAN_SAMPLES 3

// ============================================================================
//  BATTERY
// ============================================================================
//
//  POWER CONFIGURATION:
//  - Motor power:  2× 5000mAh 18650 Li-Ion (3.7V) in SERIES → 7.4V nominal
//                  Connected to L298N motor driver only (separate circuit)
//  - ESP32 power:  1× 18650 Li-Ion (3.7V) cell → monitored via ADC
//
//  The battery monitor tracks only the ESP32's single-cell power supply.
//  Motor battery is unmonitored (no feedback line to ESP32).
//
// ============================================================================

// Voltage divider for single 18650 cell:
// Since max voltage is 4.2V and ESP32 ADC max is ~3.3V, we need a small
// divider. Using R1 = 10kΩ (top), R2 = 33kΩ (bottom): ratio = (10+33)/33
// = 1.303 At 4.2V input: ADC sees 4.2 / 1.303 ≈ 3.22V (safe for ADC) At 3.0V
// input: ADC sees 3.0 / 1.303 ≈ 2.30V
//
// Alternative: Direct connection with internal attenuation (ADC_11db mode can
// handle ~3.6V) If using direct connection without divider, set
// BATT_DIVIDER_RATIO to 1.0
#define BATT_DIVIDER_RATIO (43.0f / 33.0f) // R1=10k, R2=33k → 1.303 ratio
#define BATT_ADC_VREF 3.3f
#define BATT_ADC_MAX 4095

// Battery profile selector:
// 0 = Single 18650 Li-Ion (ESP32 power) — DEFAULT for current hardware
// 1 = 2S Li-Ion pack (legacy/bench testing)
// 2 = 24V wheelchair pack (future production)
#define BATT_PROFILE 0

#if BATT_PROFILE == 0
// Single 18650 Li-Ion cell: 3.7V nominal, 4.2V full, 3.0V cutoff
#define BATT_VOLTAGE_FULL 4.20f
#define BATT_VOLTAGE_WARNING 3.50f  // ~20-30% remaining
#define BATT_VOLTAGE_CRITICAL 3.30f // ~10% remaining, start warning user
#define BATT_VOLTAGE_CUTOFF 3.20f   // Motors disabled below this
#define BATT_VOLTAGE_EMPTY 3.00f    // Maps to 0%, cell damage below this
#elif BATT_PROFILE == 1
// 2S Li-Ion pack: 7.4V nominal (legacy bench pack)
#define BATT_VOLTAGE_FULL 8.40f
#define BATT_VOLTAGE_WARNING 7.20f
#define BATT_VOLTAGE_CRITICAL 6.80f
#define BATT_VOLTAGE_CUTOFF 6.60f
#define BATT_VOLTAGE_EMPTY 6.40f
#else
// 24V wheelchair pack (production)
#define BATT_VOLTAGE_FULL 24.0f
#define BATT_VOLTAGE_WARNING 21.0f
#define BATT_VOLTAGE_CRITICAL 20.0f
#define BATT_VOLTAGE_CUTOFF 19.0f
#define BATT_VOLTAGE_EMPTY 20.0f
#endif

// Reject obviously invalid ADC-derived voltages (disconnected divider, bad
// wiring)
#define BATT_MIN_VALID_VOLTAGE                                                 \
    2.5f // Below 2.5V = definitely disconnected/broken
#define BATT_MAX_VALID_VOLTAGE 5.0f // Above 5V = impossible for single cell

// ============================================================================
//  JOYSTICK
// ============================================================================

#define JOY_CENTER 2048
#define JOY_DEADZONE 200 // ± units around centre to ignore drift
#define JOY_ADC_MIN 0
#define JOY_ADC_MAX 4095
#define JOY_CALIB_SAMPLES 32 // Startup centre calibration samples
#define JOY_FLOATING_SPAN_MAX                                                  \
    600 // Larger span at boot implies floating/unwired ADC
#define JOY_ACTIVE_STABLE_SAMPLES 2 // Debounce active state against ADC spikes

// SOS panic button: hold joystick button for 3 seconds to trigger alert
#define JOY_SOS_HOLD_MS 3000      // Hold duration to trigger SOS (3 seconds)
#define JOY_BUTTON_DEBOUNCE_MS 50 // Button debounce time

// ============================================================================
//  MOTOR CONTROL
// ============================================================================

// L298N + 150 RPM BO motors
#define MOTOR_PWM_FREQ 1000  // 1 kHz PWM
#define MOTOR_PWM_RES 8      // 8-bit (0–255)
#define MOTOR_PWM_CH_LEFT 2  // LEDC channel for left motor (0-1 may conflict)
#define MOTOR_PWM_CH_RIGHT 3 // LEDC channel for right motor
#define MOTOR_DEFAULT_MAX                                                      \
    255 // Full duty for 150 RPM BO motors (adjust if too fast)
#define MOTOR_RAMP_STEP 5          // PWM ticks per cycle
#define MOTOR_RAMP_MS 20           // Ramp update period
#define MOTOR_JOY_OVERRIDE_MS 2000 // Joystick priority window
#define SLOPE_LIMIT_DEGREES 5.0f   // Angle above which speed limiting activates
#define SLOPE_MIN_SPEED 40 // Floor so chair does not crawl uncontrollably

// ============================================================================
//  SAFETY — FALL DETECTION
// ============================================================================

// Set to 1 to enable sensitive thresholds for testing on a small desktop
// prototype. Set to 0 for real-world wheelchair thresholds.
#define FALL_DETECTION_DEMO_MODE 1

#if FALL_DETECTION_DEMO_MODE == 1
#define FALL_FREEFALL_G 0.7f       // Quick tilt drops below this easily
#define FALL_FREEFALL_MS 50        // 50ms is achievable with a fast flick
#define FALL_IMPACT_G 1.3f         // Light tap on desk hits this
#define FALL_IMPACT_WINDOW_MS 2000 // More time to deliver the "tap" after tilt
#define FALL_GYRO_DPS 50.0f        // Slow hand rotation qualifies
#define FALL_CONFIRM_MS 500
#define FALL_RECOVERY_MS 2000 // Re-arms in 2 s for repeated demos
#else
#define FALL_FREEFALL_G 0.3f       // Below = free-fall
#define FALL_FREEFALL_MS 200       // Min free-fall duration
#define FALL_IMPACT_G 2.4f         // Above = impact
#define FALL_IMPACT_WINDOW_MS 1000 // Must follow free-fall within this
#define FALL_GYRO_DPS 240.0f       // Angular velocity at impact
#define FALL_CONFIRM_MS 500
#define FALL_RECOVERY_MS 10000 // Cooldown after detection
#endif

// ============================================================================
//  SAFETY — OBSTACLE / BATTERY
// ============================================================================

#define OBSTACLE_STOP_CM 50 // Auto-stop distance
#define OBSTACLE_CRITICAL_CM                                                   \
    20 // Close-range UI threshold (forward still only action blocked)
#define BATT_MOTOR_CUTOFF_PCT 15 // Disable motors below this %

// ============================================================================
//  NETWORK — WiFi
// ============================================================================

#define WIFI_SSID "idk"
#define WIFI_PASSWORD "2411981022"
#define WIFI_TIMEOUT_MS 15000
#define WIFI_RECONNECT_MS 5000

// ============================================================================
//  NETWORK — MQTT
// ============================================================================

#define MQTT_BROKER                                                            \
    "10.255.110.167" // Host LAN IP reachable from ESP32 STA network
#define MQTT_PORT 1883
#define MQTT_CLIENT_ID "esp32_wheelchair_" DEVICE_ID
#define MQTT_USER nullptr
#define MQTT_PASS nullptr
#define MQTT_RECONNECT_MIN 1000
#define MQTT_RECONNECT_MAX 30000
#define MQTT_HEARTBEAT_MS 10000
#define MQTT_BUFFER_SIZE 1024 // PubSubClient TX/RX buffer
#define MQTT_WATCHDOG_MS 5000 // No heartbeat → joystick-only
#define MQTT_MOTOR_CMD_TIMEOUT_MS                                              \
    500 // 500ms timeout for safety (stop if command lost)

// Topic tree
#define MQTT_BASE "wheelchair/" DEVICE_ID

// Publish
#define TOPIC_IMU MQTT_BASE "/sensors/imu"
#define TOPIC_GPS MQTT_BASE "/sensors/gps"
#define TOPIC_USS MQTT_BASE "/sensors/ultrasonic"
#define TOPIC_BATT MQTT_BASE "/sensors/battery"
#define TOPIC_JOY MQTT_BASE "/sensors/joystick"
#define TOPIC_ALERT_FALL MQTT_BASE "/alerts/fall"
#define TOPIC_ALERT_EMERG MQTT_BASE "/alerts/emergency"
#define TOPIC_ALERT_OBST MQTT_BASE "/alerts/obstacle"
#define TOPIC_ALERT_SOS MQTT_BASE "/alerts/sos"
#define TOPIC_STATUS MQTT_BASE "/status"
#define TOPIC_HEARTBEAT MQTT_BASE "/heartbeat"

// Subscribe
#define TOPIC_CTL_MOTOR MQTT_BASE "/control/motor"
#define TOPIC_CTL_ESTOP MQTT_BASE "/control/estop"
#define TOPIC_CTL_CONFIG MQTT_BASE "/control/config"

#endif // CONFIG_H
