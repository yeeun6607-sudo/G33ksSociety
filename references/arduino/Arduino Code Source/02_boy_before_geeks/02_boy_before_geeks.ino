#include <Keyboard.h>
#include <CapacitiveSensor.h>

#define WORK_ID "02"

const char EVKEY_START = '4';
const char EVKEY_END   = '5';

const uint8_t PIN_SEND = 4;
const uint8_t PIN_RECV = 5;

const unsigned long SERIAL_BAUD          = 115200;
const unsigned long STARTUP_KEY_BLOCK_MS = 5000;
const unsigned long DEBUG_INTERVAL_MS    = 100;

const uint8_t  CAP_SAMPLES        = 30;
const uint8_t  CAP_AVG_COUNT      = 4;
const unsigned long CAP_INTERVAL_MS = 10;
const unsigned long CAP_TIMEOUT_MS  = 250;
const uint8_t  CAP_ERROR_LIMIT    = 5;

const float TOUCH_ON_RATIO     = 1.0;
const long  TOUCH_ON_MIN_DIFF  = 200;
const float TOUCH_OFF_RATIO    = 0.5;
const long  TOUCH_OFF_MIN_DIFF = 100;

const unsigned long END_DELAY_MS       = 700;
const unsigned long TOUCH_STUCK_RECAL_MS = 30000;

const float BASE_SLOW_ALPHA = 0.01;
const float BASE_FAST_ALPHA = 0.3;

CapacitiveSensor cap(PIN_SEND, PIN_RECV);

long rawVal = 0;
long avgBuf[16];
uint8_t avgIdx = 0;
float avgVal = 0;
float base = 0;
bool seeded = false;
uint8_t capErrors = 0;
unsigned long measureMs = 0;

bool touch = false;
unsigned long touchSinceMs = 0;
unsigned long lastTouchMs = 0;
bool session = false;

bool debugMode = false;
bool keyboardEnabled = true;
bool startupDone = false;
unsigned long lastMeasureMs = 0;
unsigned long lastDebugMs = 0;

void sendEvent(const __FlashStringHelper* name, char key) {
  Serial.print(F(WORK_ID ","));
  Serial.println(name);
  if (keyboardEnabled && startupDone) {
    Keyboard.write(key);
  } else if (debugMode) {
    Serial.println(startupDone ? F("# 키 생략: 키보드 꺼짐") : F("# 키 생략: 시작 5초 대기"));
  }
}

void printHelp() {
  Serial.println(F("# " WORK_ID " boy_before_geeks | d=디버그 k=키보드 r=재보정 h=도움말"));
  Serial.print(F("# debug=")); Serial.print(debugMode);
  Serial.print(F(" keyboard=")); Serial.println(keyboardEnabled);
}

void handleSerial() {
  while (Serial.available() > 0) {
    char c = Serial.read();
    if (c == 'd' || c == 'D') {
      debugMode = !debugMode;
      Serial.println(debugMode ? F("# debug on") : F("# debug off"));
    } else if (c == 'k' || c == 'K') {
      keyboardEnabled = !keyboardEnabled;
      Serial.println(keyboardEnabled ? F("# keyboard on") : F("# keyboard off"));
    } else if (c == 'r' || c == 'R') {
      seeded = false;
      Serial.println(F("# 기준값 재측정"));
    } else if (c == 'h' || c == 'H' || c == '?') {
      printHelp();
    }
  }
}

void capInit() {
  cap = CapacitiveSensor(PIN_SEND, PIN_RECV);
  cap.set_CS_Timeout_Millis(CAP_TIMEOUT_MS);
  cap.set_CS_AutocaL_Millis(0xFFFFFFFF);
  capErrors = 0;
}

float onDiff()  { return max(base * TOUCH_ON_RATIO,  (float)TOUCH_ON_MIN_DIFF); }
float offDiff() { return max(base * TOUCH_OFF_RATIO, (float)TOUCH_OFF_MIN_DIFF); }

void endSession() {
  if (session) {
    session = false;
    sendEvent(F("END"), EVKEY_END);
  }
}

void measure(unsigned long now) {
  unsigned long t0 = millis();
  long r = cap.capacitiveSensorRaw(CAP_SAMPLES);
  measureMs = millis() - t0;
  now = millis();

  if (r < 0) {
    touch = false;
    if (++capErrors >= CAP_ERROR_LIMIT) {
      if (debugMode) Serial.println(F("# 측정 실패 반복 → 센서 재초기화"));
      capInit();
    }
    return;
  }
  capErrors = 0;
  rawVal = r;

  uint8_t n = CAP_AVG_COUNT < 1 ? 1 : (CAP_AVG_COUNT > 16 ? 16 : CAP_AVG_COUNT);
  if (!seeded) {
    for (uint8_t i = 0; i < n; i++) avgBuf[i] = r;
  }
  avgBuf[avgIdx] = r;
  avgIdx = (avgIdx + 1) % n;
  long sum = 0;
  for (uint8_t i = 0; i < n; i++) sum += avgBuf[i];
  avgVal = (float)sum / n;

  if (!seeded) {
    base = avgVal;
    seeded = true;
    touch = false;
  }

  float diff = avgVal - base;
  if (!touch && diff >= onDiff()) {
    touch = true;
    touchSinceMs = now;
  } else if (touch && diff < offDiff()) {
    touch = false;
  }

  if (touch) {
    lastTouchMs = now;
    if (!session) {
      session = true;
      sendEvent(F("START"), EVKEY_START);
    }
    if (now - touchSinceMs > TOUCH_STUCK_RECAL_MS) {
      base = avgVal;
      touch = false;
      if (debugMode) Serial.println(F("# 강제 재보정"));
      endSession();
    }
  } else {
    if (avgVal < base)  base += (avgVal - base) * BASE_FAST_ALPHA;
    else if (!session)  base += (avgVal - base) * BASE_SLOW_ALPHA;
  }
}

void printDebug(unsigned long now) {
  Serial.print(F("# raw="));  Serial.print(rawVal);
  Serial.print(F(" avg="));   Serial.print((long)avgVal);
  Serial.print(F(" base="));  Serial.print((long)base);
  Serial.print(F(" diff="));  Serial.print((long)(avgVal - base));
  Serial.print(F(" on>="));   Serial.print((long)onDiff());
  Serial.print(F(" off<"));   Serial.print((long)offDiff());
  Serial.print(F(" touch=")); Serial.print(touch);
  Serial.print(F(" session=")); Serial.print(session);
  Serial.print(F(" t="));     Serial.print(measureMs);
  Serial.print(F("ms err=")); Serial.print(capErrors);
  Serial.print(F(" key="));   Serial.println(keyboardEnabled && startupDone);
  (void)now;
}

void setup() {
  Serial.begin(SERIAL_BAUD);
  Keyboard.begin();
  capInit();
}

void loop() {
  unsigned long now = millis();

  if (!startupDone && now >= STARTUP_KEY_BLOCK_MS) startupDone = true;

  handleSerial();

  if (now - lastMeasureMs >= CAP_INTERVAL_MS) {
    lastMeasureMs = now;
    measure(now);
    now = millis();
  }

  if (session && !touch && now - lastTouchMs >= END_DELAY_MS) {
    endSession();
  }

  if (debugMode && now - lastDebugMs >= DEBUG_INTERVAL_MS) {
    lastDebugMs = now;
    printDebug(now);
  }
}
