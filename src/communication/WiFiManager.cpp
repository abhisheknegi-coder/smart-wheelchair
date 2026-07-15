#include "WiFiManager.h"
#include "../utils/Logger.h"

static const char* TAG = "WIFI";

bool WheelchairWiFi::init() {
    WiFi.mode(WIFI_STA);
    WiFi.setAutoReconnect(true);
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

    Logger::infof(TAG, "Connecting to \"%s\" …", WIFI_SSID);

    unsigned long start = millis();
    while (WiFi.status() != WL_CONNECTED && (millis() - start) < WIFI_TIMEOUT_MS) {
        delay(250);
    }

    _connected = (WiFi.status() == WL_CONNECTED);
    if (_connected) {
        Logger::infof(TAG, "Connected — IP %s  RSSI %d dBm",
                      WiFi.localIP().toString().c_str(), WiFi.RSSI());
    } else {
        Logger::warn(TAG, "Initial connection timed out — will retry in background");
    }
    return _connected;
}

void WheelchairWiFi::update() {
    bool nowConnected = (WiFi.status() == WL_CONNECTED);

    if (nowConnected && !_connected) {
        Logger::infof(TAG, "Reconnected — IP %s", WiFi.localIP().toString().c_str());
        _reconnectDelay = WIFI_RECONNECT_MS;  // Reset backoff
    }

    if (!nowConnected && _connected) {
        Logger::warn(TAG, "WiFi lost");
    }

    // Non-blocking reconnect attempt
    if (!nowConnected) {
        unsigned long now = millis();
        if ((now - _lastAttempt) >= _reconnectDelay) {
            _lastAttempt = now;
            Logger::debug(TAG, "Attempting reconnect…");
            WiFi.disconnect();
            WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
        }
    }

    _connected = nowConnected;
}

bool   WheelchairWiFi::isConnected() const { return _connected; }
String WheelchairWiFi::getIP()       const { return WiFi.localIP().toString(); }
int    WheelchairWiFi::getRSSI()     const { return WiFi.RSSI(); }
