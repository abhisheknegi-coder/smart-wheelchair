#ifndef GPS_HANDLER_H
#define GPS_HANDLER_H

#include <TinyGPSPlus.h>
#include "../config.h"

struct GPSData {
    double latitude;
    double longitude;
    float  speed;        // km/h
    float  altitude;     // metres
    int    satellites;
    bool   fix;
    bool   valid;        // At least one sentence decoded
};

/// Reads NMEA from Serial2, exposes parsed position / speed.
class GPSHandler {
public:
    bool    init();
    bool    update();                // Feed parser — call frequently
    GPSData getData() const;
    bool    hasFix() const;
    unsigned long timeSinceLastFix() const;

private:
    TinyGPSPlus  _gps;
    GPSData       _data{};
    bool          _initialized = false;
    unsigned long _lastFixMs   = 0;
};

#endif // GPS_HANDLER_H
