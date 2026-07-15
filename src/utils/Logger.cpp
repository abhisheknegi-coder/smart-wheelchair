#include "Logger.h"
#include "../config.h"

LogLevel Logger::_level = LOG_DEBUG;

void Logger::init(unsigned long baud) {
    Serial.begin(baud);
    while (!Serial && millis() < 3000) { /* wait up to 3 s */ }
}

void Logger::setLevel(LogLevel level) { _level = level; }

// --- Fixed-string helpers ---------------------------------------------------

void Logger::debug(const char* tag, const char* msg) { log(LOG_DEBUG, tag, msg); }
void Logger::info (const char* tag, const char* msg) { log(LOG_INFO,  tag, msg); }
void Logger::warn (const char* tag, const char* msg) { log(LOG_WARN,  tag, msg); }
void Logger::error(const char* tag, const char* msg) { log(LOG_ERROR, tag, msg); }

// --- printf-style helpers ---------------------------------------------------

void Logger::debugf(const char* tag, const char* fmt, ...) {
    va_list a; va_start(a, fmt); logf(LOG_DEBUG, tag, fmt, a); va_end(a);
}
void Logger::infof(const char* tag, const char* fmt, ...) {
    va_list a; va_start(a, fmt); logf(LOG_INFO, tag, fmt, a); va_end(a);
}
void Logger::warnf(const char* tag, const char* fmt, ...) {
    va_list a; va_start(a, fmt); logf(LOG_WARN, tag, fmt, a); va_end(a);
}
void Logger::errorf(const char* tag, const char* fmt, ...) {
    va_list a; va_start(a, fmt); logf(LOG_ERROR, tag, fmt, a); va_end(a);
}

// --- Internal ---------------------------------------------------------------

void Logger::log(LogLevel lvl, const char* tag, const char* msg) {
#if DEBUG_ENABLED
    if (lvl < _level) return;
    Serial.printf("[%6lu][%s][%s] %s\n", millis(), levelStr(lvl), tag, msg);
#endif
}

void Logger::logf(LogLevel lvl, const char* tag, const char* fmt, va_list args) {
#if DEBUG_ENABLED
    if (lvl < _level) return;
    char buf[256];
    vsnprintf(buf, sizeof(buf), fmt, args);
    Serial.printf("[%6lu][%s][%s] %s\n", millis(), levelStr(lvl), tag, buf);
#endif
}

const char* Logger::levelStr(LogLevel lvl) {
    switch (lvl) {
        case LOG_DEBUG: return "DBG";
        case LOG_INFO:  return "INF";
        case LOG_WARN:  return "WRN";
        case LOG_ERROR: return "ERR";
        default:        return "???";
    }
}
