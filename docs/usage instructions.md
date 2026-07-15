w## Where to Run Commands

**Serial Monitor in PlatformIO:**

1. Click the **plug icon** (🔌) at the bottom toolbar in VS Code
2. Serial monitor opens at 115200 baud
3. Type commands like `test imu` and press Enter
bash

`pio device monitor # Then type: test imu`

---

## Wiring Table

## ESP32 Power

| What                                            | Where on ESP32 | Notes                            |
| ----------------------------------------------- | -------------- | -------------------------------- |
| USB Cable                                       | USB port       | Powers everything during testing |
| **NEVER connect 24V battery directly to ESP32** | ⚠️             | You'll fry it instantly          |

---

## 1. MPU6050

**4 wires total:**

| MPU6050 Pin | →   | ESP32 Pin | Wire Color (suggestion) |
| ----------- | --- | --------- | ----------------------- |
| VCC         | →   | 3V3       | Red                     |
| GND         | →   | GND       | Black                   |
| SDA         | →   | GPIO 21   | Blue                    |
| SCL         | →   | GPIO 22   | Yellow                  |

**Test it:** Type `test imu` in serial monitor. Should print numbers.

---

## 2. GPS Module (Neo-6M)

**4 wires total:**

| GPS Pin | →   | ESP32 Pin                           | Wire Color |
| ------- | --- | ----------------------------------- | ---------- |
| VCC     | →   | 3V3 (or 5V if your module needs it) | Red        |
| GND     | →   | GND                                 | Black      |
| TX      | →   | GPIO 16 (RX2)                       | Green      |
| RX      | →   | GPIO 17 (TX2)                       | White      |

⚠️ **IMPORTANT:** GPS TX goes to ESP32 RX (they cross over)

**Test it:** `test gps` — Take it outside, wait 2 minutes for satellite lock.

---

## 3. Ultrasonic Sensor

**4 wires total:**

| HC-SR04 Pin | →   | ESP32 Pin | Wire Color |
| ----------- | --- | --------- | ---------- |
| VCC         | →   | VIN (5V)  | Red        |
| GND         | →   | GND       | Black      |
| TRIG        | →   | GPIO 4    | Orange     |
| ECHO        | →   | GPIO 18   | Purple     |

⚠️ **Connect VCC to VIN (5V), NOT 3V3** — This sensor needs 5V to work properly.

**Test it:** `test ultrasonic` — Wave your hand in front, distance should change.

---

## 4. Joystick

**5 wires total:**

| Joystick Pin | →   | ESP32 Pin | Wire Color |
| ------------ | --- | --------- | ---------- |
| +5V or VCC   | →   | 3V3       | Red        |
| GND          | →   | GND       | Black      |
| VRx (X-axis) | →   | GPIO 34   | Green      |
| VRy (Y-axis) | →   | GPIO 35   | Blue       |
| SW (Button)  | →   | GPIO 5    | Yellow     |

**Test it:** `test joystick` — Move stick around, numbers should change 0-4095.

---

## 5. Emergency Stop Button

**2 wires total:**

|Button Terminal|→|ESP32 Pin|
|---|---|---|
|One side|→|GPIO 33|
|Other side|→|GND|

**No resistor needed** — ESP32 uses internal pullup.

**Test it:** Press button, motors should IMMEDIATELY stop.

---

## 7. Motor Drivers (L298N - The Muscle)

  Pin assignments:

  ┌───────────────────────┬───────┐
  │ Signal                │ GPIO  │
  ├───────────────────────┼───────┤
  │ L293D EN1 (Left PWM)                   │ 25    │
  ├───────────────────────┼───────┤
  │ L293D IN1 (Left)      │ 26    │
  ├───────────────────────┼───────┤
  │ L293D IN2 (Left)      │ 27    │
  ├───────────────────────┼───────┤
  │ L293D EN2 (Right PWM) │ 14    │
  ├───────────────────────┼───────┤
  │ L293D IN3 (Right)     │ 12 ⚠️ │
  ├───────────────────────┼───────┤
  │ L293D IN4 (Right)     │ 13    │
  ├───────────────────────┼───────┤
  │ Joystick SW           │ 2     │
  - [ ] ├───────────────────────┼───────┤ 
  │ E-Stop                 │ 33    │
  └───────────────────────┴───────┘

  ⚠️ GPIO 12 note: This is a strapping pin. If the ESP32 boot-loops, add a 10kΩ pull-down resistor.

 - GPIO25 -> L298N ENA (Left motor PWM)  
   - GPIO26 -> L298N IN1  
   - GPIO27 -> L298N IN2  
   - GPIO14 -> L298N ENB (Right motor PWM)  
   - GPIO12 -> L298N IN3 (boot strapping pin, keep LOW at boot; add 10k pulldown if needed)  
   - GPIO13 -> L298N IN4

  Motor outputs:

   - Left BO motor -> OUT1/OUT2  
   - Right BO motor -> OUT3/OUT4

  Power:

   - Battery + -> L298N VS
   - Battery - -> L298N GND  
   - ESP32 GND -> same L298N GND (common ground required).

---

## Power Supply Setup (CRITICAL - READ THIS)

```
24V Battery
    │
    ├──→ L298N Motor Power Input (both boards)
    │
    └──→ Buck Converter (24V → 5V, 3A minimum)
            │
            ├──→ ESP32 VIN pin
            ├──→ L298N 12V input (logic power)
            └──→ HC-SR04 VCC
```

**During breadboard testing:** Just use USB power for ESP32. Don't connect motors yet.

**For final integration:** You NEED a buck converter to step 24V battery down to 5V.

---

## Ground Rules

**ALL grounds must connect together:**

- ESP32 GND
- MPU6050 GND
- GPS GND
- Ultrasonic GND
- Joystick GND
- Button GND
- Battery GND (through buck converter)
- Both L298N GND pins

Use your breadboard's ground rail to connect them all.

---

## Testing Order (Do This Step-by-Step)

## Phase 1: Sensors Only (No Motors)

1. Connect MPU6050 → `test imu`
2. Connect GPS → `test gps` (go outside)
3. Connect Ultrasonic → `test ultrasonic`
4. Connect Joystick → `test joystick`
5. Connect E-Stop button → Press it, check serial output
6. Connect battery divider → `info` (check voltage reading)

**If ANY sensor fails, stop and fix it before moving on.**

## Phase 2: Motors (USE CAUTION)

1. Connect L298N boards (motors NOT connected yet)
2. Upload code, type `test motors`
3. You should hear clicking from L298N (relays switching)
4. NOW connect actual motors
5. `test motors` again — wheels should spin

**If motors spin the wrong direction:**

- Swap the two wires going to that motor (OUT1 ↔ OUT2 or OUT3 ↔ OUT4)

## Phase 3: Full System

1. Type `info` — everything should say "OK"
2. Leave running for 30 minutes
3. Monitor serial output for crashes/errors

---

## Common Mess-Ups and Fixes

|Problem|You Did This Wrong|Fix|
|---|---|---|
|ESP32 won't boot, stuck in loop|GPIO 12 is HIGH at boot|Add 10kΩ resistor: GPIO 12 → GND|
|`MPU6050 not found`|SDA/SCL swapped or loose|Check blue/yellow wires|
|GPS shows no fix|Inside building|Go outside, wait 2 min|
|Ultrasonic always reads 400cm|ECHO wire wrong pin|Check purple wire on GPIO 18|
|Battery shows 0V|Voltage divider wrong|CHECK YOUR RESISTOR VALUES|
|Motors don't spin|L298N not powered|Check 5V to 12V pin on L298N|
|Motors spin backwards|Wires backwards|Swap motor wires on L298N output|
|MQTT won't connect|Wrong IP in config.h|Run `hostname -I` on your laptop, update MQTT_BROKER|

---

## Visual Cheat Sheet

```text
3.3V Pin → Small sensors (MPU6050, GPS, Joystick)
VIN Pin  → Ultrasonic sensor (needs 5V)
GND      → EVERYTHING'S ground wire
GPIO 21  → Blue wire (MPU6050 SDA)
GPIO 22  → Yellow wire (MPU6050 SCL)
GPIO 16  → Green wire (GPS TX → ESP32 RX)
GPIO 17  → White wire (GPS RX ← ESP32 TX)
GPIO 5   → Orange wire (Ultrasonic TRIG)
GPIO 18  → Purple wire (Ultrasonic ECHO)
GPIO 34  → Joystick X
GPIO 35  → Joystick Y
GPIO 32  → Joystick button
GPIO 33  → E-Stop button
GPIO 36  → Battery voltage divider middle point
GPIO 25  → Left motor speed
GPIO 26  → Left motor direction 1
GPIO 27  → Left motor direction 2
GPIO 14  → Right motor speed
GPIO 12  → Right motor direction 1 (⚠️ must be LOW at boot)
GPIO 13  → Right motor direction 2
```
---

## Final Checklist Before Power-On

-  All sensor VCC pins go to 3.3V (except ultrasonic → VIN)
-  All GND pins connected together
-  MPU6050 on GPIO 21 + 22
-  GPS crossed: GPS TX → ESP32 GPIO 16
-  Ultrasonic TRIG on GPIO 5, ECHO on GPIO 18
-  Joystick X/Y on GPIO 34/35
-  Battery divider: 100kΩ + 15kΩ, middle to GPIO 36
-  E-Stop button: GPIO 33 to GND
-  Motor drivers: Check all 6 pins per L298N
-  WiFi SSID/password correct in config.h
-  MQTT_BROKER IP matches your laptop's IP (`hostname -I`)
# Required Resistors and Capacitors

## Resistors (Must Have)

|Qty|Value|Purpose|Where|
|---|---|---|---|
|1|100kΩ (1/4W)|Battery voltage divider (high side)|Between 24V+ and GPIO 36|
|1|15kΩ (1/4W)|Battery voltage divider (low side)|Between GPIO 36 and GND|
|1|10kΩ (1/4W)|GPIO 12 pull-down (if boot fails)|Between GPIO 12 and GND|

## Capacitors (Highly Recommended)

## Power Supply Decoupling

|Qty|Value|Type|Purpose|Placement|
|---|---|---|---|---|
|1|100µF|Electrolytic 25V+|Buck converter output smoothing|Buck converter output, close to VIN|
|3|100µF|Electrolytic 35V+|Motor power supply smoothing|Near each L298N motor power input|
|5|0.1µF (100nF)|Ceramic|High-frequency noise filtering|Next to every sensor VCC pin|

**Purpose:** Prevents voltage spikes from motors killing your ESP32 and sensors.

## Detailed Shopping List

## For Battery Monitoring (REQUIRED)

text

`1× 100kΩ resistor (brown-black-yellow) - 1/4W or 1/2W 1× 15kΩ resistor (brown-green-orange) - 1/4W or 1/2W`

## For GPIO 12 Boot Fix (OPTIONAL - only if ESP32 won't boot)

text

`1× 10kΩ resistor (brown-black-orange) - 1/4W`

## For Power Stability (HIGHLY RECOMMENDED)
```text
1× 100µF electrolytic capacitor, 25V rated (for ESP32 power) 2× 100µF electrolytic capacitor, 35V rated (for L298N motor drivers) 5× 0.1µF (100nF) ceramic capacitor, 50V rated (for sensors)
```

---

## Where to Place Capacitors

## 1. ESP32 Power Input

```

```

## 2. Each L298N Motor Driver

```
24V Motor Power ──[100µF]── GND
  │
  └── Right at the L298N screw terminals

```
## 3. Every Sensor Power Pin

```
MPU6050:
  VCC ──[0.1µF]── GND  (place it right at the sensor module)

GPS Module:
  VCC ──[0.1µF]── GND

Ultrasonic:
  VCC ──[0.1µF]── GND

Joystick:
  VCC ──[0.1µF]── GND

Buck Converter Output:
  5V ──[0.1µF]── GND

```

---

## Physical Placement Rules

**Electrolytic capacitors (100µF):**

- Have polarity: **Long leg = Positive (+), Short leg = Negative (-)**
    
- ⚠️ **Connect backwards = explosion/fire**
    
- Place within 2cm of the power input they're protecting
    

**Ceramic capacitors (0.1µF):**

- No polarity (can go either direction)
    
- Place AS CLOSE AS POSSIBLE to sensor VCC/GND pins (ideally <5mm)
    
- These filter high-frequency noise that electrolytic caps miss
    

---

## Breadboard Wiring with Capacitors

```text
Power Rail Setup:
                    
Buck Converter 5V Output
    │
    ├─[100µF]─┐           ← ESP32 power smoothing
    │         │
    ├─────────┼─── VIN (ESP32)
    │         │
    │         GND
    │
    ├─[0.1µF]─┐           ← High-freq filtering
    │         │
    └─────────┴─── Power Rail (+)


Each Sensor:
                    
Power Rail (+) ────[0.1µF]──┬── Sensor VCC pin
                            │
                           GND

```
---

## Why You Need These

## Without Capacitors (Bad):

- Motors turn on → Voltage drops for 100ms
- ESP32 brownout resets (crashes)
- GPS loses satellite lock
- IMU gives garbage readings
- Your demo fails in front of professor

## With Capacitors (Good):

- Motors turn on → Capacitors provide current buffer
- Voltage stays stable
- Sensors keep working
- System runs reliably for hours

---

## Testing: Do You Have Enough Capacitance?

**After wiring everything:**

1. Upload code, open serial monitor
2. Type `test motors`
3. **Watch serial output while motors run**

**If you see:**

- `Brownout detector was triggered` → Need MORE capacitance
- `Guru Meditation Error` → Motors crashing ESP32, add 220µF on VIN
- GPS loses fix when motors run → Add cap on GPS VCC
- IMU readings spike → Add cap on MPU6050 VCC


---

## Optional But Nice to Have

|Qty|Value|Purpose|
|---|---|---|
|2|1N4007 Diodes|Flyback protection on motors (prevents voltage spikes)|
|1|220Ω resistor|Status LED current limiting (if you add indicator LED)|

**Motor flyback diode placement:**

```text
        Motor
      ┌────┴───┐
OUT1 ─┤        ├─ OUT2
      │  ┌──┐  │
      └──┤> ├───┘     ← 1N4007 diode (stripe toward positive motor terminal)
```

---

## Absolute Minimum (If Budget Tight)

1. **100kΩ + 15kΩ resistors** (battery monitoring - REQUIRED)
2. **1× 100µF cap on ESP32 VIN** (prevents brownout resets)
3. **1× 0.1µF cap on MPU6050** (prevents IMU crashes during motor operation)

