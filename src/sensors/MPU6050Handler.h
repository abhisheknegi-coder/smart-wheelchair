#ifndef MPU6050_HANDLER_H
#define MPU6050_HANDLER_H

#include <Adafruit_MPU6050.h>
#include <Adafruit_Sensor.h>
#include "../config.h"

struct IMUData {
    float ax, ay, az;        // Acceleration       (m/s²)
    float gx, gy, gz;        // Angular velocity    (°/s)
    float pitch, roll;       // Orientation         (degrees)
    float accelMagnitudeG;   // |accel| in g-force
    float gyroMagnitudeDPS;  // |gyro|  in °/s
    bool  valid;
};

/// Wraps the Adafruit MPU6050 library.
/// Computes pitch/roll via a complementary filter (see update()).
class MPU6050Handler {
public:
    bool    init();
    bool    update();                       // Call at IMU_INTERVAL_MS
    IMUData getData() const;
    bool    calibrate(int samples = IMU_CALIBRATION_SAMPLES);
    bool    isInitialized() const;

private:
    Adafruit_MPU6050 _mpu;
    IMUData  _data{};
    bool     _initialized = false;

    // Calibration offsets (subtracted from raw readings)
    float _offAx = 0, _offAy = 0, _offAz = 0;
    float _offGx = 0, _offGy = 0, _offGz = 0;

    // Complementary filter state
    float _pitch = 0, _roll = 0;
    unsigned long _lastUpdate = 0;
};

#endif // MPU6050_HANDLER_H
