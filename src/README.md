# src/

Firmware source tree for the wheelchair monitoring system. Every subdirectory is a self-contained module with its own header and implementation.

## Build

PlatformIO compiles everything under `src/` recursively. No extra configuration needed — just `pio run`.

## Module dependency graph

```
main.cpp
  ├── config.h                  (compile-time constants, no code)
  ├── utils/Logger              (standalone, no deps)
  ├── sensors/*                 (each depends on config.h + Logger)
  ├── actuators/MotorController (config.h + Logger)
  ├── safety/FallDetector       (config.h + Logger)
  └── communication/*           (config.h + Logger + Arduino WiFi/MQTT libs)
```

Circular dependencies are avoided by design — modules communicate through `main.cpp`, not directly with each other.

## Adding a new sensor

1. Create `sensors/NewSensor.h` and `sensors/NewSensor.cpp`.
2. Define a data struct (e.g., `NewSensorData`) and a handler class with `init()`, `update()`, `getData()`.
3. Add pin/timing defines to `config.h`.
4. Instantiate in `main.cpp`, call `init()` in `setup()`, `update()` at the desired rate in `loop()`.
5. Add an MQTT publish function and a serial test command.
