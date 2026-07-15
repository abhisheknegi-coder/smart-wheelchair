# Wheelchair Monitor App - Setup Guide

Complete setup instructions for building and running the React Native wheelchair monitoring app on Android.

## Prerequisites

### Required Software

| Software | Version | Purpose |
|----------|---------|---------|
| Node.js | 18.x or 20.x LTS | JavaScript runtime |
| npm | 9.x+ | Package manager |
| Java JDK | 17 | Android build tools |
| Android Studio | 2023.x+ | Android SDK + emulator |
| React Native CLI | Latest | Build commands |

### Install on Fedora Linux

```bash
# Node.js via nvm (recommended)
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
source ~/.bashrc
nvm install 20
nvm use 20

# Java 17 (OpenJDK)
sudo dnf install java-17-openjdk java-17-openjdk-devel

# Android Studio
# Download from: https://developer.android.com/studio
# Extract and run: ./android-studio/bin/studio.sh

# React Native CLI
npm install -g react-native
```

### Environment Variables

Add to `~/.bashrc` or `~/.zshrc`:

```bash
# Java
export JAVA_HOME=/usr/lib/jvm/java-17-openjdk

# Android SDK (adjust path based on your Android Studio installation)
export ANDROID_HOME=$HOME/Android/Sdk
export PATH=$PATH:$ANDROID_HOME/emulator
export PATH=$PATH:$ANDROID_HOME/platform-tools
export PATH=$PATH:$ANDROID_HOME/cmdline-tools/latest/bin

# Reload
source ~/.bashrc
```

### Finding JAVA_HOME on Fedora

```bash
# Find installed Java versions
sudo alternatives --config java

# Common paths:
# /usr/lib/jvm/java-17-openjdk
# /usr/lib/jvm/java-17-openjdk-17.x.x.x
```

---

## Android SDK Configuration

### Required SDK Components

Open Android Studio → SDK Manager and install:

- **SDK Platforms:**
  - Android 14 (API 34) - or latest
  - Android 13 (API 33)
  
- **SDK Tools:**
  - Android SDK Build-Tools 34.0.0
  - Android SDK Command-line Tools
  - Android Emulator
  - Android SDK Platform-Tools
  - NDK (Side by side) - version 26.x

### Emulator Setup

1. Open Android Studio → Virtual Device Manager
2. Create Device → Pixel 6 or similar
3. Select system image: API 34 with Google APIs
4. Finish and launch emulator

### Physical Device Setup

1. Enable Developer Options:
   - Settings → About Phone → Tap "Build Number" 7 times
   
2. Enable USB Debugging:
   - Settings → Developer Options → USB Debugging: ON
   
3. Connect device and verify:
   ```bash
   adb devices
   # Should show your device as "device"
   ```

---

## Install Dependencies

```bash
cd WheelchairMonitor

# Install node modules
npm install

# iOS pods (not required for Android-only)
# cd ios && pod install && cd ..
```

---

## Network Configuration

### Find Your Laptop's LAN IP

```bash
ip addr show | grep "inet " | grep -v 127.0.0.1
# Look for something like: 192.168.x.x or 10.x.x.x
```

### Update MQTT Broker IP

Edit `src/constants/mqtt.ts`:

```typescript
// Change this to your laptop's LAN IP
export const MQTT_BROKER = '192.168.1.100';  // ← Your IP here
```

### Verify Network Setup

1. **ESP32 and phone must be on same WiFi network**

2. **Test MQTT broker is reachable:**
   ```bash
   # On laptop - start mosquitto
   docker run -d --name mosquitto -p 1883:1883 eclipse-mosquitto
   
   # Test from another terminal
   mosquitto_sub -h localhost -t "test" -v &
   mosquitto_pub -h localhost -t "test" -m "hello"
   # Should see: test hello
   ```

3. **Firewall configuration (Fedora):**
   ```bash
   # Allow MQTT port
   sudo firewall-cmd --add-port=1883/tcp --permanent
   sudo firewall-cmd --reload
   ```

---

## Running the App

### Start Metro Bundler

```bash
cd WheelchairMonitor
npx react-native start
```

### Run on Android

In a separate terminal:

```bash
npx react-native run-android
```

### Development Commands

| Command | Description |
|---------|-------------|
| `r` in Metro terminal | Reload app |
| `d` in Metro terminal | Open developer menu |
| Shake device | Open dev menu on physical device |
| `npx react-native log-android` | View Android logs |

### Debugging

```bash
# Open React Native debugger
# Press 'd' in Metro → "Open Debugger"

# Android logs
adb logcat *:S ReactNative:V ReactNativeJS:V

# Clear app data
adb shell pm clear com.wheelchairmonitor
```

---

## Testing Without Physical ESP32

Simulate sensor data using mosquitto_pub from your laptop:

### Simulate IMU Data
```bash
mosquitto_pub -h localhost -t "wheelchair/001/sensors/imu" \
  -m '{"timestamp":1741547400,"imu":{"accel":{"x":0.1,"y":0.0,"z":9.8},"gyro":{"x":0,"y":0,"z":0},"pitch":2.3,"roll":-1.1}}'
```

### Simulate GPS Data
```bash
mosquitto_pub -h localhost -t "wheelchair/001/sensors/gps" \
  -m '{"timestamp":1741547400,"gps":{"lat":30.7046,"lon":76.7179,"speed":4.2,"fix":true}}'
```

### Simulate Battery (ESP32 cell - critical level)
```bash
mosquitto_pub -h localhost -t "wheelchair/001/sensors/battery" \
  -m '{"timestamp":1741547400,"battery":{"voltage":3.28,"percent":14}}'
```

### Simulate Ultrasonic (obstacle close)
```bash
mosquitto_pub -h localhost -t "wheelchair/001/sensors/ultrasonic" \
  -m '{"timestamp":1741547400,"ultrasonic":{"front":35}}'
```

### Simulate Fall Alert
```bash
mosquitto_pub -h localhost -t "wheelchair/001/alerts/fall" \
  -m '{"timestamp":1741547400,"event":"fall_detected","severity":"critical","location":{"lat":30.7046,"lon":76.7179},"sensor_snapshot":{"accel_magnitude":25.3,"gyro_magnitude":310.5}}'
```

### Simulate Heartbeat (keeps device "online")
```bash
# Run this every 5 seconds to keep device online
while true; do
  mosquitto_pub -h localhost -t "wheelchair/001/heartbeat" \
    -m '{"timestamp":'$(date +%s)',"uptime":1000}'
  sleep 5
done
```

### Subscribe to All Topics (monitor everything)
```bash
mosquitto_sub -h localhost -t "wheelchair/001/#" -v
```

---

## Common Issues & Fixes

### "Unable to connect to MQTT broker"

| Cause | Fix |
|-------|-----|
| Wrong IP in mqtt.ts | Update `MQTT_BROKER` to your laptop's LAN IP |
| Phone on different network | Ensure phone and laptop on same WiFi |
| Firewall blocking port | Open port 1883: `sudo firewall-cmd --add-port=1883/tcp` |
| Mosquitto not running | Start: `docker start mosquitto` |

### "Build failed: SDK not found"

```bash
# Verify ANDROID_HOME is set
echo $ANDROID_HOME
# Should print path like /home/user/Android/Sdk

# If empty, add to ~/.bashrc:
export ANDROID_HOME=$HOME/Android/Sdk
source ~/.bashrc
```

### "Gradle build failed: Could not find tools.jar"

```bash
# Ensure JAVA_HOME points to JDK, not JRE
export JAVA_HOME=/usr/lib/jvm/java-17-openjdk
# Verify
ls $JAVA_HOME/bin/javac  # Should exist
```

### "Metro bundler port conflict"

```bash
# Use different port
npx react-native start --port 8082
```

### "Maps not showing"

Google Maps requires an API key for production:

1. Get API key from Google Cloud Console
2. Add to `android/app/src/main/AndroidManifest.xml`:
   ```xml
   <meta-data
     android:name="com.google.android.geo.API_KEY"
     android:value="YOUR_API_KEY_HERE"/>
   ```

Note: Maps work in development without API key on emulator.

### "Notifications not appearing (Android 13+)"

The app requests POST_NOTIFICATIONS permission at runtime. If denied:

1. Go to Settings → Apps → Wheelchair Monitor → Notifications
2. Enable notifications manually

### "MQTT disconnects frequently"

1. Check WiFi signal strength
2. Verify broker is stable: `docker logs mosquitto`
3. Increase keepalive in MQTTService if needed

---

## Project Structure

```
WheelchairMonitor/
├── src/
│   ├── components/        # Reusable UI components
│   ├── constants/         # MQTT config, thresholds
│   ├── navigation/        # App navigator
│   ├── screens/           # Screen components
│   │   ├── user/          # Wheelchair user screens
│   │   └── caregiver/     # Caregiver screens
│   ├── services/          # MQTT, Notifications
│   ├── stores/            # Zustand state management
│   ├── theme/             # Colors, typography
│   └── types/             # TypeScript interfaces
├── android/               # Android native code
├── App.tsx                # Entry point
└── package.json
```

---

## Build for Release

```bash
cd android

# Generate release APK
./gradlew assembleRelease

# APK location:
# android/app/build/outputs/apk/release/app-release.apk
```

For Play Store release, you'll need to:
1. Generate a signing keystore
2. Configure signing in `android/app/build.gradle`
3. Build AAB: `./gradlew bundleRelease`
