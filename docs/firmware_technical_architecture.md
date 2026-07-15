# Smart Wheelchair Firmware: Technical Architecture

This document provides a highly technical, component-by-component breakdown of the ESP32 firmware running the smart wheelchair. It assumes familiarity with C++, Arduino/ESP-IDF concepts, and bare-metal embedded design.

## Core Design Philosophy

The firmware is built around a **single-threaded, non-blocking polling loop** (target < 50ms). This ensures deterministic execution order, eliminates race conditions, and guarantees that safety logic (E-Stops, Watchdogs) always preempts lower-priority tasks (MQTT, Joystick).

## 1. System Core & Control Loop (`main.cpp`)

- **`loop()` Gating:** Sensor reads are strictly gated using `millis()` to enforce sampling frequencies defined in `config.h` (e.g., IMU at 4Hz, Joystick at 10Hz). No `delay()` calls exist in the active loop.
- **Hardware Interrupt:** The emergency stop physical button is bound to an ISR (`estopISR`) using `attachInterrupt(..., FALLING)`. It flags a volatile boolean `g_hwEstop`. The main loop checks this flag first, ensuring instantaneous safety response.
- **Watchdog Timer (WDT):** Uses ESP-IDF's `esp_task_wdt`. It is fed every loop. If the loop hangs for 10 seconds (e.g., stuck I2C transaction), the WDT panics and hard-resets the ESP32.
- **Command Arbitration (`processMotorControl`):** Implements a strict hierarchy before writing to the motors:
  `HW E-Stop > MQTT E-Stop > Fall Alert > Joystick > MQTT Remote Control`.
- **Fail-Safe Timeout:** If driving via MQTT, the loop measures `millis() - g_lastMqttMotorCmdMs`. If > 500ms, the motors are zeroed.

## 2. Actuators: Motor Controller (`MotorController.cpp`)

Interfaces with an L298N dual H-bridge driving two 150 RPM BO motors.

- **PWM Engine:** Uses ESP32's `ledc` peripheral (Hardware PWM) at 1kHz / 8-bit resolution.
- **Ramping Logic (`update()`):** To prevent current spikes and mechanical jerking, `setSpeed()` does not write to pins. It sets a target. The `update()` method steps the current speed toward the target by `MOTOR_RAMP_STEP` every `MOTOR_RAMP_MS` (20ms).
- **Slope Speed Limiting:** Applies a real-time kinematic envelope. It takes the pitch from the IMU, applies `cosf(pitch * DEG_TO_RAD)`, and scales the `max_speed` down dynamically as the incline increases.
- **Obstacle Gating:** If `obstacleDistance < OBSTACLE_STOP_CM` (50cm) and the `(left > 0 && right > 0)` (forward command), the target speeds are forced to 0. It explicitly allows reverse or pivot maneuvers to escape.

## 3. Sensors

### A. IMU (`MPU6050Handler.cpp`)

- **Hardware:** I2C at 400kHz (Fast Mode). Uses `Adafruit_MPU6050`. Configured for ±8g, ±500°/s, with a 21Hz internal low-pass filter to reject motor vibration.
- **Sensor Fusion:** Uses a **Complementary Filter** (`alpha = 0.96`) to calculate Pitch and Roll. It relies heavily on the Gyro for fast transitions (96%) and slowly pulls toward the Accelerometer's gravity vector (4%) to correct gyro drift.

### B. Fall Detection (`FallDetector.cpp`)

- **State Machine:** To prevent false positives from curbs or bumps, fall detection requires a specific physical sequence.
  1. `NORMAL`
  2. `SUSPECTED`: Accel drops below 0.3g (Free-fall phase).
  3. `CONFIRMED`: Must see an impact > 2.4g _and_ Gyro > 240°/s within 1000ms of free-fall.
  4. `RECOVERY`: A 10-second cooldown post-alert to ignore residual bouncing.

### C. Ultrasonic (`UltrasonicHandler.cpp`)

- **Hardware:** HC-SR04 on GPIOs using standard Trigger/Echo polling.
- **Timeouts:** Bounded by `USS_TIMEOUT_US` (6ms ≈ 1 meter). If `pulseIn` hits this timeout, it assumes "clear path". This is a critical design choice to prevent the 1000ms timeout of standard `pulseIn` from stalling the main loop.
- **Filtering:** Uses a fast, branch-optimized median-of-3 filter to discard spurious sonar echoes.

### D. GPS (`GPSHandler.cpp`)

- **Hardware:** Neo-6M module over hardware UART2 (9600 baud).
- **Parsing:** Uses `TinyGPSPlus`. The main loop feeds bytes into the parser incrementally. It does not block waiting for complete NMEA sentences.

### E. Battery & Joystick (ADC)

- **Battery (`BatteryMonitor.cpp`):** Reads the ESP32's single 18650 cell via a 10k/33k voltage divider. Applies a low-pass filter to the ADC reading. It enforces a strict motor-cutoff if the cell drops below 15% (3.3V) to prevent brownouts. Note: The Motor battery is intentionally unmonitored to isolate logic circuits from high-current noise.
- **Joystick (`JoystickHandler.cpp`):** Maps X/Y to differential drive. Includes a dynamic calibration on boot (taking 32 samples to find true center) and applies a deadzone (`±200`) to prevent drift.

## 4. Communication (`MQTTClient.cpp` & `WiFiManager.cpp`)

- **Library:** Uses `PubSubClient`.
- **Buffer:** The standard `MQTT_MAX_PACKET_SIZE` is overridden to 1024 bytes to handle larger JSON payloads.
- **Resilience:** Implements exponential backoff for WiFi and MQTT reconnections, capping at 30 seconds to prevent starving the loop.
- **LWT (Last Will & Testament):** Registers `{"status":"offline"}` on the broker upon connecting. If the ESP32 loses power or crashes, the broker automatically publishes this payload to alert the mobile app.
- **Heartbeat:** Publishes a small JSON uptime payload every 10 seconds. If the app misses this, it knows the firmware is unresponsive.

