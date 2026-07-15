# Mobile App Brief

## What It Actually Does
The mobile app is a bare-workflow React Native companion application operating in a dual-role system (User vs. Caregiver). It connects natively to the MQTT broker to ingest high-frequency (up to 10Hz) sensor telemetry (GPS, IMU, ultrasonic, battery) and display it on a dashboard. For Caregivers, it provides live GPS tracking, a remote-control D-Pad/Virtual Joystick, and max-speed configuration. For both roles, it ensures safety by maintaining a persistent, full-width Emergency Stop button and handling critical alerts (like fall detection) via modal lockouts and local push notifications.

## Presentation-Worthy Highlights
- **O(1) MQTT Dispatch:** Uses a pre-bound `Map` for topic handlers instead of a massive `switch` statement, allowing instant routing of high-volume incoming telemetry without dropping frames.
- **Micro-Update Throttling:** Implements mathematical thresholds before pushing state to the UI (e.g., `SLOPE_THRESHOLD = 0.5°`) to prevent the React bridge from choking on insignificant sensor noise.
- **Granular Zustand Architecture:** State updates are decoupled. Timestamps are stored as individual primitives rather than a single `lastUpdated` object to prevent cascading re-renders across unassociated UI components.
- **Native MQTT Bindings:** Utilizes `sp-react-native-mqtt` instead of JavaScript WebSockets, pushing network handling to the OS layer so telemetry and E-Stops work even under heavy JS thread load.
- **Client-Side Safety Envelopes:** The app reads the ultrasonic distance and *locally* disables the forward UI controls if `obstacleDistance < OBSTACLE.STOP_CM`, layering safety onto the firmware.

## Critical Flow
1. **MQTT Handshake:** App mounts, reads broker IP/topics, and establishes a native MQTT connection.
2. **Telemetry Ingestion:** `MQTTService` receives a payload -> O(1) Map resolves the handler -> compares delta against thresholds -> writes to `Zustand` store.
3. **UI Hydration:** React components (Metric Cards, Dashboards) re-render only if their specific slice of the Zustand store changes.
4. **Remote Control (Caregiver):** User drags Virtual Joystick -> JS calculates `[left, right]` PWM values mapping to the set max-speed -> Publishes to `TOPIC_CTL_MOTOR`.
5. **Emergency Interrupt:** User taps E-Stop -> UI immediately disables local controls -> App publishes `estop` command -> Firmware halts.

## Important Logic Decisions
- **No Skeleton Loaders for Safety:** The app refuses to fake sensor data while loading. It displays the last known good value with a timestamp ("3s ago"), so the caregiver knows exactly how stale the data is.
- **Dual Role via Layout, Not Auth:** Since this is a prototype, the "User" vs "Caregiver" role dictates the layout and available MQTT publish topics locally, avoiding complex backend auth requirements.
- **Release-to-Stop Joystick:** The virtual joystick sends motor commands continuously while held, but the moment the `PanResponder` detects a release, it fires an immediate `{ left: 0, right: 0 }` packet.
- **Un-dismissable Alert Modals:** When a Fall is detected, the UI throws a modal that intentionally cannot be dismissed for 3 seconds. It utilizes device haptics and local push notifications to guarantee caregiver attention.
- **Throttled Notifications:** Battery warnings are throttled to a 60-second cooldown (`BATTERY_ALERT_COOLDOWN_MS`) to prevent notification spam if the battery voltage fluctuates around the threshold.

## Demo Talking Points
- **Instant E-Stop:** Hit the big red Emergency Stop on the app and watch the physical motors halt simultaneously, proving low latency.
- **Remote Control & RPM Limit:** Drag the max speed slider down to 10% and show how the virtual joystick dynamically scales its maximum output commands.
- **Threshold Gating in Action:** Show how slightly tapping the physical IMU doesn't update the UI (due to thresholds), but a real tilt instantly turns the UI Slope card amber/red.
- **Fall Notification:** Trigger a fall on the firmware and watch the app throw an un-dismissable modal, vibrate, and fire a push notification even if the app is minimized.

## Likely Viva Questions
1. **"React Native is often criticized for performance issues with high-frequency data. How did you handle 10Hz MQTT messages?"**
   *Answer:* We decoupled state using Zustand, stored primitive timestamps to avoid object-spread re-renders, and most importantly, applied delta-thresholds so the UI only re-renders when a value changes significantly (e.g., speed > 0.2 km/h).
2. **"Why use bare React Native instead of Expo?"**
   *Answer:* To get access to native MQTT background libraries (`sp-react-native-mqtt`) which require custom native code, avoiding reliance on slower browser-based WebSockets.
3. **"What happens to the remote control if the app crashes or the phone loses signal?"**
   *Answer:* The app is designed to release control. Furthermore, the ESP32 firmware requires a continuous stream of motor commands; if the app disappears, the firmware's 500ms safety timeout will auto-stop the chair.
4. **"How does the app handle a dropped MQTT connection?"**
   *Answer:* It uses exponential backoff to automatically retry, disables remote control UI elements, and prominently flags the connection status bar as disconnected.
5. **"Is the client-side obstacle blocking necessary if the firmware already handles it?"**
   *Answer:* Yes, defense-in-depth. Blocking the UI provides immediate tactile feedback to the caregiver that forward movement is impossible, reducing network spam and user confusion.

## Possible Risks / Weak Spots
- **Spoofable Roles:** The dual-role system is purely client-side UI logic. An attacker on the local network could publish to the Caregiver MQTT topics directly.
- **Network Dependency:** Remote control is entirely reliant on LAN stability; high latency will make the virtual joystick feel sluggish and dangerous.
- **Lack of Encryption:** Since the broker is on a local LAN, the system relies on physical network security rather than TLS/SSL on the MQTT packets, which is a prototype limitation.

## Suggested 60-Second Explanation
"The mobile app acts as the remote dashboard and telemetry hub for the system, built in bare React Native to handle high-frequency data using native MQTT bindings. Its architecture is optimized for performance; instead of re-rendering the whole screen 10 times a second, it uses a Zustand store with delta-thresholds to only update UI components when sensor values materially change. It operates in two roles: a simplified safety view for the user, and a comprehensive control panel for the caregiver. Beyond just displaying data, it acts as a secondary safety layer, locally blocking dangerous inputs like driving into an obstacle, and guaranteeing that critical alerts like falls immediately hijack the screen and trigger push notifications."
