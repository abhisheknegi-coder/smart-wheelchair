#include "FallDetector.h"
#include "../utils/Logger.h"

static const char* TAG = "FALL";

void FallDetector::init() {
    _state    = FALL_NORMAL;
    _fallFlag = false;
    Logger::info(TAG, "Fall detector armed");
}

/// Feed current IMU magnitudes every IMU cycle.
/// The state machine advances or resets based on thresholds defined in config.h.
///
/// How the system recovers from a fall event:
///   1. CONFIRMED triggers motors off + alert.
///   2. After alert is published, state moves to RECOVERY (10 s cooldown).
///   3. After cooldown, returns to NORMAL and re-arms.
///   The cooldown prevents repeated false alerts from lingering vibration
///   after the wheelchair tips over.
void FallDetector::update(float accelMagG, float gyroMagDPS) {
    unsigned long now = millis();

    switch (_state) {

    case FALL_NORMAL:
        // Phase 1: Detect free-fall (momentary weightlessness before impact)
        if (accelMagG < FALL_FREEFALL_G) {
            _freefallStart = now;
            _state = FALL_SUSPECTED;
            Logger::debug(TAG, "Free-fall suspected");
        }
        break;

    case FALL_SUSPECTED:
        // Still in free-fall?
        if (accelMagG >= FALL_FREEFALL_G) {
            // Free-fall ended — check if it lasted long enough
            if ((now - _freefallStart) < FALL_FREEFALL_MS) {
                // Too short — probably just a bump
                _state = FALL_NORMAL;
                break;
            }
        }

        // Phase 2: Look for impact spike following the free-fall
        if (accelMagG > FALL_IMPACT_G && gyroMagDPS > FALL_GYRO_DPS) {
            if ((now - _freefallStart) <= FALL_IMPACT_WINDOW_MS) {
                _impactTime         = now;
                lastImpactAccelG    = accelMagG;
                lastImpactGyroDPS   = gyroMagDPS;
                _state              = FALL_CONFIRMED;
                _fallFlag           = true;
                Logger::warn(TAG, "*** FALL CONFIRMED ***");
            }
        }

        // Timeout: if no impact within the window, reset
        if ((now - _freefallStart) > FALL_IMPACT_WINDOW_MS) {
            _state = FALL_NORMAL;
        }
        break;

    case FALL_CONFIRMED:
        // Held briefly for the main loop to read _fallFlag and take action.
        // Transition to ALERT_SENT happens externally via clearFall() after
        // the alert has been published.
        break;

    case FALL_ALERT_SENT:
        _recoveryStart = now;
        _state = FALL_RECOVERY;
        Logger::info(TAG, "Entering 10 s recovery cooldown");
        break;

    case FALL_RECOVERY:
        if ((now - _recoveryStart) >= FALL_RECOVERY_MS) {
            _state    = FALL_NORMAL;
            _fallFlag = false;
            Logger::info(TAG, "Recovery complete — detector re-armed");
        }
        break;
    }
}

bool FallDetector::isFallDetected() const { return _fallFlag; }

/// Call after the alert has been published to advance into recovery.
void FallDetector::clearFall() {
    if (_state == FALL_CONFIRMED) {
        _state = FALL_ALERT_SENT;
    }
}

FallState FallDetector::getState() const { return _state; }

const char* FallDetector::stateStr() const {
    switch (_state) {
        case FALL_NORMAL:     return "NORMAL";
        case FALL_SUSPECTED:  return "SUSPECTED";
        case FALL_CONFIRMED:  return "CONFIRMED";
        case FALL_ALERT_SENT: return "ALERT_SENT";
        case FALL_RECOVERY:   return "RECOVERY";
        default:              return "UNKNOWN";
    }
}
