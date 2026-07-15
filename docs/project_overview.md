# Project Overview: Smart Wheelchair Monitoring System

This project is a real-time safety monitoring and control system for an electric wheelchair, bridging bare-metal embedded hardware with a React Native companion app. The system architecture is divided into two primary domains: an ESP32-based hardware controller and a cross-platform mobile application, communicating over a local area network via an MQTT broker (Eclipse Mosquitto).

## Hardware & Firmware Architecture
The core of the system runs on an **ESP32 DevKit V1**, operating a single-threaded, non-blocking polling loop optimized for deterministic execution (< 50ms cycle time). It interfaces with a suite of sensors to provide comprehensive telemetry and safety oversight:
- **MPU6050 (I2C on GPIO 21/22):** An IMU used for both dynamic slope-based speed limiting and a state-machine-driven fall detection algorithm (identifying free-fall followed by impact).
- **HC-SR04 Ultrasonic (GPIO 4/18):** A forward-facing proximity sensor that fails-safe and physically gates the motor controller to prevent driving into obstacles.
- **Neo-6M GPS (UART2 on GPIO 16/17):** Provides outdoor location tracking and speed estimation.
- **Analog Joystick (ADC on GPIO 34/35/2):** Allows physical differential-drive control by the wheelchair user.
- **L298N Motor Driver (PWM/GPIO):** Drives dual 150 RPM DC motors, utilizing hardware PWM on the ESP32 (GPIO 25/14 for Enable, GPIO 26/27/12/13 for Direction).
- **Power System:** The system uses isolated power supplies. The high-current motors are driven by a 7.4V (2S) 18650 pack, while the logic (ESP32/Sensors) is powered by a separate 3.7V (1S) 18650 cell. The logic battery is actively monitored via a voltage divider on GPIO 36.
- **Hardware E-Stop (GPIO 33):** A physical panic button tied directly to an interrupt service routine (ISR) that instantly zeroes motor output, overriding all software states.

The firmware heavily prioritizes safety, enforcing a strict command arbitration hierarchy: `Hardware E-Stop > MQTT E-Stop > Fall Detection > Physical Joystick > Remote Control`.

## Mobile Application Architecture
The companion app is built using the **React Native CLI (Bare Workflow)**, deliberately chosen over Expo to leverage native C/Java bindings (`sp-react-native-mqtt`). This ensures the app can handle high-frequency telemetry (up to 10Hz) without choking the JavaScript thread. 

The app operates in a dual-role paradigm (User vs. Caregiver) dictating the UI layout locally:
- **User Role:** Provides a simplified dashboard with large, glanceable telemetry and a persistent, full-width emergency stop button.
- **Caregiver Role:** Unlocks remote telemetry tracking, live GPS mapping, and a virtual D-Pad for remote motor control.

To maintain 60FPS UI performance during telemetry floods, the app utilizes **Zustand** for granular state management. It implements mathematical delta-thresholds (e.g., only updating the UI if the slope changes by > 0.5 degrees) and uses O(1) Map dispatching for incoming MQTT topics. Critical events, such as fall detection or remote E-Stops, bypass standard UI flow to trigger un-dismissable native modals, device haptics, and local push notifications via `@notifee/react-native`, ensuring caregiver awareness even if the app is backgrounded.