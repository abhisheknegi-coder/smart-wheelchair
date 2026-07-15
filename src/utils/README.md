# utils/

## Logger

Minimal serial logger with level-based filtering. All methods are static — no instance needed.

### Levels

| Level | Tag | Use for |
|-------|-----|---------|
| `LOG_DEBUG` | `DBG` | Sensor readings, MQTT payloads, timing data |
| `LOG_INFO` | `INF` | Init success, config changes, connections |
| `LOG_WARN` | `WRN` | Reconnects, obstacle alerts, low battery |
| `LOG_ERROR` | `ERR` | Init failures, parse errors, watchdog |

### Disabling

Set `DEBUG_ENABLED` to `0` in `config.h` to compile out all logging calls. This saves ~5 KB of flash and removes the Serial overhead from the main loop.

### Output format

```
[  1234][INF][WIFI] Connected — IP 192.168.1.42  RSSI -54 dBm
```

`[millis][LEVEL][TAG] message`
