# communication/

## WiFiManager

Handles connection to the configured SSID with automatic reconnection. Blocking on initial connect (up to 15 s), then non-blocking background retries.

The system operates without WiFi — sensors, joystick control, and fall detection all work offline. WiFi is only needed for MQTT telemetry and remote commands.

## MQTTClient

Wraps PubSubClient with:
- **Last Will & Testament (LWT):** Broker publishes `{"status":"offline"}` to `wheelchair/001/status` if the ESP32 disconnects unexpectedly.
- **Exponential backoff:** Reconnect attempts start at 1 s, double up to 30 s max.
- **Heartbeat:** Publishes uptime to `wheelchair/001/heartbeat` every 10 s.
- **Buffer:** 1024 bytes TX/RX (default PubSubClient is 256, which is too small for our JSON payloads).

### QoS limitation

PubSubClient only supports QoS 0 for publishing and QoS 0/1 for subscribing. Safety-critical topics (fall alerts, E-stop) would benefit from QoS 2 delivery guarantees. For production, consider switching to `esp-mqtt` (ESP-IDF native client) or `AsyncMqttClient`.

### Topic layout

See `config.h` for the full topic tree. All topics are prefixed with `wheelchair/<DEVICE_ID>/`.
