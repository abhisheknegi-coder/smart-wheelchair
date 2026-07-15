#ifndef FALL_DETECTOR_H
#define FALL_DETECTOR_H

#include "../config.h"

/// State machine for wheelchair fall detection.
///
/// Detection sequence:
///   1. NORMAL        — continuously monitoring
///   2. SUSPECTED     — free-fall detected (accel < 0.3 g for ≥ 200 ms)
///   3. CONFIRMED     — impact follows free-fall (accel > 2.4 g + gyro > 240 °/s)
///   4. ALERT_SENT    — alert published, waiting for recovery period
///   5. RECOVERY      — 10 s cooldown before re-arming
///
/// Design: false positives are acceptable; false negatives are NOT.
/// Thresholds are intentionally conservative — better to trigger once too
/// often than to miss a real fall.
enum FallState : uint8_t {
    FALL_NORMAL,
    FALL_SUSPECTED,
    FALL_CONFIRMED,
    FALL_ALERT_SENT,
    FALL_RECOVERY
};

class FallDetector {
public:
    void      init();
    void      update(float accelMagG, float gyroMagDPS);
    bool      isFallDetected() const;
    void      clearFall();
    FallState getState() const;
    const char* stateStr() const;

    // Snapshot values at detection time (for alert payload)
    float lastImpactAccelG  = 0;
    float lastImpactGyroDPS = 0;

private:
    FallState     _state         = FALL_NORMAL;
    unsigned long _freefallStart = 0;
    unsigned long _impactTime    = 0;
    unsigned long _recoveryStart = 0;
    bool          _fallFlag      = false;
};

#endif // FALL_DETECTOR_H
