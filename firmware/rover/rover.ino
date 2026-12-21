/*
 * Fire Recon rover firmware: drive commands from the dashboard + ultrasonic sweep telemetry.
 *
 * Board: Arduino Uno / Nano (ATmega328P). HC-05 Bluetooth module, L298N-style dual H-bridge, SG90-style
 * servo carrying an HC-SR04 ultrasonic sensor.
 *
 * !!! EDIT THE WIRING SECTION BELOW TO MATCH YOUR ROBOT BEFORE UPLOADING. !!!
 * First test with the WHEELS LIFTED OFF THE GROUND or the motor battery disconnected.
 *
 * Protocol (see HARDWARE_CONTROL.md): newline-terminated JSON lines over the Bluetooth serial link.
 *   in : {"type":"command","leftPct":35,"rightPct":35,"enabled":true,"seq":12}
 *   out: {"type":"telemetry","servoDeg":-40,"distanceCm":36.4}
 *
 * Safety built in:
 *   - Watchdog: motors stop if no valid command arrives for COMMAND_TIMEOUT_MS (browser closed, link lost).
 *   - enabled:false, malformed lines and out-of-range values stop / are ignored; speeds are clamped.
 *   - Forward motion is blocked while the sensor sees an obstacle straight ahead closer than OBSTACLE_STOP_CM.
 *   - Motors are off at power-up until the first valid command.
 * These do not replace a physical emergency stop in the motor power path.
 */
#include <Servo.h>
#include <SoftwareSerial.h>

// ===================== WIRING: edit to match your robot =====================
// Bluetooth (HC-05). Arduino RX pin <- HC-05 TXD. Arduino TX pin -> HC-05 RXD through a 5V->3.3V divider.
// To use the hardware UART instead (pins 0/1, e.g. Mega Serial1), uncomment USE_HARDWARE_SERIAL.
// Unplug the HC-05 TX wire from pin 0 while uploading if you use the hardware UART on an Uno.
const uint8_t PIN_BT_RX = 2;
const uint8_t PIN_BT_TX = 3;
const long    BT_BAUD   = 9600;  // must match the HC-05 data baud rate and the dashboard
// #define USE_HARDWARE_SERIAL

// Motor driver (L298N). Left motor on ENA/IN1/IN2, right motor on ENB/IN3/IN4. ENA/ENB must be PWM pins.
const uint8_t PIN_ENA = 5, PIN_IN1 = 7, PIN_IN2 = 8;
const uint8_t PIN_ENB = 6, PIN_IN3 = 9, PIN_IN4 = 4;
const bool    INVERT_LEFT  = false;  // set true if the left side drives backwards for "forward"
const bool    INVERT_RIGHT = false;  // set true if the right side drives backwards for "forward"

// Ultrasonic sensor on a servo
const uint8_t PIN_SERVO = 11;
const uint8_t PIN_TRIG  = 12;
const uint8_t PIN_ECHO  = 13;
// ============================================================================

// Tuning
const uint8_t       MIN_PWM            = 90;    // lowest PWM that reliably turns your motors (1% command maps here)
const uint8_t       MAX_PWM            = 255;   // lower this to cap the top speed
const unsigned long COMMAND_TIMEOUT_MS = 500;   // watchdog; the dashboard resends every 180 ms while a control is held
const uint8_t       OBSTACLE_STOP_CM   = 15;    // forward motion blocked closer than this
const uint8_t       SERVO_MIN_DEG      = 30;    // sweep limits (90 = straight ahead)
const uint8_t       SERVO_MAX_DEG      = 150;
const uint8_t       SERVO_STEP_DEG     = 10;
const unsigned long SWEEP_STEP_MS      = 150;   // time per sweep step (servo settle + measure)
const unsigned long TELEMETRY_MS       = 250;   // minimum time between telemetry lines

#ifdef USE_HARDWARE_SERIAL
#define BT Serial
#else
SoftwareSerial btSerial(PIN_BT_RX, PIN_BT_TX);
#define BT btSerial
#endif

Servo scanServo;

char lineBuf[96];
uint8_t lineLen = 0;
bool lineOverflow = false;

int targetLeft = 0, targetRight = 0;           // -100..100 as last commanded
unsigned long lastCommandAt = 0;
bool commandActive = false;

int servoAngle = 90;
int servoDir = SERVO_STEP_DEG;
unsigned long lastSweepAt = 0;
unsigned long lastTelemetryAt = 0;
float lastDistanceCm = -1;                     // -1 = no echo on the latest sample
int lastSampleAngle = 90;
bool haveSample = false;

float frontDistanceCm = 999;                   // latest reading while the sensor faces ahead
unsigned long frontSeenAt = 0;

// ---------------------------------------------------------------- motors
void driveMotor(uint8_t en, uint8_t in1, uint8_t in2, int pct, bool invert) {
  if (pct == 0) {
    digitalWrite(in1, LOW);
    digitalWrite(in2, LOW);
    analogWrite(en, 0);
    return;
  }
  bool forward = (pct > 0) != invert;
  digitalWrite(in1, forward ? HIGH : LOW);
  digitalWrite(in2, forward ? LOW : HIGH);
  int mag = abs(pct);
  analogWrite(en, map(mag, 1, 100, MIN_PWM, MAX_PWM));
}

void stopMotors() {
  driveMotor(PIN_ENA, PIN_IN1, PIN_IN2, 0, INVERT_LEFT);
  driveMotor(PIN_ENB, PIN_IN3, PIN_IN4, 0, INVERT_RIGHT);
}

bool frontBlocked() {
  return frontDistanceCm < OBSTACLE_STOP_CM && (millis() - frontSeenAt) < 700;
}

void applyDrive() {
  int left = targetLeft, right = targetRight;
  if (left > 0 && right > 0 && frontBlocked()) { left = 0; right = 0; }  // straight-ahead obstacle
  driveMotor(PIN_ENA, PIN_IN1, PIN_IN2, left, INVERT_LEFT);
  driveMotor(PIN_ENB, PIN_IN3, PIN_IN4, right, INVERT_RIGHT);
}

// ---------------------------------------------------------------- command parsing
// Reads the integer after `"key":` (the dashboard sends compact JSON with no spaces).
bool readInt(const char* line, const char* key, long& out) {
  const char* p = strstr(line, key);
  if (!p) return false;
  p += strlen(key);
  while (*p == ' ' || *p == ':') p++;
  char* end;
  long v = strtol(p, &end, 10);
  if (end == p) return false;
  out = v;
  return true;
}

bool readBool(const char* line, const char* key, bool& out) {
  const char* p = strstr(line, key);
  if (!p) return false;
  p += strlen(key);
  while (*p == ' ' || *p == ':') p++;
  if (strncmp(p, "true", 4) == 0) { out = true; return true; }
  if (strncmp(p, "false", 5) == 0) { out = false; return true; }
  return false;
}

void handleLine(const char* line) {
  if (!strstr(line, "\"type\":\"command\"")) return;
  long left, right;
  bool enabled;
  if (!readInt(line, "\"leftPct\"", left) || !readInt(line, "\"rightPct\"", right) || !readBool(line, "\"enabled\"", enabled)) return;
  if (left < -100 || left > 100 || right < -100 || right > 100) return;  // reject out-of-range instead of guessing
  if (!enabled) { left = 0; right = 0; }
  targetLeft = (int)left;
  targetRight = (int)right;
  lastCommandAt = millis();
  commandActive = (targetLeft != 0 || targetRight != 0);
  applyDrive();
}

// ---------------------------------------------------------------- sensor + telemetry
float measureCm() {
  digitalWrite(PIN_TRIG, LOW);
  delayMicroseconds(3);
  digitalWrite(PIN_TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(PIN_TRIG, LOW);
  unsigned long us = pulseIn(PIN_ECHO, HIGH, 25000UL);  // ~4 m max
  if (us == 0) return -1;
  float cm = us / 58.0f;
  return (cm < 2 || cm > 400) ? -1 : cm;
}

void sendTelemetry() {
  if (!haveSample) return;
  BT.print(F("{\"type\":\"telemetry\",\"servoDeg\":"));
  BT.print(lastSampleAngle - 90);
  if (lastDistanceCm >= 0) {
    BT.print(F(",\"distanceCm\":"));
    BT.print(lastDistanceCm, 1);
  }
  BT.println('}');
  lastTelemetryAt = millis();
}

void sweepStep() {
  // Measure at the current servo position (it has had SWEEP_STEP_MS to settle), then move on.
  lastSampleAngle = servoAngle;
  lastDistanceCm = measureCm();
  haveSample = true;
  if (abs(servoAngle - 90) <= 15) {
    frontDistanceCm = lastDistanceCm < 0 ? 999 : lastDistanceCm;
    frontSeenAt = millis();
  }
  servoAngle += servoDir;
  if (servoAngle >= SERVO_MAX_DEG) { servoAngle = SERVO_MAX_DEG; servoDir = -SERVO_STEP_DEG; }
  if (servoAngle <= SERVO_MIN_DEG) { servoAngle = SERVO_MIN_DEG; servoDir = SERVO_STEP_DEG; }
  scanServo.write(servoAngle);
}

// ---------------------------------------------------------------- setup / loop
void setup() {
  // Motors off first.
  pinMode(PIN_ENA, OUTPUT); pinMode(PIN_IN1, OUTPUT); pinMode(PIN_IN2, OUTPUT);
  pinMode(PIN_ENB, OUTPUT); pinMode(PIN_IN3, OUTPUT); pinMode(PIN_IN4, OUTPUT);
  stopMotors();
  pinMode(PIN_TRIG, OUTPUT);
  pinMode(PIN_ECHO, INPUT);
  scanServo.attach(PIN_SERVO);
  scanServo.write(servoAngle);
  BT.begin(BT_BAUD);
}

void loop() {
  // Read Bluetooth bytes into a line buffer.
  while (BT.available()) {
    char c = (char)BT.read();
    if (c == '\n') {
      if (!lineOverflow && lineLen > 0) {
        lineBuf[lineLen] = '\0';
        handleLine(lineBuf);
        // SoftwareSerial cannot receive while it transmits, so send telemetry right after a command line
        // has been received (the next command is ~100 ms away) instead of at arbitrary times.
        if (millis() - lastTelemetryAt >= TELEMETRY_MS) sendTelemetry();
      }
      lineLen = 0;
      lineOverflow = false;
    } else if (c != '\r') {
      if (lineLen < sizeof(lineBuf) - 1) lineBuf[lineLen++] = c;
      else lineOverflow = true;
    }
  }

  unsigned long now = millis();

  // Watchdog: stop if commands stopped arriving.
  if (commandActive && now - lastCommandAt > COMMAND_TIMEOUT_MS) {
    targetLeft = 0;
    targetRight = 0;
    commandActive = false;
    stopMotors();
  }

  // Obstacle guard also re-evaluated as new sensor data arrives.
  if (commandActive) applyDrive();

  // Sweep and measure on a timer (pulseIn blocks up to 25 ms, well inside the watchdog window).
  if (now - lastSweepAt >= SWEEP_STEP_MS) {
    lastSweepAt = now;
    sweepStep();
  }

  // Idle telemetry: when no commands are arriving nothing can be lost by transmitting.
  if (!commandActive && now - lastCommandAt > 300 && now - lastTelemetryAt >= TELEMETRY_MS) sendTelemetry();
}
