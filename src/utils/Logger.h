#ifndef LOGGER_H
#define LOGGER_H

#include <Arduino.h>

enum LogLevel : uint8_t {
    LOG_DEBUG = 0,
    LOG_INFO  = 1,
    LOG_WARN  = 2,
    LOG_ERROR = 3,
    LOG_NONE  = 4
};

/// Lightweight serial logger with level filtering.
/// All methods are static — no instantiation required.
class Logger {
public:
    static void init(unsigned long baud);
    static void setLevel(LogLevel level);

    static void debug(const char* tag, const char* msg);
    static void info (const char* tag, const char* msg);
    static void warn (const char* tag, const char* msg);
    static void error(const char* tag, const char* msg);

    // printf-style variants
    static void debugf(const char* tag, const char* fmt, ...);
    static void infof (const char* tag, const char* fmt, ...);
    static void warnf (const char* tag, const char* fmt, ...);
    static void errorf(const char* tag, const char* fmt, ...);

private:
    static LogLevel _level;
    static void log(LogLevel lvl, const char* tag, const char* msg);
    static void logf(LogLevel lvl, const char* tag, const char* fmt, va_list args);
    static const char* levelStr(LogLevel lvl);
};

#endif // LOGGER_H
