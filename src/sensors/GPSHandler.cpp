#include "GPSHandler.h"
#include "../utils/Logger.h"

static const char* TAG = "GPS";

bool GPSHandler::init() {
    Serial2.begin(GPS_BAUD, SERIAL_8N1, PIN_GPS_RX, PIN_GPS_TX);
    _initialized = true;
    Logger::info(TAG, "Serial2 opened for GPS @ 9600 baud");
    return true;
}

/// Feed all available bytes from Serial2 into TinyGPSPlus.
/// Returns true when a new complete sentence has been decoded.
bool GPSHandler::update() {
    if (!_initialized) return false;

    bool newData = false;
    while (Serial2.available() > 0) {
        char c = Serial2.read();
        if (_gps.encode(c)) {
            newData = true;
        }
    }

    if (!newData) return false;

    // Location
    if (_gps.location.isValid()) {
        _data.latitude  = _gps.location.lat();
        _data.longitude = _gps.location.lng();
        _data.fix       = true;
        _lastFixMs      = millis();
    } else {
        _data.fix = false;
    }

    // Speed (TinyGPS++ gives km/h)
    _data.speed = _gps.speed.isValid() ? (float)_gps.speed.kmph() : 0.0f;

    // Altitude
    _data.altitude = _gps.altitude.isValid() ? (float)_gps.altitude.meters() : 0.0f;

    // Satellites
    _data.satellites = _gps.satellites.isValid() ? (int)_gps.satellites.value() : 0;

    _data.valid = true;
    return true;
}

GPSData GPSHandler::getData()  const { return _data; }
bool    GPSHandler::hasFix()   const { return _data.fix; }

unsigned long GPSHandler::timeSinceLastFix() const {
    if (_lastFixMs == 0) return ULONG_MAX;
    return millis() - _lastFixMs;
}
