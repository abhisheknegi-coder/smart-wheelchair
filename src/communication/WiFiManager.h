#ifndef WIFI_MANAGER_H
#define WIFI_MANAGER_H

#include <WiFi.h>
#include "../config.h"

/// Non-blocking WiFi connection manager with automatic reconnection.
class WheelchairWiFi {
public:
    bool   init();
    void   update();         // Check link, reconnect if needed
    bool   isConnected() const;
    String getIP() const;
    int    getRSSI() const;

private:
    bool          _connected        = false;
    unsigned long _lastAttempt      = 0;
    unsigned long _reconnectDelay   = WIFI_RECONNECT_MS;
};

#endif // WIFI_MANAGER_H
