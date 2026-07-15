# Usage Instructions: Smart Wheelchair System

This guide covers the exact step-by-step process to configure, build, calibrate, and operate the ESP32 hardware and the React Native mobile application. 

## 1. Network & Broker Setup
The system requires a local MQTT broker. The ESP32 and the mobile device **must** be on the same WiFi network.
1. Find your host machine's local IP address (e.g., `192.168.1.X`).
2. Start an Eclipse Mosquitto broker using Docker on the host:
   ```bash
   docker run -d --name mosquitto -p 1883:1883 eclipse-mosquitto
   ```

## 2. Hardware Assembly Warnings
Before applying power to the ESP32, verify these critical wiring rules:
- **Split Power:** The ESP32 logic must be powered by a 1S (3.7V) battery. The L298N motors must be powered by a 2S (7.4V) battery. 
- **Common Ground:** Both batteries, the ESP32, and the L298N **MUST** share a common ground connection. Do **NOT** tie their positive terminals together.
- **Boot Loop Prevention:** GPIO 12 (connected to L298N IN3) is a strapping pin. It must be LOW at boot. If the ESP32 fails to boot, add a 10kΩ pull-down resistor from GPIO 12 to GND.

## 3. Firmware Configuration & Flashing
1. Open `src/config.h` and update the network credentials:
   ```c
   #define WIFI_SSID "your_wifi_ssid"
   #define WIFI_PASSWORD "your_wifi_password"
   #define MQTT_BROKER "192.168.1.X" // The IP from Step 1
   ```
2. Connect the ESP32 via USB and flash using PlatformIO:
   ```bash
   pio run -t upload
   ```
3. Open the serial monitor at 115200 baud:
   ```bash
   pio device monitor
   ```

## 4. Hardware Calibration & Testing (Serial CLI)
With the serial monitor open, perform the initial hardware checks:
1. **Calibrate IMU:** Place the wheelchair on a flat, level surface. Do not touch it. Type `calibrate imu` in the serial monitor and press enter.
2. **Verify Sensors:** Type `info` to see a full system dump. Ensure the IMU reads "OK", the battery shows a valid voltage (~3.7V - 4.2V), and the Ultrasonic distance is accurate.
3. **Test Motors:** Type `test motors` to verify the left and right wheels spin in the correct directions. If one spins backward, swap its IN1/IN2 (or IN3/IN4) wires on the L298N.
4. **Hardware E-Stop:** Press the physical Emergency Stop button. The serial monitor should immediately print `*** EMERGENCY STOP ACTIVATED ***`. Type `reset` to clear it.

## 5. Mobile App Setup & Execution
1. Navigate to the React Native app directory (`WheelchairMonitor`).
2. Install dependencies:
   ```bash
   npm install
   # or yarn / pnpm install
   ```
3. Update the MQTT constants in the app. Locate `src/constants/mqtt.ts` (or the top of `MQTTService.ts`) and match the `config.h` settings:
   ```typescript
   export const MQTT_BROKER = '192.168.1.X'; // Same IP from Step 1
   export const MQTT_PORT = 1883;
   export const DEVICE_ID = '001';
   ```
4. Run the app on an Android device or emulator:
   ```bash
   npx react-native run-android
   ```
5. **Select Role:** On first launch, select your role:
   - **User:** Read-only dashboard + E-Stop button.
   - **Caregiver:** Full remote control, GPS map, and configuration.

## 6. Daily Operation Guide
1. **Power Sequence:** Turn on the ESP32 power first, then the motor power pack.
2. **Connection:** Open the app. The header should turn Green ("Connected"). If it stays Red, verify the IP address and ensure the phone is on the same WiFi as the ESP32.
3. **Physical Driving:** The user can drive the chair using the physical analog joystick. The app will reflect the live speed and slope.
4. **Remote Driving (Caregiver):** 
   - Navigate to the "Remote Control" tab.
   - Set the `Max Speed` slider to a safe limit (e.g., 100).
   - Drag the virtual D-Pad/Joystick to drive. Releasing the stick instantly halts the chair.
5. **Handling an E-Stop:** 
   - If the physical button is pressed or the app's E-Stop is triggered, the motors lock.
   - The app will display a red "E-STOP ACTIVE" banner.
   - To resume driving, the Caregiver must press "Clear E-Stop" in the app (or type `reset` in the serial monitor).
6. **Handling a Fall Alert:**
   - If the chair tips over, the motors will cut instantly.
   - The app will lock the screen with a red modal, vibrate, and sound an alarm.
   - Acknowledge the alert in the app to clear it. The firmware enforces a 10-second cooldown before allowing the motors to arm again.