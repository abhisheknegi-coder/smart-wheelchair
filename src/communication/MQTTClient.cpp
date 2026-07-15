#include "MQTTClient.h"
#include "../utils/Logger.h"

static const char* TAG = "MQTT";

static const char* mqttStateStr(int state) {
    switch (state) {
        case MQTT_CONNECTION_TIMEOUT:     return "MQTT_CONNECTION_TIMEOUT";
        case MQTT_CONNECTION_LOST:        return "MQTT_CONNECTION_LOST";
        case MQTT_CONNECT_FAILED:         return "MQTT_CONNECT_FAILED";
        case MQTT_DISCONNECTED:           return "MQTT_DISCONNECTED";
        case MQTT_CONNECTED:              return "MQTT_CONNECTED";
        case MQTT_CONNECT_BAD_PROTOCOL:   return "MQTT_CONNECT_BAD_PROTOCOL";
        case MQTT_CONNECT_BAD_CLIENT_ID:  return "MQTT_CONNECT_BAD_CLIENT_ID";
        case MQTT_CONNECT_UNAVAILABLE:    return "MQTT_CONNECT_UNAVAILABLE";
        case MQTT_CONNECT_BAD_CREDENTIALS:return "MQTT_CONNECT_BAD_CREDENTIALS";
        case MQTT_CONNECT_UNAUTHORIZED:   return "MQTT_CONNECT_UNAUTHORIZED";
        default:                          return "MQTT_UNKNOWN_STATE";
    }
}

bool WheelchairMQTT::init(std::function<void(char*, uint8_t*, unsigned int)> callback) {
    _userCb = callback;

    _mqtt.setClient(_tcp);
    _mqtt.setServer(MQTT_BROKER, MQTT_PORT);
    if (!_mqtt.setBufferSize(MQTT_BUFFER_SIZE)) {
        Logger::warnf(TAG, "Failed to set MQTT buffer size to %u", MQTT_BUFFER_SIZE);
    }
    _mqtt.setKeepAlive(15);

    // PubSubClient callback wrapper
    _mqtt.setCallback([this](char* topic, uint8_t* payload, unsigned int len) {
        if (_userCb) _userCb(topic, payload, len);
    });

    Logger::infof(TAG, "Broker: %s:%d", MQTT_BROKER, MQTT_PORT);
    return reconnect();
}

void WheelchairMQTT::update() {
    if (!_mqtt.connected()) {
        _connected = false;
        unsigned long now = millis();
        if ((now - _lastReconnect) >= _reconnectDelay) {
            _lastReconnect = now;
            if (reconnect()) {
                _reconnectDelay = MQTT_RECONNECT_MIN;
            } else {
                // Exponential backoff
                _reconnectDelay = min(_reconnectDelay * 2, (unsigned long)MQTT_RECONNECT_MAX);
            }
        }
        return;
    }

    _mqtt.loop();

    // Heartbeat
    unsigned long now = millis();
    if ((now - _lastHeartbeat) >= MQTT_HEARTBEAT_MS) {
        _lastHeartbeat = now;
        char buf[32];
        snprintf(buf, sizeof(buf), "{\"uptime\":%lu}", now / 1000);
        publish(TOPIC_HEARTBEAT, buf);
    }
}

bool WheelchairMQTT::publish(const char* topic, const char* payload, bool retained) {
    if (!_mqtt.connected()) return false;
    return _mqtt.publish(topic, payload, retained);
}

bool WheelchairMQTT::isConnected() { return _mqtt.connected(); }

unsigned long WheelchairMQTT::lastHeartbeatAge() const {
    if (_lastHeartbeat == 0) return ULONG_MAX;
    return millis() - _lastHeartbeat;
}

// ---- Private ----------------------------------------------------------------

bool WheelchairMQTT::reconnect() {
    if (WiFi.status() != WL_CONNECTED) {
        Logger::warn(TAG, "Skipping MQTT connect: WiFi not connected");
        return false;
    }

    Logger::info(TAG, "Connecting…");

    // Last Will & Testament: published automatically by broker if we disconnect
    bool ok = _mqtt.connect(
        MQTT_CLIENT_ID,
        MQTT_USER,
        MQTT_PASS,
        TOPIC_STATUS,     // LWT topic
        1,                // LWT QoS
        true,             // LWT retain
        "{\"status\":\"offline\"}"
    );

    if (ok) {
        _connected = true;
        Logger::info(TAG, "Connected to broker");

        // Announce online status
        publish(TOPIC_STATUS, "{\"status\":\"online\"}", true);

        subscribe();
    } else {
        int rc = _mqtt.state();
        Logger::errorf(TAG, "Connection failed rc=%d (%s)", rc, mqttStateStr(rc));
        Logger::errorf(TAG, "Network local=%s gateway=%s subnet=%s broker=%s:%d",
                       WiFi.localIP().toString().c_str(),
                       WiFi.gatewayIP().toString().c_str(),
                       WiFi.subnetMask().toString().c_str(),
                       MQTT_BROKER, MQTT_PORT);

        if (rc == MQTT_CONNECT_FAILED || rc == MQTT_CONNECTION_TIMEOUT) {
            Logger::error(TAG, "TCP connect failed. Verify MQTT_BROKER is reachable from ESP32 WiFi network.");
        }
    }
    return ok;
}

void WheelchairMQTT::subscribe() {
    bool motorOk  = _mqtt.subscribe(TOPIC_CTL_MOTOR,  1);
    bool estopOk  = _mqtt.subscribe(TOPIC_CTL_ESTOP,  1);
    bool configOk = _mqtt.subscribe(TOPIC_CTL_CONFIG, 1);

    if (!motorOk) {
        Logger::errorf(TAG, "Subscribe failed: %s", TOPIC_CTL_MOTOR);
    }
    if (!estopOk) {
        Logger::errorf(TAG, "Subscribe failed: %s", TOPIC_CTL_ESTOP);
    }
    if (!configOk) {
        Logger::errorf(TAG, "Subscribe failed: %s", TOPIC_CTL_CONFIG);
    }

    if (motorOk && estopOk && configOk) {
        Logger::info(TAG, "Subscribed to control topics");
    }
}
