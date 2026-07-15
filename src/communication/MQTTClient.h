#ifndef MQTT_CLIENT_H
#define MQTT_CLIENT_H

#include <WiFi.h>
#include <PubSubClient.h>
#include "../config.h"

/// PubSubClient wrapper with reconnection, LWT, and heartbeat.
///
/// QoS limitation:  PubSubClient only supports QoS 0 publish and QoS 0/1
/// subscribe.  For production QoS 2 (fall alerts, e-stop commands), consider
/// replacing with AsyncMqttClient or esp-mqtt from ESP-IDF.
class WheelchairMQTT {
public:
    bool init(std::function<void(char*, uint8_t*, unsigned int)> callback);
    void update();                           // Loop + reconnect + heartbeat
    bool publish(const char* topic, const char* payload, bool retained = false);
    bool isConnected();
    unsigned long lastHeartbeatAge() const;  // ms since last heartbeat sent

private:
    WiFiClient    _tcp;
    PubSubClient  _mqtt;
    bool          _connected       = false;
    unsigned long _lastReconnect   = 0;
    unsigned long _reconnectDelay  = MQTT_RECONNECT_MIN;
    unsigned long _lastHeartbeat   = 0;

    std::function<void(char*, uint8_t*, unsigned int)> _userCb;

    bool reconnect();
    void subscribe();
};

#endif // MQTT_CLIENT_H
