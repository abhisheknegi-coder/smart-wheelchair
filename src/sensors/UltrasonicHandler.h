#ifndef ULTRASONIC_HANDLER_H
#define ULTRASONIC_HANDLER_H

#include "../config.h"

struct UltrasonicData {
    float distance;  // cm (forward-facing)
    bool  valid;
};

/// Manages a single forward-facing HC-SR04 sensor with median filtering.
///
/// Why median filter instead of averaging?
///   HC-SR04 occasionally produces large outliers (echo from wrong surface,
///   multi-path reflections).  Median rejects single outliers completely,
///   while an average would shift the result toward the bad reading.
///   For obstacle avoidance, rejecting outliers beats a slightly smoother mean.
class UltrasonicHandler {
public:
    bool           init();
    bool           update();                 // Read sensor with median filtering
    UltrasonicData getData() const;

private:
    uint8_t _trigPin;
    uint8_t _echoPin;
    float   _readings[USS_MEDIAN_SAMPLES];
    uint8_t _idx;
    UltrasonicData _data{};
    bool _initialized = false;

    float readSingle();
    static float medianOf3(float a, float b, float c);
};

#endif // ULTRASONIC_HANDLER_H
