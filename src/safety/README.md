# safety/

## FallDetector

State-machine-based fall detection using accelerometer and gyroscope data from the MPU6050.

### Detection sequence

```
NORMAL ──▶ SUSPECTED ──▶ CONFIRMED ──▶ ALERT_SENT ──▶ RECOVERY ──▶ NORMAL
             │                                            │
             └── too short / no impact ──▶ NORMAL        └── 10 s cooldown
```

1. **Free-fall phase:** Total acceleration drops below 0.3 g for at least 200 ms. This happens when the wheelchair tips — occupant momentarily experiences near-weightlessness.
2. **Impact phase:** Within 1 s of free-fall, acceleration spikes above 2.4 g while angular velocity exceeds 240 °/s. This distinguishes a real impact from a bump or vibration.
3. **Confirmation:** The main loop reads `isFallDetected()`, triggers E-stop, and publishes an MQTT alert.
4. **Recovery:** 10 s cooldown prevents repeated alerts from residual vibration after a fall.

### Design philosophy

False positives are acceptable; false negatives are not. Thresholds are conservative by design. A false alarm means the motors stop and the caregiver gets a notification — inconvenient but safe. A missed fall means nobody comes to help.

### Tuning

All thresholds live in `config.h` under the `SAFETY — FALL DETECTION` section. Adjust these empirically during testing on the actual wheelchair.
