# ESP32 Wheelchair Monitoring System

Real-time safety monitoring firmware for an electric wheelchair. Handles fall detection, obstacle avoidance, GPS tracking, motor control, and remote telemetry over MQTT.

## Hardware

| Component | Qty | Interface | Purpose |
|-----------|-----|-----------|---------|
| ESP32 DevKit V1 | 1 | — | Microcontroller |
| MPU6050 | 1 | I2C | Fall detection (accel + gyro) |
| Neo-6M GPS | 1 | UART2 | Location / speed |
| HC-SR04 Ultrasonic | 1 | GPIO | Forward obstacle detection |
| Analog Joystick | 1 | ADC | Manual control |
| L298N Motor Driver | 1 | PWM+GPIO | Dual DC motors |
| 150 RPM BO Motor | 2 | via L298N | Single shaft DC motors |
| 18650 Li-Ion Cell | 1 | ADC divider | ESP32 power (3.7V, monitored) |
| 18650 Li-Ion Cell | 2 | via L298N | Motor power (7.4V series, unmonitored) |
| E-Stop Button | 1 | GPIO IRQ | Physical kill switch |

## Wiring

```
                          ┌─────────────┐
                     3V3──┤VCC    ESP32 ├──5V (USB/Buck)
                     GND──┤GND          │
                          │             │
  MPU6050 SDA ────────────┤GPIO 21  I2C │
  MPU6050 SCL ────────────┤GPIO 22      │
                          │             │
  GPS TX ─────────────────┤GPIO 16  RX2 │
  GPS RX ─────────────────┤GPIO 17  TX2 │
                          │             │
  Ultrasonic TRIG ────────┤GPIO 5       │
  Ultrasonic ECHO ────────┤GPIO 18      │
                          │             │
  Joystick VRx  ──────────┤GPIO 34  ADC │
  Joystick VRy  ──────────┤GPIO 35  ADC │
  Joystick SW ────────────┤GPIO 2       │
                          │             │
  L298N ENA (Motor L) ────┤GPIO 25  PWM │
  L298N IN1 (Motor L) ────┤GPIO 26      │
  L298N IN2 (Motor L) ────┤GPIO 27      │
  L298N ENB (Motor R) ────┤GPIO 14  PWM │
  L298N IN3 (Motor R) ────┤GPIO 12  **  │
  L298N IN4 (Motor R) ────┤GPIO 13      │
                          │             │
  Battery divider ────────┤GPIO 36  VP  │
  E-Stop button ──────────┤GPIO 33      │
                          └─────────────┘

 ** GPIO 12 is a strapping pin — must be LOW at boot.
    If boot fails, add a 10kΩ pull-down on GPIO 12 (L298N IN3).
```

**L298N control + motor mapping:**
```
ESP32 GPIO25 -> ENA    ESP32 GPIO14 -> ENB
ESP32 GPIO26 -> IN1    ESP32 GPIO12 -> IN3
ESP32 GPIO27 -> IN2    ESP32 GPIO13 -> IN4

L298N OUT1/OUT2 -> Left 150 RPM BO motor
L298N OUT3/OUT4 -> Right 150 RPM BO motor
```

**If using separate battery packs (current config: one for motors, one for ESP32/sensors):**
```
MUST share ground:
  Motor battery (-) = L298N GND = ESP32 GND = sensor GND

DO NOT tie battery positives together unless you intentionally designed for it.

Current setup:
  - ESP32 power:  1× 18650 Li-Ion (3.7V) → GPIO 36 ADC monitors this
  - Motor power:  2× 18650 Li-Ion in SERIES (7.4V) → L298N 12V input
```

**Voltage divider (ESP32 battery monitoring):**
```
Single 18650 cell (4.2V max):
  Use small divider since 4.2V > 3.3V ADC max
  
  4.2V ──[10kΩ]──┬──[33kΩ]── GND
                 │
              GPIO 36  (≈ 3.22V at full charge)
```

## Building

Prerequisites: [PlatformIO CLI](https://docs.platformio.org/en/latest/core/installation.html) or the VS Code extension.

```bash
# Build
pio run

# Upload to ESP32
pio run -t upload

# Serial monitor
pio device monitor
```

## Configuration

All tuneable parameters live in [src/config.h](src/config.h).

Key settings to change before first flash:
- `WIFI_SSID` / `WIFI_PASSWORD` — your WiFi credentials
- `MQTT_BROKER` — IP of your Mosquitto host (run `hostname -I` to find it)

## MQTT

### Broker setup (Docker)

```bash
docker run -d --name mosquitto \
  -p 1883:1883 \
  eclipse-mosquitto
```

### Subscribe to all wheelchair topics

```bash
mosquitto_sub -h localhost -t "wheelchair/001/#" -v
```

### Send motor command

```bash
mosquitto_pub -h localhost -t "wheelchair/001/control/motor" \
  -m '{"command":"move","left_speed":120,"right_speed":120}'
```

### Send emergency stop

```bash
mosquitto_pub -h localhost -t "wheelchair/001/control/estop" \
  -m '{"command":"estop","source":"app_caregiver"}'
```

### Clear emergency stop

```bash
mosquitto_pub -h localhost -t "wheelchair/001/control/estop" \
  -m '{"command":"clear"}'
```

### Update max speed

```bash
mosquitto_pub -h localhost -t "wheelchair/001/control/config" \
  -m '{"max_speed":150}'
```

## Serial Commands

Connect at 115200 baud. Available commands:

| Command | Description |
|---------|-------------|
| `test imu` | Print 100 IMU readings |
| `test gps` | Print 50 NMEA sentences + parsed position |
| `test ultrasonic` | Print 20 distance readings from all 3 sensors |
| `test joystick` | Stream joystick values for 30 seconds |
| `test motors` | Run forward/reverse/turn sequence |
| `test fall` | Simulate a fall event |
| `test mqtt` | Check WiFi + MQTT status, send test message |
| `calibrate imu` | Run MPU6050 offset calibration (keep still) |
| `set speed <0-255>` | Change global max motor speed |
| `estop` | Trigger software emergency stop |
| `reset` | Clear E-stop and reboot ESP32 |
| `info` | Print full system status |

### Expected `info` output

```
=== System Status ===
Firmware:    1.0.0
Uptime:      42 s
IMU:         OK
GPS fix:     YES  (sats=7)
Ultrasonic:  L=120 C=85 R=150 cm
Battery:     3.9 V  85%  OK       ← ESP32 cell (motor battery unmonitored)
Joystick:    X=2048 Y=2060 btn=0 active=0
Motor:       L=0 R=0  max=200  estop=0
Fall:        NORMAL
WiFi:        OK  192.168.1.42  -54 dBm
MQTT:        OK
```

## Testing Procedure

1. **Power on** — Watch serial output for successful init of all modules.
2. **IMU** — `test imu`. Values should be near 0/0/9.81 at rest.
3. **GPS** — `test gps` outdoors. Wait up to 2 min for fix.
4. **Ultrasonics** — `test ultrasonic`. Wave hand in front of each sensor.
5. **Joystick** — `test joystick`. Move stick to all corners, press button.
6. **Motors** — `test motors`. Verify forward/reverse/turn directions.
7. **Fall** — `test fall`. Confirm E-stop triggers and alert publishes.
8. **MQTT** — `test mqtt`. Then `mosquitto_sub -t "wheelchair/001/#" -v` on host.
9. **E-Stop** — Press hardware button. Verify motors halt within 50 ms.
10. **Endurance** — Leave running 30 minutes. Serial should show no crashes.

## Troubleshooting

| Symptom | Likely Cause | Fix |
|---------|-------------|-----|
| Boot loop | GPIO 12 held HIGH | Add 10 kΩ pull-down on GPIO 12 |
| `MPU6050 not found` | I2C wiring | Check SDA/SCL, try `i2cdetect` |
| GPS never gets fix | Antenna blocked | Move outdoors, check antenna connection |
| Ultrasonic reads max | Echo pin wrong | Verify ECHO wires (GPIO 4, 18, 15) |
| MQTT won't connect | Wrong broker IP | Run `hostname -I`, update config.h |
| Motors spin wrong direction | IN1/IN2 swapped | Swap the two wires on that motor |
| One motor runs without command | Joystick drift/floating ADC or missing common GND | Keep common GND across split supplies; verify joystick center/connection |
| ADC reads 0 for battery | Divider disconnected | Check R1(10k)/R2(33k) solder joints |
| Watchdog resets | Loop > 10 s | Check ultrasonic timeouts, I2C bus hung |

## Architecture

```
src/
├── main.cpp                   Entry point, loop, serial CLI
├── config.h                   All pin/timing/threshold constants
├── sensors/
│   ├── MPU6050Handler         IMU (accel + gyro + orientation)
│   ├── GPSHandler             NMEA parsing via TinyGPS++
│   ├── UltrasonicHandler      3× HC-SR04 with median filter
│   ├── BatteryMonitor         ADC → voltage → percentage
│   └── JoystickHandler        Analog stick with deadzone
├── actuators/
│   └── MotorController        L298N PWM + ramping + arcade drive
├── safety/
│   └── FallDetector           State machine: freefall → impact → alert
├── communication/
│   ├── WiFiManager            Auto-reconnecting WiFi
│   └── MQTTClient             PubSubClient wrapper + LWT + heartbeat
└── utils/
    └── Logger                 Level-filtered serial output
```

## Future Work

- ML-based fall detection (replace threshold state machine)
- OTA firmware updates
- Web/App dashboard for caregiver
- Flash-based event logging for post-incident analysis

## License

Internal project — not for redistribution.
