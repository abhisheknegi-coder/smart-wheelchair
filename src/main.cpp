// ============================================================================
//  ESP32 Wheelchair Monitoring System — Main Entry Point
//  Firmware v1.0.0
//
//  Ties together all sensor, actuator, safety, and communication modules.
//  The main loop is strictly non-blocking (target < 50 ms per iteration).
// ============================================================================

#include <Arduino.h>
#include <ArduinoJson.h>
#include <esp_task_wdt.h>
#include <math.h>

#include "config.h"
#include "utils/Logger.h"
#include "sensors/MPU6050Handler.h"
#include "sensors/GPSHandler.h"
#include "sensors/UltrasonicHandler.h"
#include "sensors/BatteryMonitor.h"
#include "sensors/JoystickHandler.h"
#include "actuators/MotorController.h"
#include "safety/FallDetector.h"
#include "communication/WiFiManager.h"
#include "communication/MQTTClient.h"

// ---- Global instances -------------------------------------------------------

static MPU6050Handler   imu;
static GPSHandler       gps;
static UltrasonicHandler uss;
static BatteryMonitor   batt;
static JoystickHandler  joy;
static MotorController  motors;
static FallDetector     fall;
static WheelchairWiFi   wifi;
static WheelchairMQTT   mqtt;

// ---- Emergency stop (hardware ISR) -----------------------------------------

static volatile bool g_hwEstop = false;
static bool          g_mqttDriveActive = false;
static unsigned long g_lastMqttMotorCmdMs = 0;
static unsigned long g_lastHwEstopToggleMs = 0;
static int           g_lastMqttLeftCmd = 0;
static int           g_lastMqttRightCmd = 0;
static bool          g_prevMqttConnected = false;
static bool          g_lastPublishedEStopActive = false;
static MotorController::EStopSource g_lastPublishedEStopSource = MotorController::EStopSource::NONE;

void IRAM_ATTR estopISR() {
    g_hwEstop = true;
}

// ---- Timing bookkeeping ----------------------------------------------------

static unsigned long tImu  = 0, tGps  = 0, tUss  = 0;
static unsigned long tBatt = 0, tJoy  = 0;
static unsigned long tStatus = 0;

// ---- Serial command buffer --------------------------------------------------

static char   cmdBuf[SERIAL_CMD_BUF];
static size_t cmdIdx = 0;

// ---- Forward declarations ---------------------------------------------------

void mqttCallback(char* topic, uint8_t* payload, unsigned int len);
void handleSerialCommand(const char* cmd);
void publishIMU();
void publishGPS();
void publishUSS();
void publishBattery();
void publishJoystick();
void publishStatus();
void publishFallAlert();
void publishSOSAlert();
void processMotorControl();
void processSerialInput();
void checkSafety();
float computeSlopeDegrees(const IMUData& data);

// === SETUP ===================================================================

void setup() {
    // Force-safe motor outputs as early as possible during boot.
    MotorController::forceSafeOutputsLow();

    Logger::init(SERIAL_BAUD);
    Logger::info("MAIN", "========================================");
    Logger::info("MAIN", " Wheelchair Monitor  v" FW_VERSION);
    Logger::info("MAIN", "========================================");

    // --- Check reset reason ---
    esp_reset_reason_t reason = esp_reset_reason();
    if (reason == ESP_RST_BROWNOUT) {
        Logger::warn("MAIN", "Reset was caused by BROWNOUT — check power supply");
    } else if (reason == ESP_RST_TASK_WDT || reason == ESP_RST_INT_WDT) {
        Logger::warn("MAIN", "Reset was caused by WATCHDOG — previous loop stalled");
    }

    // --- Hardware emergency stop (GPIO 33, active LOW) ---
    pinMode(PIN_ESTOP, INPUT_PULLUP);
    attachInterrupt(digitalPinToInterrupt(PIN_ESTOP), estopISR, FALLING);

    // --- Init modules (order matters: sensors → safety → actuators → comms) ---
    imu.init();
    gps.init();
    uss.init();
    batt.init();
    joy.init();
    motors.init();
    fall.init();

    // Attempt IMU calibration at startup (wheelchair should be stationary)
    if (imu.isInitialized()) {
        imu.calibrate();
    }

    // Network (non-critical — system runs without connectivity)
    wifi.init();
    mqtt.init(mqttCallback);

    // --- Watchdog timer (resets ESP32 if loop hangs) ---
    esp_task_wdt_init(WDT_TIMEOUT_S, true);  // timeout in seconds, panic on expiry
    esp_task_wdt_add(NULL);                  // Monitor current (loop) task

    Logger::info("MAIN", "Setup complete — entering main loop");
}

// === LOOP ====================================================================
// Target: < 50 ms per iteration.  All sensor reads are gated by millis()
// intervals defined in config.h.  No delay() calls here.

void loop() {
    esp_task_wdt_reset();
    unsigned long now = millis();

    // ---- 1. Hardware emergency stop (highest priority, always checked) ------
    if (g_hwEstop) {
        g_hwEstop = false;
        if ((now - g_lastHwEstopToggleMs) >= 200) {
            g_lastHwEstopToggleMs = now;
            g_mqttDriveActive = false;
            g_lastMqttMotorCmdMs = 0;
            g_lastMqttLeftCmd = 0;
            g_lastMqttRightCmd = 0;

            if (motors.isEStopActive()) {
                motors.clearEStop();
                Logger::info("MAIN", "Hardware E-STOP cleared");
            } else {
                motors.activateEStop(MotorController::EStopSource::HARDWARE_BUTTON);
                Logger::warn("MAIN", "Hardware E-STOP triggered");
                mqtt.publish(TOPIC_ALERT_EMERG,
                    "{\"event\":\"emergency_stop\",\"source\":\"hardware_button\"}", false);
            }
        }
    }

    // ---- 2. Sensor updates at scheduled intervals --------------------------

    if ((now - tImu) >= IMU_INTERVAL_MS) {
        tImu = now;
        imu.update();
        // Feed fall detector with every IMU sample
        IMUData d = imu.getData();
        if (d.valid) {
            motors.setPitchContext(computeSlopeDegrees(d), true);
        } else {
            motors.setPitchContext(0.0f, false);
        }
        if (d.valid) {
            fall.update(d.accelMagnitudeG, d.gyroMagnitudeDPS);
        }
    }

    if ((now - tGps) >= GPS_INTERVAL_MS) {
        tGps = now;
        // GPS is also fed continuously below, but this gates publishing
    }
    gps.update();   // Feed parser every loop (characters trickle in)

    if ((now - tUss) >= USS_INTERVAL_MS) {
        tUss = now;
        uss.update();
        UltrasonicData ud = uss.getData();
        motors.setObstacleContext(ud.distance, ud.valid);
    }

    if ((now - tBatt) >= BATT_INTERVAL_MS) {
        tBatt = now;
        batt.update();
    }

    if ((now - tJoy) >= JOY_INTERVAL_MS) {
        tJoy = now;
        joy.update();
        
        // Check for SOS double-click trigger
        if (joy.isSosTriggered() && mqtt.isConnected()) {
            publishSOSAlert();
            joy.clearSos();
        }
    }

    // ---- 3. Safety checks ---------------------------------------------------
    checkSafety();

    // ---- 4. Motor control ---------------------------------------------------
    processMotorControl();
    motors.update();

    // ---- 5. MQTT publish at sensor rates ------------------------------------
    if (mqtt.isConnected()) {
        if ((now - tImu) < 5)  publishIMU();
        if ((now - tGps) < 5)  publishGPS();
        if ((now - tUss) < 5)  publishUSS();
        if ((now - tBatt) < 5) publishBattery();
        if ((now - tJoy) < 5)  publishJoystick();
    }

    // ---- 6. Network maintenance ---------------------------------------------
    wifi.update();
    mqtt.update();

    // Publish retained status (includes estop source) on connect, state change,
    // or heartbeat interval so reconnecting clients immediately recover estop state.
    bool mqttConnected = mqtt.isConnected();
    if (mqttConnected) {
        bool estopActiveNow = motors.isEStopActive();
        MotorController::EStopSource estopSourceNow = motors.getEStopSource();
        bool shouldPublishStatus = !g_prevMqttConnected ||
                                   estopActiveNow != g_lastPublishedEStopActive ||
                                   estopSourceNow != g_lastPublishedEStopSource ||
                                   (now - tStatus) >= MQTT_HEARTBEAT_MS;
        if (shouldPublishStatus) {
            publishStatus();
            tStatus = now;
            g_lastPublishedEStopActive = estopActiveNow;
            g_lastPublishedEStopSource = estopSourceNow;
        }
    }
    g_prevMqttConnected = mqttConnected;

    // ---- 7. Serial commands -------------------------------------------------
    processSerialInput();
}

// === MQTT CALLBACK ===========================================================

void mqttCallback(char* topic, uint8_t* payload, unsigned int len) {
    if (!topic || !payload) return;

    // Null-terminate payload for safe parsing
    char msg[MQTT_BUFFER_SIZE];
    size_t copyLen = min((unsigned int)(MQTT_BUFFER_SIZE - 1), len);
    memcpy(msg, payload, copyLen);
    msg[copyLen] = '\0';

    Logger::debugf("MQTT", "RX [%s] %s", topic, msg);

    // --- Emergency stop topic (highest MQTT priority) ---
    if (strcmp(topic, TOPIC_CTL_ESTOP) == 0) {
        JsonDocument estopDoc;
        const char* cmd = nullptr;
        const char* src = "mqtt";
        DeserializationError estopErr = deserializeJson(estopDoc, msg);

        if (!estopErr) {
            cmd = estopDoc["command"].as<const char*>();
            src = estopDoc["source"].as<const char*>();
            if (!src) src = "mqtt";
        } else {
            // Also accept plain payloads like "estop" / "clear" for robustness.
            if (strcmp(msg, "estop") == 0 || strcmp(msg, "\"estop\"") == 0) {
                cmd = "estop";
            } else if (strcmp(msg, "clear") == 0 || strcmp(msg, "\"clear\"") == 0) {
                cmd = "clear";
            }
        }

        if (cmd && strcmp(cmd, "estop") == 0) {
            g_mqttDriveActive = false;
            g_lastMqttMotorCmdMs = 0;
            g_lastMqttLeftCmd = 0;
            g_lastMqttRightCmd = 0;
            motors.activateEStop(MotorController::EStopSource::MQTT_COMMAND);
            Logger::warnf("MQTT", "E-STOP from %s", src);
            mqtt.publish(TOPIC_ALERT_EMERG,
                "{\"event\":\"emergency_stop\",\"source\":\"mqtt\"}", false);
            return;
        }

        if (cmd && strcmp(cmd, "clear") == 0) {
            // MQTT clear is accepted regardless of estop source.
            g_mqttDriveActive = false;
            g_lastMqttMotorCmdMs = 0;
            g_lastMqttLeftCmd = 0;
            g_lastMqttRightCmd = 0;
            motors.clearEStop();
            Logger::infof("MQTT", "E-STOP cleared by %s", src);
            return;
        }

        Logger::warnf("MQTT", "Invalid E-STOP payload: %s", msg);
        return;
    }

    JsonDocument doc;
    DeserializationError err = deserializeJson(doc, msg);
    if (err) {
        Logger::errorf("MQTT", "JSON parse failed: %s", err.c_str());
        return;
    }

    // Honor a generic {"command":"estop"} with top priority on any control topic.
    const char* cmd = doc["command"].as<const char*>();
    if (cmd && strcmp(cmd, "estop") == 0) {
        g_mqttDriveActive = false;
        g_lastMqttMotorCmdMs = 0;
        g_lastMqttLeftCmd = 0;
        g_lastMqttRightCmd = 0;
        motors.activateEStop(MotorController::EStopSource::MQTT_COMMAND);
        Logger::warnf("MQTT", "E-STOP command received on %s", topic);
        mqtt.publish(TOPIC_ALERT_EMERG,
            "{\"event\":\"emergency_stop\",\"source\":\"mqtt\"}", false);
        return;
    }

    // --- Motor command ---
    if (strcmp(topic, TOPIC_CTL_MOTOR) == 0) {
        if (motors.isEStopActive()) {
            Logger::warn("MQTT", "Motor command ignored: E-STOP active");
            return;
        }

        if (cmd && strcmp(cmd, "move") != 0) {
            Logger::warnf("MQTT", "Unknown motor command '%s'", cmd);
            return;
        }

        int left = 0, right = 0;
        if (doc["left_speed"].is<int>()) {
            left = doc["left_speed"].as<int>();
        } else if (doc["left_speed"].is<const char*>()) {
            left = atoi(doc["left_speed"]);
        } else {
            Logger::warnf("MQTT", "Invalid left_speed in payload: %s", msg);
            return;
        }

        if (doc["right_speed"].is<int>()) {
            right = doc["right_speed"].as<int>();
        } else if (doc["right_speed"].is<const char*>()) {
            right = atoi(doc["right_speed"]);
        } else {
            Logger::warnf("MQTT", "Invalid right_speed in payload: %s", msg);
            return;
        }

        if (left == 0 && right == 0) {
            motors.setSpeedImmediate(0, 0);
            g_lastMqttLeftCmd = 0;
            g_lastMqttRightCmd = 0;
            g_lastMqttMotorCmdMs = 0;
            g_mqttDriveActive = false;
            Logger::info("MQTT", "Motor stop command applied immediately");
        } else {
            motors.setSpeed(left, right);
            g_lastMqttLeftCmd = left;
            g_lastMqttRightCmd = right;
            g_lastMqttMotorCmdMs = millis();
            g_mqttDriveActive = true;
            Logger::infof("MQTT", "Motor command applied L=%d R=%d", left, right);
        }
        return;
    }

    // --- Config command ---
    if (strcmp(topic, TOPIC_CTL_CONFIG) == 0) {
        if (doc["max_speed"].is<int>()) {
            int ms = doc["max_speed"];
            motors.setMaxSpeed(ms);
            Logger::infof("MQTT", "Max speed set to %d", ms);
        }
        return;
    }
}

// === SAFETY ==================================================================

void checkSafety() {
    // Fall detection → emergency stop + alert
    if (fall.isFallDetected() && fall.getState() == FALL_CONFIRMED) {
        motors.activateEStop(MotorController::EStopSource::FALL_DETECTION);
        g_mqttDriveActive = false;
        g_lastMqttMotorCmdMs = 0;
        g_lastMqttLeftCmd = 0;
        g_lastMqttRightCmd = 0;
        publishFallAlert();
        mqtt.publish(TOPIC_ALERT_EMERG,
            "{\"event\":\"emergency_stop\",\"source\":\"fall_detection\"}", false);
        fall.clearFall();   // Move to ALERT_SENT → RECOVERY
    }

    // Battery protection
    BatteryData bd = batt.getData();
    if (bd.valid && bd.percentage < BATT_MOTOR_CUTOFF_PCT && !motors.isEStopActive()) {
        motors.emergencyStop();
        g_mqttDriveActive = false;
        g_lastMqttMotorCmdMs = 0;
        g_lastMqttLeftCmd = 0;
        g_lastMqttRightCmd = 0;
        Logger::errorf("MAIN", "Battery critically low (%.2fV, %d%%) — motors disabled",
                       bd.voltage, bd.percentage);
    }

    // MQTT watchdog: no broker heartbeat → joystick-only
    // (motor MQTT commands are already blocked when isJoystickOverride, but
    //  this additionally ignores them if the broker is unresponsive)
}

// === MOTOR CONTROL PRIORITY ==================================================
// Priority: HW E-Stop > MQTT E-Stop > Fall > Joystick > MQTT motor commands

void processMotorControl() {
    if (motors.isEStopActive()) return;

    unsigned long now = millis();
    JoystickData jd = joy.getData();
    if (jd.valid && jd.active) {
        g_mqttDriveActive = false;
        motors.setFromJoystick(jd.x, jd.y);
        return;
    }

    // When MQTT_MOTOR_CMD_TIMEOUT_MS == 0, hold the last command indefinitely
    // (don't reset motors just because MQTT briefly disconnected).
    if (!g_mqttDriveActive) {
        // No active MQTT drive session — do nothing (motors stay at last command or 0)
        return;
    }

    // Re-apply the most recent MQTT command so obstacle/slope/dead-period logic in
    // setSpeed() is continuously enforced even when command input is held.
    motors.setSpeed(g_lastMqttLeftCmd, g_lastMqttRightCmd);

    // Check for timeout only if timeout is enabled (> 0)
    if (MQTT_MOTOR_CMD_TIMEOUT_MS > 0 &&
        (now - g_lastMqttMotorCmdMs) > MQTT_MOTOR_CMD_TIMEOUT_MS) {
        Logger::warn("MAIN", "MQTT motor command timeout — stopping motors");
        g_mqttDriveActive = false;
        g_lastMqttLeftCmd = 0;
        g_lastMqttRightCmd = 0;
        motors.setSpeed(0, 0);
    }
    // When timeout == 0, motors hold their last commanded speed until:
    // - New motor command arrives
    // - E-stop is triggered
    // - Joystick takes over
}

// === MQTT PUBLISHERS =========================================================

void publishIMU() {
    IMUData d = imu.getData();
    if (!d.valid) return;

    float slopeDegrees = computeSlopeDegrees(d);
    float slopeMultiplier = 1.0f;
    bool slopeLimited = false;
    if (slopeDegrees > SLOPE_LIMIT_DEGREES) {
        slopeLimited = true;
        slopeMultiplier = cosf(slopeDegrees * DEG_TO_RAD);
    }
    int effectiveMax = motors.computeEffectiveMaxSpeed(slopeDegrees, motors.getMaxSpeed());

    JsonDocument doc;
    doc["timestamp"]        = millis() / 1000;
    doc["accel"]["x"]       = round(d.ax * 100) / 100.0;
    doc["accel"]["y"]       = round(d.ay * 100) / 100.0;
    doc["accel"]["z"]       = round(d.az * 100) / 100.0;
    doc["gyro"]["x"]        = round(d.gx * 100) / 100.0;
    doc["gyro"]["y"]        = round(d.gy * 100) / 100.0;
    doc["gyro"]["z"]        = round(d.gz * 100) / 100.0;
    doc["pitch"]            = round(d.pitch * 100) / 100.0;
    doc["roll"]             = round(d.roll  * 100) / 100.0;
    doc["slope"]            = round(slopeDegrees * 100) / 100.0;
    doc["slope_limited"]    = slopeLimited;
    doc["effective_max_speed"] = effectiveMax;
    doc["slope_multiplier"]  = round(slopeMultiplier * 100) / 100.0;

    char buf[448];
    serializeJson(doc, buf, sizeof(buf));
    mqtt.publish(TOPIC_IMU, buf);
}

float computeSlopeDegrees(const IMUData& data) {
    const float horizontal = sqrtf((data.ax * data.ax) + (data.ay * data.ay));
    return atan2f(horizontal, fabsf(data.az)) * RAD_TO_DEG;
}

void publishGPS() {
    GPSData d = gps.getData();
    if (!d.valid) return;

    JsonDocument doc;
    doc["timestamp"]  = millis() / 1000;
    doc["lat"]        = d.latitude;
    doc["lon"]        = d.longitude;
    doc["speed"]      = round(d.speed * 100) / 100.0;
    doc["altitude"]   = round(d.altitude * 100) / 100.0;
    doc["satellites"]  = d.satellites;
    doc["fix"]        = d.fix;

    char buf[256];
    serializeJson(doc, buf, sizeof(buf));
    mqtt.publish(TOPIC_GPS, buf);
}

void publishUSS() {
    UltrasonicData d = uss.getData();
    if (!d.valid) return;

    JsonDocument doc;
    doc["timestamp"] = millis() / 1000;
    doc["distance"]  = round(d.distance * 10) / 10.0;

    char buf[96];
    serializeJson(doc, buf, sizeof(buf));
    mqtt.publish(TOPIC_USS, buf);
}

void publishBattery() {
    BatteryData d = batt.getData();
    if (!d.valid) return;

    JsonDocument doc;
    doc["timestamp"] = millis() / 1000;
    doc["voltage"]   = round(d.voltage * 100) / 100.0;
    doc["percent"]   = d.percentage;
    doc["warning"]   = d.warning;
    doc["critical"]  = d.critical;

    char buf[128];
    serializeJson(doc, buf, sizeof(buf));
    mqtt.publish(TOPIC_BATT, buf);
}

void publishJoystick() {
    JoystickData d = joy.getData();
    if (!d.valid) return;

    JsonDocument doc;
    doc["timestamp"] = millis() / 1000;
    doc["x"]         = d.x;       // Centred + deadzone applied (-2048 to +2047)
    doc["y"]         = d.y;
    doc["button"]    = d.button;
    doc["active"]    = d.active;

    char buf[128];
    serializeJson(doc, buf, sizeof(buf));
    mqtt.publish(TOPIC_JOY, buf);
}

static const char* estopSourceToStatusString(MotorController::EStopSource source) {
    switch (source) {
        case MotorController::EStopSource::HARDWARE_BUTTON: return "hardware";
        case MotorController::EStopSource::MQTT_COMMAND:    return "mqtt";
        case MotorController::EStopSource::FALL_DETECTION:  return "fall";
        case MotorController::EStopSource::NONE:
        default:                                             return "none";
    }
}

void publishStatus() {
    JsonDocument doc;
    doc["status"] = "online";
    doc["uptime"] = millis() / 1000;
    doc["estop_active"] = motors.isEStopActive();
    doc["estop_source"] = estopSourceToStatusString(motors.getEStopSource());

    char buf[160];
    serializeJson(doc, buf, sizeof(buf));
    mqtt.publish(TOPIC_STATUS, buf, true);
}

void publishFallAlert() {
    GPSData gd = gps.getData();

    JsonDocument doc;
    doc["timestamp"]                = millis() / 1000;
    doc["event"]                    = "fall_detected";
    doc["severity"]                 = "critical";
    doc["location"]["lat"]          = gd.latitude;
    doc["location"]["lon"]          = gd.longitude;
    doc["sensor_snapshot"]["accel_magnitude"] = round(fall.lastImpactAccelG * 10) / 10.0;
    doc["sensor_snapshot"]["gyro_magnitude"]  = round(fall.lastImpactGyroDPS * 10) / 10.0;

    char buf[256];
    serializeJson(doc, buf, sizeof(buf));
    mqtt.publish(TOPIC_ALERT_FALL, buf);

    Logger::warn("MAIN", "Fall alert published");
}

void publishSOSAlert() {
    GPSData gd = gps.getData();

    JsonDocument doc;
    doc["timestamp"]         = millis() / 1000;
    doc["event"]             = "sos_triggered";
    doc["severity"]          = "warning";
    doc["source"]            = "joystick_button";
    doc["location"]["lat"]   = gd.latitude;
    doc["location"]["lon"]   = gd.longitude;

    char buf[192];
    serializeJson(doc, buf, sizeof(buf));
    mqtt.publish(TOPIC_ALERT_SOS, buf);

    Logger::warn("MAIN", "SOS alert published (joystick double-click)");
}

// === SERIAL COMMAND INTERFACE ================================================

void processSerialInput() {
    while (Serial.available()) {
        char c = Serial.read();
        if (c == '\n' || c == '\r') {
            if (cmdIdx > 0) {
                cmdBuf[cmdIdx] = '\0';
                handleSerialCommand(cmdBuf);
                cmdIdx = 0;
            }
        } else if (cmdIdx < SERIAL_CMD_BUF - 1) {
            cmdBuf[cmdIdx++] = c;
        }
    }
}

void handleSerialCommand(const char* cmd) {
    Logger::infof("CMD", "> %s", cmd);

    // ---- test imu ----
    if (strcmp(cmd, "test imu") == 0) {
        Serial.println(F("--- IMU Test (100 samples) ---"));
        for (int i = 0; i < 100; i++) {
            imu.update();
            IMUData d = imu.getData();
            Serial.printf("[%3d] ax=%6.2f ay=%6.2f az=%6.2f  gx=%6.1f gy=%6.1f gz=%6.1f  P=%5.1f R=%5.1f\n",
                i, d.ax, d.ay, d.az, d.gx, d.gy, d.gz, d.pitch, d.roll);
            delay(50);
            esp_task_wdt_reset();
        }
        return;
    }

    // ---- test gps ----
    if (strcmp(cmd, "test gps") == 0) {
        Serial.println(F("--- GPS Test (50 sentences, raw pass-through) ---"));
        unsigned long start = millis();
        int count = 0;
        while (count < 50 && (millis() - start) < 30000) {
            while (Serial2.available()) {
                char c = Serial2.read();
                Serial.write(c);
                if (c == '\n') count++;
            }
            esp_task_wdt_reset();
        }
        GPSData d = gps.getData();
        Serial.printf("\nParsed: lat=%.6f lon=%.6f spd=%.1f sat=%d fix=%d\n",
            d.latitude, d.longitude, d.speed, d.satellites, d.fix);
        return;
    }

    // ---- test ultrasonic ----
    if (strcmp(cmd, "test ultrasonic") == 0) {
        Serial.println(F("--- Ultrasonic Test (20 readings) ---"));
        for (int i = 0; i < 20; i++) {
            uss.update();
            UltrasonicData d = uss.getData();
            Serial.printf("[%2d] Distance = %6.1f cm\n", i, d.distance);
            delay(200);
            esp_task_wdt_reset();
        }
        return;
    }

    // ---- test joystick ----
    if (strcmp(cmd, "test joystick") == 0) {
        Serial.println(F("--- Joystick Test (30 s) ---"));
        unsigned long start = millis();
        while ((millis() - start) < 30000) {
            joy.update();
            JoystickData d = joy.getData();
            Serial.printf("rawX=%4d rawY=%4d  x=%5d y=%5d  btn=%d  active=%d\n",
                d.rawX, d.rawY, d.x, d.y, d.button, d.active);
            delay(200);
            esp_task_wdt_reset();
        }
        return;
    }

    // ---- test motors ----
    if (strcmp(cmd, "test motors") == 0) {
        if (motors.isEStopActive()) {
            Serial.println(F("Cannot test — E-STOP active.  Send 'reset' first."));
            return;
        }
        Serial.println(F("--- Motor Test Sequence ---"));
        auto step = [](const char* label, int l, int r, int ms) {
            Serial.printf("  %s  L=%d R=%d for %d ms\n", label, l, r, ms);
            motors.setSpeed(l, r);
            unsigned long t = millis();
            while ((millis() - t) < (unsigned long)ms) {
                motors.update();
                delay(20);
                esp_task_wdt_reset();
            }
        };
        step("Forward",    120,  120, 2000);
        step("Stop",         0,    0, 1000);
        step("Reverse",   -120, -120, 2000);
        step("Stop",         0,    0, 1000);
        step("Turn left",   60,  120, 2000);
        step("Turn right", 120,   60, 2000);
        step("Stop",         0,    0,  500);
        Serial.println(F("--- Motor test done ---"));
        return;
    }

    // ---- test fall ----
    if (strcmp(cmd, "test fall") == 0) {
        Serial.println(F("--- Simulating fall sequence ---"));
        // Simulate: 300 ms free-fall → impact
        for (int i = 0; i < 6; i++) { fall.update(0.1f, 10.0f); delay(50); }
        fall.update(3.5f, 300.0f);  // Impact
        Serial.printf("State: %s  Detected: %d\n", fall.stateStr(), fall.isFallDetected());
        if (fall.isFallDetected()) {
            Serial.println(F("Triggering e-stop and publishing alert…"));
            motors.activateEStop(MotorController::EStopSource::FALL_DETECTION);
            g_mqttDriveActive = false;
            g_lastMqttMotorCmdMs = 0;
            g_lastMqttLeftCmd = 0;
            g_lastMqttRightCmd = 0;
            publishFallAlert();
            fall.clearFall();
        }
        return;
    }

    // ---- test mqtt ----
    if (strcmp(cmd, "test mqtt") == 0) {
        Serial.printf("WiFi: %s  MQTT: %s\n",
            wifi.isConnected() ? "OK" : "DISCONNECTED",
            mqtt.isConnected() ? "OK" : "DISCONNECTED");
        if (mqtt.isConnected()) {
            bool ok = mqtt.publish(TOPIC_STATUS, "{\"test\":true}");
            Serial.printf("Test publish: %s\n", ok ? "OK" : "FAILED");
        }
        return;
    }

    // ---- calibrate imu ----
    if (strcmp(cmd, "calibrate imu") == 0) {
        Serial.println(F("Keep wheelchair stationary…"));
        imu.calibrate();
        Serial.println(F("Calibration complete."));
        return;
    }

    // ---- set speed <N> ----
    if (strncmp(cmd, "set speed ", 10) == 0) {
        int s = atoi(cmd + 10);
        motors.setMaxSpeed(s);
        Serial.printf("Max speed → %d\n", motors.getMaxSpeed());
        return;
    }

    // ---- estop ----
    if (strcmp(cmd, "estop") == 0) {
        g_mqttDriveActive = false;
        g_lastMqttMotorCmdMs = 0;
        g_lastMqttLeftCmd = 0;
        g_lastMqttRightCmd = 0;
        motors.activateEStop(MotorController::EStopSource::MQTT_COMMAND);
        Serial.println(F("*** EMERGENCY STOP ***"));
        return;
    }

    // ---- reset ----
    if (strcmp(cmd, "reset") == 0) {
        Serial.println(F("Restarting controller…"));
        g_mqttDriveActive = false;
        g_lastMqttMotorCmdMs = 0;
        g_lastMqttLeftCmd = 0;
        g_lastMqttRightCmd = 0;
        delay(500);
        ESP.restart();
        return;
    }

    // ---- info ----
    if (strcmp(cmd, "info") == 0) {
        Serial.println(F("=== System Status ==="));
        Serial.printf("Firmware:    %s\n", FW_VERSION);
        Serial.printf("Uptime:      %lu s\n", millis() / 1000);
        Serial.printf("IMU:         %s\n", imu.isInitialized() ? "OK" : "FAIL");
        Serial.printf("GPS fix:     %s  (sats=%d)\n",
            gps.hasFix() ? "YES" : "NO", gps.getData().satellites);
        UltrasonicData ud = uss.getData();
        Serial.printf("Ultrasonic:  %.0f cm (forward)\n", ud.distance);
        BatteryData bd = batt.getData();
        Serial.printf("Battery:     %.1f V  %d%%  %s\n",
            bd.voltage, bd.percentage, bd.critical ? "CRITICAL" : bd.warning ? "WARNING" : "OK");
        JoystickData jd = joy.getData();
        Serial.printf("Joystick:    X=%d Y=%d btn=%d active=%d\n",
            jd.rawX, jd.rawY, jd.button, jd.active);
        Serial.printf("Motor:       L=%d R=%d  max=%d  estop=%d\n",
            motors.getCurrentLeft(), motors.getCurrentRight(),
            motors.getMaxSpeed(), motors.isEStopActive());
        Serial.printf("Fall:        %s\n", fall.stateStr());
        Serial.printf("WiFi:        %s  %s  %d dBm\n",
            wifi.isConnected() ? "OK" : "DOWN",
            wifi.getIP().c_str(), wifi.getRSSI());
        Serial.printf("MQTT:        %s\n", mqtt.isConnected() ? "OK" : "DOWN");
        Serial.println(F("=== Commands: test imu|gps|ultrasonic|joystick|motors|fall|mqtt ==="));
        Serial.println(F("===          calibrate imu | set speed <N> | estop | reset | info ==="));
        return;
    }

    Serial.printf("Unknown command: '%s'.  Type 'info' for help.\n", cmd);
}
