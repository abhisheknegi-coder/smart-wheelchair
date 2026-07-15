#include "MotorController.h"
#include "../utils/Logger.h"
#include <math.h>

static const char* TAG = "MOT";

// LEDC channels for PWM output
static const uint8_t LEDC_CH_LEFT  = MOTOR_PWM_CH_LEFT;
static const uint8_t LEDC_CH_RIGHT = MOTOR_PWM_CH_RIGHT;

static void drivePinsLow() {
    pinMode(PIN_MOTOR_L_EN,  OUTPUT);
    pinMode(PIN_MOTOR_R_EN,  OUTPUT);
    pinMode(PIN_MOTOR_L_IN1, OUTPUT);
    pinMode(PIN_MOTOR_L_IN2, OUTPUT);
    pinMode(PIN_MOTOR_R_IN1, OUTPUT);
    pinMode(PIN_MOTOR_R_IN2, OUTPUT);

    digitalWrite(PIN_MOTOR_L_EN,  LOW);
    digitalWrite(PIN_MOTOR_R_EN,  LOW);
    digitalWrite(PIN_MOTOR_L_IN1, LOW);
    digitalWrite(PIN_MOTOR_L_IN2, LOW);
    digitalWrite(PIN_MOTOR_R_IN1, LOW);
    digitalWrite(PIN_MOTOR_R_IN2, LOW);
}

static inline void motorLeftOut(int speed, bool fwd) {
    // Direction before PWM (matches validated standalone sketch behavior)
    digitalWrite(PIN_MOTOR_L_IN1, fwd ? HIGH : LOW);
    digitalWrite(PIN_MOTOR_L_IN2, fwd ? LOW  : HIGH);
    ledcWrite(LEDC_CH_LEFT, (uint32_t)constrain(speed, 0, 255));
}

static inline void motorRightOut(int speed, bool fwd) {
    digitalWrite(PIN_MOTOR_R_IN1, fwd ? HIGH : LOW);
    digitalWrite(PIN_MOTOR_R_IN2, fwd ? LOW  : HIGH);
    ledcWrite(LEDC_CH_RIGHT, (uint32_t)constrain(speed, 0, 255));
}

void MotorController::forceSafeOutputsLow() {
    drivePinsLow();
}

bool MotorController::init() {
    // Ensure all outputs are LOW before PWM is configured.
    forceSafeOutputsLow();

    // PWM channels via ESP32 LEDC
    uint32_t leftRealHz  = ledcSetup(LEDC_CH_LEFT,  MOTOR_PWM_FREQ, MOTOR_PWM_RES);
    uint32_t rightRealHz = ledcSetup(LEDC_CH_RIGHT, MOTOR_PWM_FREQ, MOTOR_PWM_RES);
    ledcAttachPin(PIN_MOTOR_L_EN, LEDC_CH_LEFT);
    ledcAttachPin(PIN_MOTOR_R_EN, LEDC_CH_RIGHT);

    _tgtLeft = _tgtRight = 0;
    _curLeft = _curRight = 0;
    _estop   = false;
    _estopSource = EStopSource::NONE;
    _clearEStopAt = 0;
    stopOutputsLow();
    _initialized = true;
    Logger::infof(TAG, "L298N ready (PWM L=%uHz R=%uHz %d-bit, CH%d/CH%d)",
                  leftRealHz, rightRealHz, MOTOR_PWM_RES, LEDC_CH_LEFT, LEDC_CH_RIGHT);
    return true;
}

/// Ramp current speeds toward targets and apply to hardware.
/// Call this every loop iteration; actual updates happen every MOTOR_RAMP_MS.
void MotorController::update() {
    if (!_initialized || isEStopActive()) return;

    unsigned long now = millis();
    if (now - _lastRamp < MOTOR_RAMP_MS) return;
    _lastRamp = now;

    _curLeft  = ramp(_curLeft,  _tgtLeft,  MOTOR_RAMP_STEP);
    _curRight = ramp(_curRight, _tgtRight, MOTOR_RAMP_STEP);
    applyOutput(_curLeft, _curRight);
}

/*
 * Edge-case reasoning (forward obstacle gate):
 * 1) Invalid ultrasonic reads fail-open: if _obstacleValid is false, this gate
 *    does not block movement. This avoids locking motion on sensor glitches.
 * 2) Pivot command left=0,right=150 is allowed because isForwardCommand()
 *    checks strict positivity on BOTH channels (left > 0 && right > 0).
 */
void MotorController::setSpeed(int left, int right) {
    if (isEStopActive()) return;

    // Dead-period lockout after clearEStop(). Commands are ignored for 1 second.
    if (_clearEStopAt != 0 && (millis() - _clearEStopAt) < 1000) return;

    if (isForwardCommand(left, right) &&
        _obstacleValid &&
        _obstacleDistanceCm < OBSTACLE_STOP_CM) {
        // Force motors to stop if moving forward into an obstacle
        _tgtLeft = 0;
        _tgtRight = 0;
        return;
    }

    // Speed limiting is applied here in the command path:
    // setFromJoystick()/MQTT -> setSpeed() -> update() -> applyOutput() -> PWM write.
    int effectiveMax = _maxSpeed;
    if (_pitchValid) {
        effectiveMax = computeEffectiveMaxSpeed(_pitchDegrees, _maxSpeed);
    }
    int clampedLeft  = constrain(left,  -effectiveMax, effectiveMax);
    int clampedRight = constrain(right, -effectiveMax, effectiveMax);

    _tgtLeft  = clampedLeft;
    _tgtRight = clampedRight;
}

void MotorController::setSpeedImmediate(int left, int right) {
    if (isEStopActive()) return;
    setSpeed(left, right);
    _curLeft  = _tgtLeft;
    _curRight = _tgtRight;
    applyOutput(_curLeft, _curRight);
}

/// Arcade-drive mapping: joystick Y = forward/back, X = turn.
/// Normalises from joystick range (−2048…+2047) to (−maxSpeed…+maxSpeed).
void MotorController::setFromJoystick(int joyX, int joyY) {
    if (isEStopActive()) return;

    int fwd  = map(joyY, -2048, 2047, -_maxSpeed, _maxSpeed);
    int turn = map(joyX, -2048, 2047, -_maxSpeed, _maxSpeed);

    int left  = fwd + turn;
    int right = fwd - turn;

    // Scale back if either channel exceeds max
    int peak = max(abs(left), abs(right));
    if (peak > _maxSpeed) {
        left  = left  * _maxSpeed / peak;
        right = right * _maxSpeed / peak;
    }

    setSpeed(left, right);
    _lastJoyInput = millis();
}

void MotorController::setObstacleContext(float distanceCm, bool valid) {
    _obstacleDistanceCm = distanceCm;
    _obstacleValid = valid;
}

void MotorController::setPitchContext(float pitchDegrees, bool valid) {
    _pitchDegrees = pitchDegrees;
    _pitchValid = valid;
}

bool MotorController::isForwardCommand(int leftSpeed, int rightSpeed) {
    return leftSpeed > 0 && rightSpeed > 0;
}

/*
 * Edge-case reasoning (slope limiting):
 * 1) Negative pitch (downhill) is limited the same as uphill because cos(-x)=cos(x).
 *    We intentionally use pitchDegrees directly with cosf(), which is symmetric.
 * 2) At exactly 0°, cos(0)=1.0 so scaled speed == configured max; the clamp floor
 *    (SLOPE_MIN_SPEED) does not reduce flat-ground speed because max is within range.
 */
int MotorController::computeEffectiveMaxSpeed(float pitchDegrees, int configuredMax) {
    int safeConfiguredMax = constrain(configuredMax, 0, 255);
    if (safeConfiguredMax == 0) return 0;

    if (fabsf(pitchDegrees) <= SLOPE_LIMIT_DEGREES) {
        return safeConfiguredMax;
    }

    float multiplier = cosf(pitchDegrees * DEG_TO_RAD);
    int scaledMax = (int)(safeConfiguredMax * multiplier);
    return constrain(scaledMax, SLOPE_MIN_SPEED, safeConfiguredMax);
}

// ---- SAFETY-CRITICAL -------------------------------------------------------
// emergencyStop() is the single most important function in this firmware.
// It MUST succeed even if other subsystems are in a bad state.
// It does NOT depend on MQTT, WiFi, or any sensor.
// ---- SAFETY-CRITICAL -------------------------------------------------------
void MotorController::emergencyStop() {
    activateEStop(EStopSource::MQTT_COMMAND);
}

void MotorController::clearEmergencyStop() {
    clearEStop();
}

bool MotorController::isEstopped() const { return isEStopActive(); }

bool MotorController::isEStopActive() const { return _estop; }

/*
 * Edge-case reasoning (e-stop behavior):
 * 1) activateEStop() always re-engages immediately, even during post-clear dead period.
 *    Dead-period checks exist only in setSpeed(), never in activateEStop().
 * 2) MQTT clear for any source is handled in main.cpp before clearEStop() is called.
 *    This method does not filter by source and only applies the lock state transition.
 */
void MotorController::activateEStop(EStopSource source) {
    _clearEStopAt = 0;
    _estop = true;
    _estopSource = source;
    _tgtLeft  = 0;
    _tgtRight = 0;
    _curLeft  = 0;
    _curRight = 0;
    stopOutputsLow();
    Logger::warn(TAG, "*** EMERGENCY STOP ACTIVATED ***");
}

void MotorController::clearEStop() {
    _estop = false;
    _estopSource = EStopSource::NONE;
    _tgtLeft = 0;
    _tgtRight = 0;
    _curLeft = 0;
    _curRight = 0;
    stopOutputsLow();
    _clearEStopAt = millis();
    Logger::info(TAG, "Emergency stop cleared");
}

MotorController::EStopSource MotorController::getEStopSource() const { return _estopSource; }

void MotorController::setMaxSpeed(int s)         { _maxSpeed = constrain(s, 0, 255); }
int  MotorController::getMaxSpeed()        const { return _maxSpeed; }
int  MotorController::getCurrentLeft()     const { return _curLeft; }
int  MotorController::getCurrentRight()    const { return _curRight; }

bool MotorController::isJoystickOverride() const {
    return (millis() - _lastJoyInput) < MOTOR_JOY_OVERRIDE_MS;
}

// ---- Private ----------------------------------------------------------------

/// Apply signed speeds to the H-bridge.
///   positive → forward (IN1 HIGH, IN2 LOW)
///   negative → reverse (IN1 LOW,  IN2 HIGH)
///   zero     → coast   (IN1 LOW,  IN2 LOW,  EN 0)
void MotorController::applyOutput(int left, int right) {
    // Re-assert mode defensively in case any subsystem changed pin mux/mode.
    pinMode(PIN_MOTOR_L_IN1, OUTPUT);
    pinMode(PIN_MOTOR_L_IN2, OUTPUT);
    pinMode(PIN_MOTOR_R_IN1, OUTPUT);
    pinMode(PIN_MOTOR_R_IN2, OUTPUT);

    // Left motor
    if (left > 0) {
        motorLeftOut(left, true);
    } else if (left < 0) {
        motorLeftOut(-left, false);
    } else {
        digitalWrite(PIN_MOTOR_L_IN1, LOW);
        digitalWrite(PIN_MOTOR_L_IN2, LOW);
        ledcWrite(LEDC_CH_LEFT, 0);
    }

    // Right motor
    if (right > 0) {
        motorRightOut(right, true);
    } else if (right < 0) {
        motorRightOut(-right, false);
    } else {
        digitalWrite(PIN_MOTOR_R_IN1, LOW);
        digitalWrite(PIN_MOTOR_R_IN2, LOW);
        ledcWrite(LEDC_CH_RIGHT, 0);
    }

    unsigned long now = millis();
    if ((left != _lastLoggedLeft || right != _lastLoggedRight) &&
        (now - _lastOutputLog >= 100)) {
        Logger::debugf(TAG, "Applied L=%d R=%d (ENA=%u ENB=%u IN1=%d IN2=%d IN3=%d IN4=%d)",
                       left, right,
                       ledcRead(LEDC_CH_LEFT), ledcRead(LEDC_CH_RIGHT),
                       digitalRead(PIN_MOTOR_L_IN1), digitalRead(PIN_MOTOR_L_IN2),
                       digitalRead(PIN_MOTOR_R_IN1), digitalRead(PIN_MOTOR_R_IN2));
        _lastLoggedLeft = left;
        _lastLoggedRight = right;
        _lastOutputLog = now;
    }
}

/// Force-safe stop: direction LOW + PWM 0 on both channels.
void MotorController::stopOutputsLow() {
    digitalWrite(PIN_MOTOR_L_IN1, LOW);
    digitalWrite(PIN_MOTOR_L_IN2, LOW);
    digitalWrite(PIN_MOTOR_R_IN1, LOW);
    digitalWrite(PIN_MOTOR_R_IN2, LOW);
    ledcWrite(LEDC_CH_LEFT, 0);
    ledcWrite(LEDC_CH_RIGHT, 0);
}

/// Move one step closer to target without exceeding the ramp step size.
int MotorController::ramp(int current, int target, int step) {
    if (current < target) return min(current + step, target);
    if (current > target) return max(current - step, target);
    return current;
}
