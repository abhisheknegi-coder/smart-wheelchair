#include "MPU6050Handler.h"
#include "../utils/Logger.h"
#include <Wire.h>
#include <math.h>

static const char* TAG = "IMU";

bool MPU6050Handler::init() {
    Wire.begin(PIN_I2C_SDA, PIN_I2C_SCL);
    Wire.setClock(I2C_CLOCK_HZ);

    if (!_mpu.begin()) {
        // If DMP / hardware init fails the system must still run;
        // fall detection will be unavailable but motors keep working.
        Logger::error(TAG, "MPU6050 not found on I2C bus");
        _initialized = false;
        return false;
    }

    _mpu.setAccelerometerRange(MPU6050_RANGE_8_G);
    _mpu.setGyroRange(MPU6050_RANGE_500_DEG);
    _mpu.setFilterBandwidth(MPU6050_BAND_21_HZ); // Low-pass for vibration rejection

    _lastUpdate  = millis();
    _initialized = true;
    Logger::info(TAG, "MPU6050 initialised (±8 g, ±500 °/s, 21 Hz LPF)");
    return true;
}

bool MPU6050Handler::update() {
    if (!_initialized) return false;

    sensors_event_t a, g, temp;
    _mpu.getEvent(&a, &g, &temp);

    // Apply calibration offsets
    float ax = a.acceleration.x - _offAx;
    float ay = a.acceleration.y - _offAy;
    float az = a.acceleration.z - _offAz;
    float gx = (g.gyro.x - _offGx) * RAD_TO_DEG;   // Library returns rad/s
    float gy = (g.gyro.y - _offGy) * RAD_TO_DEG;
    float gz = (g.gyro.z - _offGz) * RAD_TO_DEG;

    // --- Complementary filter for pitch & roll --------------------------------
    // Combines gyroscope (fast, drifts) with accelerometer (noisy, no drift).
    // Alpha = 0.96 → 96 % gyro, 4 % accel.  Good trade-off for wheelchair use
    // where vibrations are common but motion is relatively slow.
    unsigned long now = millis();
    float dt = (now - _lastUpdate) / 1000.0f;
    _lastUpdate = now;

    /*
     * Edge-case reasoning (accelerometer angle convention):
     * 1) Gravity-only startup tilt converges correctly: with this axis mapping,
     *    a nose-up X-axis tilt contributes to pitch via -ax, not ay.
     * 2) Small vibrations around flat ground keep stable signs because roll uses
     *    ay/az directly, matching the selected board orientation convention.
     */
    float accelPitch = atan2f(-ax, sqrtf((ay * ay) + (az * az))) * RAD_TO_DEG;
    float accelRoll  = atan2f(ay, az) * RAD_TO_DEG;

    constexpr float A = IMU_COMPLEMENTARY_ALPHA;
    _pitch = A * (_pitch + gy * dt) + (1.0f - A) * accelPitch;
    _roll  = A * (_roll  + gx * dt) + (1.0f - A) * accelRoll;

    // Populate output struct
    _data.ax = ax;  _data.ay = ay;  _data.az = az;
    _data.gx = gx;  _data.gy = gy;  _data.gz = gz;
    _data.pitch = _pitch;
    _data.roll  = _roll;

    // Magnitude in g  (9.81 m/s² = 1 g)
    _data.accelMagnitudeG  = sqrtf(ax*ax + ay*ay + az*az) / 9.81f;
    _data.gyroMagnitudeDPS = sqrtf(gx*gx + gy*gy + gz*gz);
    _data.valid = true;
    return true;
}

IMUData MPU6050Handler::getData() const { return _data; }
bool    MPU6050Handler::isInitialized() const { return _initialized; }

/// Collect N samples while the sensor is stationary and compute mean offsets.
/// The user should place the wheelchair on a flat, stable surface before calling.
bool MPU6050Handler::calibrate(int samples) {
    if (!_initialized) return false;

    Logger::infof(TAG, "Calibrating — keep sensor still (%d samples)…", samples);

    double sAx = 0, sAy = 0, sAz = 0;
    double sGx = 0, sGy = 0, sGz = 0;

    for (int i = 0; i < samples; i++) {
        sensors_event_t a, g, temp;
        _mpu.getEvent(&a, &g, &temp);
        sAx += a.acceleration.x;
        sAy += a.acceleration.y;
        sAz += a.acceleration.z;
        sGx += g.gyro.x;
        sGy += g.gyro.y;
        sGz += g.gyro.z;
        delay(2); // ~500 Hz sampling during calibration (blocking is OK here)
    }

    _offAx = sAx / samples;
    _offAy = sAy / samples;
    _offAz = (sAz / samples) - 9.81f;  // Gravity is expected on Z
    _offGx = sGx / samples;
    _offGy = sGy / samples;
    _offGz = sGz / samples;

    _pitch = 0;
    _roll  = 0;

    Logger::infof(TAG, "Offsets — aX=%.2f aY=%.2f aZ=%.2f gX=%.4f gY=%.4f gZ=%.4f",
                  _offAx, _offAy, _offAz, _offGx, _offGy, _offGz);
    return true;
}
