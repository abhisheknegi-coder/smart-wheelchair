# sensors/

Hardware abstraction for all input devices. Each sensor has a consistent interface:

| Method | Purpose |
|--------|---------|
| `init()` | Configure pins/peripherals. Returns `false` on failure. |
| `update()` | Read new data. Non-blocking (except ultrasonic pulse timing). |
| `getData()` | Return the latest reading as a typed struct. |

## Modules

### MPU6050Handler
6-axis IMU over I2C. Reads raw accel/gyro, applies calibration offsets, computes pitch and roll with a complementary filter. Falls back gracefully when the sensor isn't detected — the rest of the system keeps running, but fall detection is disabled.

### GPSHandler
Parses NMEA via Serial2 + TinyGPS++. Call `update()` every loop iteration because GPS bytes arrive continuously. The `getData()` snapshot is refreshed when a complete sentence is decoded.

### UltrasonicHandler
Single forward-facing HC-SR04 sensor with median-of-3 filtering. Each read blocks for up to 30 ms (pulse timeout). The median filter rejects occasional outliers from multi-path reflections.

### BatteryMonitor
Reads GPIO 36 ADC through a voltage divider (100 kΩ / 15 kΩ). Averages 16 samples per reading to combat ESP32 ADC noise. Maps 20–24 V to 0–100 %.

### JoystickHandler
Two analog axes + a digital button. A ±200 deadzone around centre (2048) eliminates drift from potentiometer tolerance. Output is centred: −2048 to +2047.
