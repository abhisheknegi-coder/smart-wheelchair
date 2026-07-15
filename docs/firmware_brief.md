# Firmware Brief

## What It Actually Does
The ESP32 firmware is a hard-real-time, non-blocking monitoring and control system for a smart wheelchair. It continuously samples sensor data (IMU, GPS, Ultrasonic, Joystick, Battery), applies a strict hierarchy of safety rules (fall detection, obstacle gating, slope speed limiting, and battery cutoffs), and drives dual motors via an L298N controller. It serves as an MQTT client over Wi-Fi, publishing telemetry and accepting remote control commands while maintaining ultimate safety authority on the edge device.

## Presentation-Worthy Highlights
- **Strictly Non-Blocking Main Loop:** Uses `millis()` gating and watchdog timers (`esp_task_wdt`) to ensure a target loop time of < 50ms, guaranteeing motor responsiveness.
- **Deterministic Command Arbitration:** Motor commands follow a hard priority tree: Hardware E-Stop > MQTT E-Stop > Fall Detection > Physical Joystick > MQTT Remote Control.
- **Kinematic Slope Limiting:** Uses IMU pitch data to calculate a `cosf(pitch)` speed multiplier, automatically reducing maximum velocity on inclines.
- **Fail-Safe Motor Timeout:** If the MQTT broker connection drops or a remote control command stream stutters for > 500ms, the motors are forced to zero.
- **Hardware-Interrupt E-Stop:** A physical panic button triggers an ISR (`estopISR`), bypassing the main logic loop to immediately flag a halt.

## Critical Flow
1. **Interrupt Check:** Handle hardware emergency stop flag.
2. **Sensor Polling (Gated):** Read IMU (4Hz), GPS (1Hz), Ultrasonic (4Hz), Battery (0.2Hz), Joystick (10Hz).
3. **Safety State Machine:** Evaluate fall detector phases (Free-fall → Impact), verify battery voltage, and check broker heartbeat.
4. **Command Arbitration:** Decide which input source (E-Stop, Joystick, MQTT) currently controls the motors.
5. **Actuator Update:** Ramp motor PWM signals toward the target speed (to prevent current spikes) and apply to L298N pins.
6. **Network Publish:** Push valid sensor payloads out to Mosquitto MQTT broker.

## Important Logic Decisions
- **Fail-Open Obstacle Logic:** If the ultrasonic sensor yields an invalid reading, it fails open (does not block motion) to prevent the wheelchair from permanently locking up due to a sensor glitch.
- **Unidirectional Obstacle Blocking:** Proximity alerts (`< 50cm`) only block *forward* commands. The user or caregiver is explicitly allowed to pivot or reverse out of trouble.
- **Fall State Machine:** To prevent false positives, falls require a `FREEFALL` state (duration under low G) immediately followed by an `IMPACT` state (high G + high Gyro DPS) within a precise time window.
- **E-Stop Dead-Period:** After an emergency stop is cleared, motor commands are ignored for a 1-second cooldown period, preventing accidental lurches.
- **Separation of Power Monitoring:** The code explicitly tracks the ESP32's 18650 cell logic power via an ADC voltage divider but purposefully ignores the motor pack to isolate logic from high-current motor noise.

## Demo Talking Points
- **The E-Stop Chain:** Press the hardware button and show how it overrides a live MQTT remote control command instantly.
- **The Fall Detector Sequence:** Tilt the board to trigger free-fall, tap it to trigger impact, and show how the firmware cuts the motors and pushes a critical MQTT alert.
- **Dynamic Speed Limiting:** Show how altering the pitch of the IMU dynamically reduces the `effective_max_speed` published over MQTT.
- **Obstacle Intervention:** Move a hand in front of the ultrasonic sensor while sending a forward command to show the motors refuse to spin, but demonstrate that reverse still works.

## Likely Viva Questions
1. **"Why use a non-blocking loop instead of RTOS tasks or delays?"** 
   *Answer:* To ensure deterministic execution. Delays would block critical safety checks (like the 500ms MQTT timeout or E-Stop ISR handling).
2. **"How do you prevent a 'runaway' wheelchair if the Wi-Fi drops while the caregiver is holding the remote joystick forward?"** 
   *Answer:* The `processMotorControl` enforces a 500ms timeout (`MQTT_MOTOR_CMD_TIMEOUT_MS`); if no fresh command arrives, motors stop.
3. **"How does the fall detection algorithm differentiate between a fall and simply driving over a bump?"** 
   *Answer:* It requires a confirmed period of low-G free-fall *before* the high-G impact, which a simple bump does not produce.
4. **"Why does the ultrasonic sensor only block forward movement?"**
   *Answer:* To allow escape. If it blocked all movement, the user could become permanently trapped facing a wall.
5. **"What happens if the internal loop hangs?"**
   *Answer:* The hardware Watchdog Timer (`esp_task_wdt`) is configured to panic and hard-reset the ESP32 after 10 seconds.

## Possible Risks / Weak Spots
- **Blind Spots:** There is only one forward-facing ultrasonic sensor, leaving the sides and rear blind to obstacles.
- **Unmonitored Motor Battery:** The firmware only monitors the ESP32 logic battery. If the L298N motor battery dies, the UI will still report healthy power, but the chair won't move.
- **No Odometry:** Without wheel encoders, speed is derived solely from GPS, which is useless indoors or at very low speeds.

## Suggested 60-Second Explanation
"This firmware is the central nervous system of the wheelchair. Its main job isn't just to make the motors spin, but to act as an un-bypassable safety gate. It runs a strictly non-blocking loop at under 50 milliseconds. Every cycle, it evaluates physical inputs, reads sensors, and checks an aggressive safety hierarchy. If the hardware panic button is pressed, the battery is critically low, an obstacle is too close, or the IMU state-machine confirms a fall, it cuts the motors—even if the physical joystick or network is screaming to go forward. If the network drops during remote control, a 500ms safety timeout halts the chair. It ensures that no matter what the mobile app does, the physical chair defaults to a safe state."
