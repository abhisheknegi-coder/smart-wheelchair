#include "BatteryMonitor.h"
#include "../utils/Logger.h"

static const char* TAG = "BATT";

bool BatteryMonitor::init() {
    pinMode(PIN_BATTERY_ADC, INPUT);
    analogReadResolution(12);        // Ensure 12-bit (0–4095)
    _initialized = true;
    Logger::info(TAG, "Battery ADC initialised on GPIO 36");
    Logger::infof(TAG, "Battery profile full=%.2fV empty=%.2fV cutoff=%d%%",
                  BATT_VOLTAGE_FULL, BATT_VOLTAGE_EMPTY, BATT_MOTOR_CUTOFF_PCT);
    return true;
}

bool BatteryMonitor::update() {
    if (!_initialized) return false;

    _data.voltage = readVoltage();

    if (_data.voltage < BATT_MIN_VALID_VOLTAGE || _data.voltage > BATT_MAX_VALID_VOLTAGE) {
        _data.valid = false;
        _data.percentage = 0;
        _data.warning = false;
        _data.critical = false;

        unsigned long now = millis();
        if ((now - _lastInvalidLog) >= 5000) {
            _lastInvalidLog = now;
            Logger::warnf(TAG, "Ignoring invalid battery reading: %.2fV (check divider/wiring)",
                          _data.voltage);
        }
        return false;
    }

    // Linear map: BATT_VOLTAGE_EMPTY → 0 %, BATT_VOLTAGE_FULL → 100 %
    float pct = ((_data.voltage - BATT_VOLTAGE_EMPTY) /
                 (BATT_VOLTAGE_FULL - BATT_VOLTAGE_EMPTY)) * 100.0f;
    _data.percentage = constrain((int)pct, 0, 100);

    _data.warning  = _data.voltage <= BATT_VOLTAGE_WARNING;
    _data.critical = _data.voltage <= BATT_VOLTAGE_CRITICAL;
    _data.valid    = true;
    return true;
}

BatteryData BatteryMonitor::getData() const { return _data; }

/// Convert ADC count → battery voltage through the divider ratio.
///   V_adc    = raw × (V_ref / ADC_max)
///   V_batt   = V_adc × (R1 + R2) / R2
float BatteryMonitor::readVoltage() {
    // Average 16 samples to reduce ADC noise (ESP32 ADC is notoriously noisy)
    uint32_t sum = 0;
    for (int i = 0; i < 16; i++) {
        sum += analogRead(PIN_BATTERY_ADC);
    }
    float raw = sum / 16.0f;
    float vAdc  = raw * (BATT_ADC_VREF / BATT_ADC_MAX);
    return vAdc * BATT_DIVIDER_RATIO;
}
