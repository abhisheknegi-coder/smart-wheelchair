## Prerequisites

- Mosquitto broker with WebSocket listener (see below)

## Mosquitto WebSocket Setup

Your Docker Mosquitto currently only listens on port 1883 (plain MQTT). Browsers need WebSocket (port 9001). Create a config file:

```conf
# mosquitto.conf
listener 1883
protocol mqtt

listener 9001
protocol websockets

allow_anonymous true
```

Then recreate the container with that config mounted:

```bash
docker stop mosquitto && docker rm mosquitto

docker run -d --name mosquitto \
  -p 1883:1883 -p 9001:9001 \
  -v $(pwd)/mosquitto.conf:/mosquitto/config/mosquitto.conf \
  eclipse-mosquitto
```

Verify WebSocket works:

```bash
# From inside the container
docker exec -it mosquitto sh -c "mosquitto_pub -h localhost -t test -m hello"

# From host (needs mosquitto-clients)
mosquitto_sub -h localhost -t 'wheelchair/001/#' -v
```

## Quick Start

```bash
cd visualizer
npm install
npm run dev
```

Opens at http://localhost:5173.

## Configuration

Edit `.env` to point at your broker:

```
VITE_MQTT_HOST=localhost
VITE_MQTT_PORT=9001
```

Or override on the command line:

```bash
VITE_MQTT_HOST=192.168.1.100 npm run dev
```

## What It Shows

### IMU Panel

| Element | Description |
|---------|-------------|
| 3D cube | Rotates matching wheelchair pitch (tilt forward/back) and roll (tilt left/right) |
| Accel bars | X/Y/Z acceleration in m/s² — bidirectional from center |
| Gyro bars | X/Y/Z angular velocity in °/s — same visual treatment |
| Live trace | Rolling chart of acceleration magnitude (√(ax²+ay²+az²)), hovers near 9.81 at rest |

### Ultrasonic Panel

| Element | Description |
|---------|-------------|
| Distance bar | Horizontal track with colour-coded zones |
| Big number | Current distance with glow matching zone colour |
| Zone label | CLEAR (>50 cm), CAUTION (30–50 cm), STOP (<30 cm) |

## MQTT Topics

Subscribes to:

| Topic | Rate | Content |
|-------|------|---------|
| `wheelchair/001/sensors/imu` | 10 Hz | `{accel:{x,y,z}, gyro:{x,y,z}, pitch, roll}` |
| `wheelchair/001/sensors/ultrasonic` | 5 Hz | `{distance}` |
