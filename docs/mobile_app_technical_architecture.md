# Smart Wheelchair Mobile App: Technical Architecture

This document provides a nitty-gritty breakdown of the React Native companion application. Designed for safety, high-throughput telemetry, and dual-role functionality, the app eschews bloated frameworks in favor of optimized, bare-metal native bridges and granular state management.

## Core Design Philosophy
The app is built using the **React Native CLI bare workflow**. This was a deliberate choice over Expo to allow linking to raw native C/Java MQTT libraries, shifting heavy network socket processing off the JavaScript single thread.

## 1. Network Layer: MQTT Service (`MQTTService.ts`)
- **Native Bindings:** Uses `sp-react-native-mqtt`. Unlike `mqtt.js` (which relies on browser WebSockets and chokes the JS thread), this library wraps native iOS/Android Paho MQTT clients.
- **O(1) Topic Dispatch:** Instead of parsing every incoming message through a massive `switch(topic)` statement, the service initializes a static ES6 `Map<TopicString, HandlerFunction>`. Incoming topics trigger an immediate O(1) function pointer lookup.
- **Null Checks Before Parsing:** Pre-screens incoming payloads. If `payload.length === 0`, it drops the message before initiating the expensive `JSON.parse()`.
- **Throttling & Batching:** Non-critical alerts (like low battery) utilize a local state tracker (`lastBatteryAlertTime`) and a 60-second cooldown (`BATTERY_ALERT_COOLDOWN_MS`) to prevent notification spam.

## 2. State Management (`Zustand`)
Zustand was chosen over Redux for its lack of boilerplate and superior performance with high-frequency updates.
- **Store Splitting:** State is divided into logical boundaries: `sensorStore`, `mqttStore`, `alertStore`, and `settingsStore`.
- **Delta Thresholds (`sensorStore.ts`):** The app receives telemetry at up to 10Hz. Pushing this directly to React state would destroy framerates. The store implements mathematical gating (e.g., `SLOPE_THRESHOLD = 0.5`, `DISTANCE_THRESHOLD = 2`). The Zustand state is *only* updated if the new value deviates from the old value by more than the threshold.
- **Primitive Timestamps:** Instead of updating a single `lastUpdated: { imu: number, gps: number }` object, timestamps are stored as flat primitives (`timestampImu`, `timestampGps`). This prevents shallow-equality checks from failing and triggering cascading re-renders across unassociated UI components.

## 3. Remote Control & Virtual Joystick (`VirtualJoystick.tsx` & `RemoteControlScreen.tsx`)
- **Differential Drive Math:** The joystick operates in Cartesian space (X/Y). The app calculates the `throttle` (Y-axis) and `steering` (X-axis). It then mixes these into tank-drive format:
  `LeftSpeed = throttle + steering`
  `RightSpeed = throttle - steering`
- **Normalization:** If `abs(LeftSpeed)` or `abs(RightSpeed)` exceeds 1.0, both values are divided by the peak magnitude to maintain the exact turning radius without overflowing the PWM limits.
- **Event Handling:** Uses React Native's `PanResponder`. It calculates the distance from the center and applies a geometric clamp so the thumb-stick cannot visually escape the bounding circle.
- **Release-to-Stop:** When the `PanResponder` registers a release event, it immediately fires an MQTT packet `{"left_speed": 0, "right_speed": 0}` to ensure the wheelchair never runs away if the user drops their phone.

## 4. Safety Logic & UI Gating
- **Client-Side Envelopes:** The app layers safety on top of the firmware. If `obstacleDistance < OBSTACLE.STOP_CM`, the `RemoteControlScreen` automatically grays out and locks the forward joystick vector locally.
- **Emergency Stop (`EmergencyStopButton.tsx`):** A globally available component. Tapping it bypasses all local states, directly publishing the `estop` command to the broker, and uses `react-native-haptic-feedback` to physically confirm the tap to the user.
- **Alert Modals (`AlertModal.tsx`):** Uses React Native's `<Modal>`. When a Fall Alert payload is received, the modal mounts with `hardwareAccelerated` and `presentationStyle="overFullScreen"`. It is intentionally un-dismissable for 3 seconds to ensure the caregiver acknowledges it.

## 5. Background & System Services
- **Push Notifications (`NotificationService.ts`):** Uses `@notifee/react-native`. Critical events (Falls, SOS, E-Stop) trigger high-priority local push notifications. Because MQTT handles the socket natively, these notifications fire even if the JS thread is busy or the app is in the background.
- **Watchdog / Stale Data:** The `sensorStore` tracks `isStale`. If no MQTT payloads arrive for a specified time, the UI grays out the sensor readings. This ensures the user is never looking at frozen data thinking it is current.