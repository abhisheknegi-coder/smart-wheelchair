#ifndef BATTERY_MONITOR_H
#define BATTERY_MONITOR_H

#include "../config.h"

struct BatteryData {
    float voltage;     // Volts
    int   percentage;  // 0–100
    bool  warning;     // ≤ 21 V
    bool  critical;    // ≤ 20 V
    bool  valid;
};

/// Reads the 24 V battery via a resistive divider on an ADC pin.
class BatteryMonitor {
public:
    bool        init();
    bool        update();
    BatteryData getData() const;

private:
    BatteryData _data{};
    bool _initialized = false;
    unsigned long _lastInvalidLog = 0;

    float readVoltage();
};

#endif // BATTERY_MONITOR_H
