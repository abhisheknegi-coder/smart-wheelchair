# actuators/

## MotorController

Drives two DC motors through one L298N dual H-bridge module.

### Control model

Speeds are signed integers (−255 to +255):

- Positive → forward
- Negative → reverse
- Zero → coast (both inputs LOW)

Emergency stop applies **short braking** (both inputs HIGH), which locks the motor shafts immediately.

### Ramping

Speed changes are rate-limited to `MOTOR_RAMP_STEP` per `MOTOR_RAMP_MS` cycle. This prevents sudden acceleration from jerking the chair and potentially triggering the fall detector.

### Input priority (highest to lowest)

1. Hardware E-Stop button (GPIO 33 interrupt)
2. MQTT `estop` command
3. Fall detection trigger
4. Physical joystick (arcade-drive mapping)
5. MQTT `motor` command

The joystick overrides MQTT motor commands for `MOTOR_JOY_OVERRIDE_MS` (2 s) after the last stick movement.

### PWM

1 kHz PWM is used for stable low-speed behavior with the L298N + 150 RPM BO motors. Eight-bit resolution gives 256 speed steps, which is more than enough for a wheelchair.
