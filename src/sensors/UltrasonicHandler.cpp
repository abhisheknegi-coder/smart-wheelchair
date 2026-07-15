#include "UltrasonicHandler.h"
#include "../utils/Logger.h"

static const char* TAG = "USS";

bool UltrasonicHandler::init() {
    _trigPin = PIN_USS_TRIG;
    _echoPin = PIN_USS_ECHO;
    _idx = 0;
    for (int i = 0; i < USS_MEDIAN_SAMPLES; i++) {
        _readings[i] = 0;
    }

    pinMode(_trigPin, OUTPUT);
    pinMode(_echoPin, INPUT);
    digitalWrite(_trigPin, LOW);

    _initialized = true;
    Logger::info(TAG, "HC-SR04 initialised (forward-facing)");
    return true;
}

/// Reads the sensor and updates the median-filtered distance.
/// Each read blocks for up to USS_TIMEOUT_US (30 ms).
bool UltrasonicHandler::update() {
    if (!_initialized) return false;

    _readings[_idx] = readSingle();
    _idx = (_idx + 1) % USS_MEDIAN_SAMPLES;

    _data.distance = medianOf3(_readings[0], _readings[1], _readings[2]);
    _data.valid = true;
    return true;
}

UltrasonicData UltrasonicHandler::getData() const { return _data; }

/// Trigger the sensor and measure the echo pulse width.
/// Returns distance in cm, clamped to [USS_MIN_CM, USS_MAX_CM].
float UltrasonicHandler::readSingle() {
    // 10 µs trigger pulse per HC-SR04 datasheet
    digitalWrite(_trigPin, LOW);
    delayMicroseconds(2);
    digitalWrite(_trigPin, HIGH);
    delayMicroseconds(10);
    digitalWrite(_trigPin, LOW);

    unsigned long duration = pulseIn(_echoPin, HIGH, USS_TIMEOUT_US);

    if (duration == 0) {
        return USS_MAX_CM;  // No echo → treat as "nothing in range"
    }

    // Speed of sound ≈ 343 m/s → 0.0343 cm/µs.  Round-trip → divide by 2.
    float cm = duration * 0.0343f / 2.0f;
    return constrain(cm, USS_MIN_CM, USS_MAX_CM);
}

/// Fast median of exactly three values (no sorting needed).
float UltrasonicHandler::medianOf3(float a, float b, float c) {
    if (a > b) { float t = a; a = b; b = t; }
    if (b > c) { float t = b; b = c; c = t; }
    if (a > b) { float t = a; a = b; b = t; }
    return b;
}
