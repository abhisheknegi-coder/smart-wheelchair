#ifndef JOYSTICK_HANDLER_H
#define JOYSTICK_HANDLER_H

#include "../config.h"

struct JoystickData {
    int  rawX, rawY;       // Raw ADC 0–4095
    int  x, y;             // Centred + deadzone applied (signed around calibrated centre)
    bool button;           // Current debounced button state (true = pressed)
    bool buttonPressed;    // Single-pulse: true only on the cycle button went down
    bool buttonReleased;   // Single-pulse: true only on the cycle button went up
    bool active;           // True when stick is outside the deadzone
    bool valid;
    bool sosTriggered;     // True when SOS hold detected (single pulse, cleared after publish)
    uint16_t sosHoldMs;    // Current hold duration in ms (for progress feedback)
};

/// Reads an analog joystick module.
///
/// Deadzone: a ±200 band around centre (2048) is mapped to 0.
/// This prevents motor drift from joystick potentiometer imperfections —
/// without it, a tiny offset would cause the wheelchair to creep slowly.
///
/// SOS: Holding the joystick button for 3 seconds triggers an SOS alert.
/// The hold time is tracked and exposed for potential UI feedback.
class JoystickHandler {
public:
    bool         init();
    bool         update();
    JoystickData getData() const;
    bool         isActive() const;
    bool         isSosTriggered() const;
    void         clearSos();  // Call after SOS has been published

private:
    JoystickData _data{};
    bool _initialized = false;
    bool _available = true;
    int  _centerX = JOY_CENTER;
    int  _centerY = JOY_CENTER;
    uint8_t _activeStreak = 0;
    uint8_t _inactiveStreak = 0;
    
    // Proper debounce state machine
    bool _lastRawButtonState = true;   // HIGH = not pressed (INPUT_PULLUP)
    bool _stableButtonState = true;    // Debounced stable state
    unsigned long _lastDebounceTime = 0;
    
    // SOS hold detection (3-second hold)
    unsigned long _buttonPressStartTime = 0;  // When button was first pressed
    bool _sosAlreadySent = false;             // Prevent multiple SOS per hold
    bool _sosPending = false;                 // SOS waiting to be published

    static int applyDeadzone(int raw, int centre);
};

#endif // JOYSTICK_HANDLER_H
