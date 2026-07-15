#ifndef MOTOR_CONTROLLER_H
#define MOTOR_CONTROLLER_H

#include "../config.h"

/// L298N motor driver for 2 × 150 RPM single shaft BO motors.
///
/// Speed values are signed: positive = forward, negative = reverse, 0 = coast.
/// Range: −255 … +255 (clamped to ± maxSpeed internally).
///
/// PWM at 1 kHz works well with L298N + small DC motors.
/// The ramp limiter prevents sudden speed jumps.
class MotorController {
public:
    enum class EStopSource : uint8_t {
        NONE,
        HARDWARE_BUTTON,
        MQTT_COMMAND,
        FALL_DETECTION
    };

    static void forceSafeOutputsLow();                // Safe boot state: all motor pins LOW
    bool init();
    void update();                                   // Call every loop iteration
    void setSpeed(int left, int right);              // Target speeds
    void setSpeedImmediate(int left, int right);     // Immediate output (bypass ramp)
    void setFromJoystick(int joyX, int joyY);        // Arcade-drive mapping
    void setObstacleContext(float distanceCm, bool valid);
    void setPitchContext(float pitchDegrees, bool valid);
    bool isForwardCommand(int leftSpeed, int rightSpeed);
    int  computeEffectiveMaxSpeed(float pitchDegrees, int configuredMax);
    void emergencyStop();                            // Immediate hard stop (PWM 0, direction LOW)
    void clearEmergencyStop();
    bool isEstopped() const;
    bool isEStopActive() const;
    void activateEStop(EStopSource source);
    void clearEStop();           // Enforces 1-second dead period via millis()
    EStopSource getEStopSource() const;
    void setMaxSpeed(int speed);
    int  getMaxSpeed() const;
    bool isJoystickOverride() const;
    int  getCurrentLeft() const;
    int  getCurrentRight() const;

private:
    int  _curLeft  = 0, _curRight  = 0;              // Current PWM
    int  _tgtLeft  = 0, _tgtRight  = 0;              // Target PWM
    int  _maxSpeed = MOTOR_DEFAULT_MAX;
    bool _estop    = false;
    EStopSource _estopSource = EStopSource::NONE;
    unsigned long _clearEStopAt = 0;
    bool _initialized = false;
    float _obstacleDistanceCm = USS_MAX_CM;
    bool _obstacleValid = false;
    float _pitchDegrees = 0.0f;
    bool _pitchValid = false;
    unsigned long _lastRamp      = 0;
    unsigned long _lastJoyInput  = 0;
    int _lastLoggedLeft = 0;
    int _lastLoggedRight = 0;
    unsigned long _lastOutputLog = 0;

    void applyOutput(int left, int right);
    static int ramp(int current, int target, int step);
    void stopOutputsLow();
};

#endif // MOTOR_CONTROLLER_H
