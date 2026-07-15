#include "JoystickHandler.h"
#include "../utils/Logger.h"

static const char* TAG = "JOY";

bool JoystickHandler::init() {
    pinMode(PIN_JOY_X,  INPUT);
    pinMode(PIN_JOY_Y,  INPUT);
    pinMode(PIN_JOY_SW, INPUT_PULLUP);

    long sumX = 0;
    long sumY = 0;
    int minX = JOY_ADC_MAX;
    int minY = JOY_ADC_MAX;
    int maxX = JOY_ADC_MIN;
    int maxY = JOY_ADC_MIN;

    for (int i = 0; i < JOY_CALIB_SAMPLES; i++) {
        int rx = analogRead(PIN_JOY_X);
        int ry = analogRead(PIN_JOY_Y);
        sumX += rx;
        sumY += ry;
        minX = min(minX, rx);
        minY = min(minY, ry);
        maxX = max(maxX, rx);
        maxY = max(maxY, ry);
        delay(2);
    }

    _centerX = (int)(sumX / JOY_CALIB_SAMPLES);
    _centerY = (int)(sumY / JOY_CALIB_SAMPLES);
    int spanX = maxX - minX;
    int spanY = maxY - minY;

    _available = (spanX <= JOY_FLOATING_SPAN_MAX) && (spanY <= JOY_FLOATING_SPAN_MAX);
    _initialized = true;
    
    // Initialize debounce state
    _lastRawButtonState = digitalRead(PIN_JOY_SW);
    _stableButtonState = _lastRawButtonState;
    _lastDebounceTime = millis();
    
    // Initialize SOS state
    _buttonPressStartTime = 0;
    _sosAlreadySent = false;
    _sosPending = false;
    
    if (!_available) {
        Logger::warnf(TAG, "Joystick ADC unstable (spanX=%d spanY=%d) — joystick override disabled",
                      spanX, spanY);
    } else {
        Logger::infof(TAG, "Joystick initialised (X=%d Y=%d SW=%d centerX=%d centerY=%d)",
                      PIN_JOY_X, PIN_JOY_Y, PIN_JOY_SW, _centerX, _centerY);
    }
    return true;
}

bool JoystickHandler::update() {
    if (!_initialized) return false;

    // Clear single-pulse flags from previous cycle
    _data.sosTriggered = false;
    _data.buttonPressed = false;
    _data.buttonReleased = false;
    _data.sosHoldMs = 0;

    if (!_available) {
        _data.rawX = 0;
        _data.rawY = 0;
        _data.x = 0;
        _data.y = 0;
        _data.button = false;
        _data.active = false;
        _data.valid = false;
        return false;
    }

    // Read analog axes
    _data.rawX = analogRead(PIN_JOY_X);
    _data.rawY = analogRead(PIN_JOY_Y);

    // ══════════════════════════════════════════════════════════════════════
    // BUTTON DEBOUNCE (proper state machine)
    // ══════════════════════════════════════════════════════════════════════
    bool rawRead = digitalRead(PIN_JOY_SW);
    unsigned long now = millis();

    // Reset debounce timer on any state change
    if (rawRead != _lastRawButtonState) {
        _lastDebounceTime = now;
    }

    // Only act after signal has been stable for debounce period
    if ((now - _lastDebounceTime) > JOY_BUTTON_DEBOUNCE_MS) {
        if (rawRead != _stableButtonState) {
            _stableButtonState = rawRead;

            if (_stableButtonState == LOW) {
                // ══════════════════════════════════════════════════════════
                // BUTTON PRESS EVENT
                // ══════════════════════════════════════════════════════════
                _data.buttonPressed = true;
                _buttonPressStartTime = now;
                _sosAlreadySent = false;  // Reset for new press
                Logger::debugf(TAG, "Button PRESSED (raw X=%d Y=%d)", _data.rawX, _data.rawY);

            } else {
                // ══════════════════════════════════════════════════════════
                // BUTTON RELEASE EVENT
                // ══════════════════════════════════════════════════════════
                _data.buttonReleased = true;
                _buttonPressStartTime = 0;  // Reset hold timer
                Logger::debug(TAG, "Button RELEASED");
            }
        }
    }

    _lastRawButtonState = rawRead;
    
    // Current stable button state (LOW = pressed for INPUT_PULLUP)
    _data.button = (_stableButtonState == LOW);

    // ══════════════════════════════════════════════════════════════════════
    // SOS HOLD DETECTION (3-second continuous hold)
    // ══════════════════════════════════════════════════════════════════════
    if (_data.button && _buttonPressStartTime > 0) {
        unsigned long holdDuration = now - _buttonPressStartTime;
        
        // Clamp to uint16_t max (65535 ms ≈ 65 seconds)
        _data.sosHoldMs = (holdDuration > 65535) ? 65535 : (uint16_t)holdDuration;
        
        // Check if hold threshold reached and SOS not already sent this press
        if (holdDuration >= JOY_SOS_HOLD_MS && !_sosAlreadySent) {
            _data.sosTriggered = true;
            _sosPending = true;
            _sosAlreadySent = true;  // Prevent multiple SOS for same hold
            Logger::warnf(TAG, "SOS TRIGGERED! Button held for %lu ms", holdDuration);
        }
        
        // Log progress at 1-second intervals for debugging
        #if DEBUG_ENABLED
        if (holdDuration > 0 && holdDuration < JOY_SOS_HOLD_MS) {
            static unsigned long lastLog = 0;
            if (now - lastLog >= 1000) {
                Logger::infof(TAG, "SOS hold progress: %lu / %d ms", holdDuration, JOY_SOS_HOLD_MS);
                lastLog = now;
            }
        }
        #endif
    }

    // ══════════════════════════════════════════════════════════════════════
    // AXIS PROCESSING
    // ══════════════════════════════════════════════════════════════════════
    _data.x = applyDeadzone(_data.rawX, _centerX);
    _data.y = applyDeadzone(_data.rawY, _centerY);

    bool instantActive = (_data.x != 0 || _data.y != 0);
    if (instantActive) {
        if (_activeStreak < 255) _activeStreak++;
        _inactiveStreak = 0;
    } else {
        if (_inactiveStreak < 255) _inactiveStreak++;
        _activeStreak = 0;
    }

    if (instantActive && _activeStreak >= JOY_ACTIVE_STABLE_SAMPLES) {
        _data.active = true;
    } else if (!instantActive && _inactiveStreak >= JOY_ACTIVE_STABLE_SAMPLES) {
        _data.active = false;
    }

    _data.valid = true;
    return true;
}

JoystickData JoystickHandler::getData()   const { return _data; }
bool         JoystickHandler::isActive()  const { return _data.active; }
bool         JoystickHandler::isSosTriggered() const { return _sosPending; }

void JoystickHandler::clearSos() {
    _sosPending = false;
    _data.sosTriggered = false;
}

/// Centre the raw ADC value around 0, then zero out anything within the deadzone.
int JoystickHandler::applyDeadzone(int raw, int centre) {
    int centred = raw - centre;
    if (abs(centred) < JOY_DEADZONE) return 0;
    return centred;
}
