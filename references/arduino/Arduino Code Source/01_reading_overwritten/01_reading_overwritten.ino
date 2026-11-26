#include <Wire.h>
#include <Keyboard.h>
#include <VL53L0X.h>

#define WORK_ID "01"

const char EVKEY_NEXT = '1';
const char EVKEY_PREV = '2';
const char EVKEY_IDLE = '3';

const uint8_t PIN_XSHUT_L = 4;
const uint8_t PIN_XSHUT_R = 5;
const uint8_t PIN_SDA     = 2;
const uint8_t PIN_SCL     = 3;
const uint8_t ADDR_L      = 0x30;

const unsigned long SERIAL_BAUD          = 115200;
const unsigned long STARTUP_KEY_BLOCK_MS = 5000;
const unsigned long DEBUG_INTERVAL_MS    = 100;

const unsigned long IDLE_TIMEOUT_MS      = 12000;

const uint16_t HAND_DROP_MM      = 150;
const uint16_t HAND_MAX_MM       = 800;
const uint16_t HAND_HYST_MM      = 30;
const float    BASE_SLOW_ALPHA   = 0.005;
const float    BASE_FAST_ALPHA   = 0.2;
const unsigned long HAND_STUCK_RECAL_MS = 30000;

const unsigned long SWIPE_WINDOW_MS  = 500;
const unsigned long SWIPE_LOCKOUT_MS = 700;

const uint16_t RANGE_MAX_MM          = 2000;
const uint32_t TIMING_BUDGET_US      = 20000;
const uint16_t SENSOR_IO_TIMEOUT_MS  = 100;
const unsigned long SENSOR_POLL_MS   = 2;

const uint32_t I2C_CLOCK_HZ          = 100000;
const uint32_t WIRE_TIMEOUT_US       = 25000;
const unsigned long SENSOR_STALE_MS  = 500;
const uint8_t  I2C_ERROR_LIMIT       = 5;
const unsigned long XSHUT_OFF_MS     = 10;
const unsigned long XSHUT_BOOT_MS    = 10;
const unsigned long REINIT_RETRY_MS  = 1000;

enum Side : uint8_t { SIDE_NONE, SIDE_L, SIDE_R };

struct Channel {
  VL53L0X dev;
  uint8_t xshutPin;
  Side side;
  uint16_t raw;
  uint16_t dist;
  float base;
  bool seeded;
  bool hand;
  unsigned long handSinceMs;
  unsigned long lastDataMs;
};

Channel chL = { VL53L0X(), PIN_XSHUT_L, SIDE_L, 0, 0, 0, false, false, 0, 0 };
Channel chR = { VL53L0X(), PIN_XSHUT_R, SIDE_R, 0, 0, 0, false, false, 0, 0 };

enum InitState : uint8_t { ST_RESET, ST_WAIT_OFF, ST_WAIT_L, ST_WAIT_R, ST_RUN, ST_RETRY };
InitState state = ST_RESET;
unsigned long stateMs = 0;
uint8_t i2cErrors = 0;

Side pendingSide = SIDE_NONE;
unsigned long pendingMs = 0;
bool lockout = false;
unsigned long lockoutMs = 0;

bool swipedSinceIdle = false;
unsigned long lastSwipeMs = 0;

bool debugMode = false;
bool keyboardEnabled = true;
bool startupDone = false;
unsigned long lastPollMs = 0;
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
  Serial.println(F("# " WORK_ID " reading_overwritten | d=디버그 k=키보드 r=재보정 h=도움말"));
  Serial.print(F("# debug=")); Serial.print(debugMode);
  Serial.print(F(" keyboard=")); Serial.print(keyboardEnabled);
  Serial.print(F(" sensor=")); Serial.println(state == ST_RUN ? F("ok") : F("init"));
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
      chL.seeded = false; chL.hand = false;
      chR.seeded = false; chR.hand = false;
      Serial.println(F("# 기준값 재측정"));
    } else if (c == 'h' || c == 'H' || c == '?') {
      printHelp();
    }
  }
}

void wireBegin() {
  Wire.begin();
  Wire.setClock(I2C_CLOCK_HZ);
  Wire.setWireTimeout(WIRE_TIMEOUT_US, true);
}

bool wireTimedOut() {
  if (Wire.getWireTimeoutFlag()) {
    Wire.clearWireTimeoutFlag();
    return true;
  }
  return false;
}

void i2cBusRecover() {
  Wire.end();
  digitalWrite(PIN_SDA, LOW); pinMode(PIN_SDA, INPUT);
  digitalWrite(PIN_SCL, LOW); pinMode(PIN_SCL, INPUT);
  for (uint8_t i = 0; i < 9; i++) {
    pinMode(PIN_SCL, OUTPUT); delayMicroseconds(5);
    pinMode(PIN_SCL, INPUT);  delayMicroseconds(5);
  }
  pinMode(PIN_SDA, OUTPUT); delayMicroseconds(5);
  pinMode(PIN_SCL, INPUT);  delayMicroseconds(5);
  pinMode(PIN_SDA, INPUT);  delayMicroseconds(5);
  wireBegin();
}

void xshutOff(uint8_t pin) {
  digitalWrite(pin, LOW);
  pinMode(pin, OUTPUT);
}

void xshutOn(uint8_t pin) {
  pinMode(pin, INPUT);
}

bool startSensor(Channel& c, bool changeAddr) {
  c.dev = VL53L0X();
  c.dev.setBus(&Wire);
  c.dev.setTimeout(SENSOR_IO_TIMEOUT_MS);
  if (!c.dev.init()) return false;
  if (changeAddr) {
    c.dev.setAddress(ADDR_L);
    if (c.dev.last_status != 0) return false;
  }
  if (!c.dev.setMeasurementTimingBudget(TIMING_BUDGET_US)) return false;
  c.dev.startContinuous();
  if (c.dev.last_status != 0 || wireTimedOut()) return false;
  c.seeded = false;
  c.hand = false;
  c.lastDataMs = millis();
  return true;
}

void resetDetection() {
  chL.hand = false;
  chR.hand = false;
  pendingSide = SIDE_NONE;
}

void requestReinit(const __FlashStringHelper* why) {
  if (debugMode) { Serial.print(F("# 센서 재초기화: ")); Serial.println(why); }
  resetDetection();
  i2cBusRecover();
  state = ST_RESET;
}

void runInit(unsigned long now) {
  switch (state) {
    case ST_RESET:
      xshutOff(PIN_XSHUT_L);
      xshutOff(PIN_XSHUT_R);
      i2cErrors = 0;
      stateMs = now;
      state = ST_WAIT_OFF;
      break;

    case ST_WAIT_OFF:
      if (now - stateMs >= XSHUT_OFF_MS) {
        xshutOn(PIN_XSHUT_L);
        stateMs = now;
        state = ST_WAIT_L;
      }
      break;

    case ST_WAIT_L:
      if (now - stateMs >= XSHUT_BOOT_MS) {
        if (!startSensor(chL, true)) {
          if (debugMode) Serial.println(F("# 센서 L 초기화 실패"));
          stateMs = now; state = ST_RETRY;
          break;
        }
        xshutOn(PIN_XSHUT_R);
        stateMs = millis();
        state = ST_WAIT_R;
      }
      break;

    case ST_WAIT_R:
      if (now - stateMs >= XSHUT_BOOT_MS) {
        if (!startSensor(chR, false)) {
          if (debugMode) Serial.println(F("# 센서 R 초기화 실패"));
          stateMs = now; state = ST_RETRY;
          break;
        }
        if (debugMode) Serial.println(F("# 센서 L/R 준비 완료"));
        state = ST_RUN;
      }
      break;

    case ST_RETRY:
      if (now - stateMs >= REINIT_RETRY_MS) {
        i2cBusRecover();
        state = ST_RESET;
      }
      break;

    case ST_RUN:
      break;
  }
}

void onHandRise(Side side, unsigned long now) {
  if (lockout) return;

  if (pendingSide != SIDE_NONE && pendingSide != side && now - pendingMs <= SWIPE_WINDOW_MS) {
    unsigned long gap = now - pendingMs;
    if (pendingSide == SIDE_R) sendEvent(F("NEXT"), EVKEY_NEXT);
    else                       sendEvent(F("PREV"), EVKEY_PREV);
    if (debugMode) { Serial.print(F("# 간격 ")); Serial.print(gap); Serial.println(F("ms")); }
    pendingSide = SIDE_NONE;
    lockout = true;
    lockoutMs = now;
    lastSwipeMs = now;
    swipedSinceIdle = true;
  } else {
    pendingSide = side;
    pendingMs = now;
  }
}

void updateChannel(Channel& c, unsigned long now) {
  float d = c.dist;
  if (!c.seeded) {
    c.base = d;
    c.seeded = true;
  }

  bool near;
  if (c.hand) {
    near = (d < c.base - HAND_DROP_MM + HAND_HYST_MM) && (c.dist < HAND_MAX_MM + HAND_HYST_MM);
  } else {
    near = (d < c.base - HAND_DROP_MM) && (c.dist < HAND_MAX_MM);
  }

  if (near) {
    if (!c.hand) {
      c.hand = true;
      c.handSinceMs = now;
      onHandRise(c.side, now);
    } else if (now - c.handSinceMs > HAND_STUCK_RECAL_MS) {
      c.base = d;
      c.hand = false;
      if (debugMode) { Serial.print(c.side == SIDE_L ? F("# L") : F("# R")); Serial.println(F(" 강제 재보정")); }
    }
  } else {
    c.hand = false;
    if (d > c.base) c.base += (d - c.base) * BASE_FAST_ALPHA;
    else            c.base += (d - c.base) * BASE_SLOW_ALPHA;
  }
}

void pollSensor(Channel& c, unsigned long now) {
  uint8_t st = c.dev.readReg(VL53L0X::RESULT_INTERRUPT_STATUS);
  if (c.dev.last_status != 0 || wireTimedOut()) { i2cErrors++; return; }
  if ((st & 0x07) == 0) return;

  uint16_t r = c.dev.readRangeContinuousMillimeters();
  if (c.dev.timeoutOccurred() || c.dev.last_status != 0 || wireTimedOut()) { i2cErrors++; return; }
  i2cErrors = 0;

  c.raw = r;
  c.dist = (r > RANGE_MAX_MM) ? RANGE_MAX_MM : r;
  c.lastDataMs = now;
  updateChannel(c, now);
}

void printChannel(const Channel& c) {
  Serial.print(c.side == SIDE_L ? F("L d=") : F("R d="));
  Serial.print(c.dist);
  Serial.print(F(" raw="));  Serial.print(c.raw);
  Serial.print(F(" base=")); Serial.print((long)c.base);
  Serial.print(F(" hand=")); Serial.print(c.hand);
}

void printDebug(unsigned long now) {
  Serial.print(F("# "));
  if (state != ST_RUN) { Serial.println(F("센서 초기화 중")); return; }
  printChannel(chL);
  Serial.print(F(" | "));
  printChannel(chR);
  Serial.print(F(" | pend="));
  Serial.print(pendingSide == SIDE_L ? 'L' : pendingSide == SIDE_R ? 'R' : '-');
  Serial.print(F(" lock=")); Serial.print(lockout);
  Serial.print(F(" idleIn="));
  if (swipedSinceIdle) {
    unsigned long el = now - lastSwipeMs;
    Serial.print(el >= IDLE_TIMEOUT_MS ? 0 : (IDLE_TIMEOUT_MS - el) / 1000);
    Serial.print('s');
  } else {
    Serial.print('-');
  }
  Serial.print(F(" key=")); Serial.println(keyboardEnabled && startupDone);
}

void setup() {
  xshutOff(PIN_XSHUT_L);
  xshutOff(PIN_XSHUT_R);

  Serial.begin(SERIAL_BAUD);
  Keyboard.begin();
  wireBegin();
  stateMs = millis();
}

void loop() {
  unsigned long now = millis();

  if (!startupDone && now >= STARTUP_KEY_BLOCK_MS) startupDone = true;

  handleSerial();

  if (state != ST_RUN) {
    runInit(now);
  } else if (now - lastPollMs >= SENSOR_POLL_MS) {
    lastPollMs = now;
    pollSensor(chL, now);
    pollSensor(chR, now);
    now = millis();

    if (i2cErrors >= I2C_ERROR_LIMIT) {
      requestReinit(F("I2C 오류"));
    } else if (now - chL.lastDataMs > SENSOR_STALE_MS || now - chR.lastDataMs > SENSOR_STALE_MS) {
      requestReinit(F("데이터 없음"));
    }
  }

  if (pendingSide != SIDE_NONE && now - pendingMs > SWIPE_WINDOW_MS) pendingSide = SIDE_NONE;

  if (lockout && now - lockoutMs >= SWIPE_LOCKOUT_MS) lockout = false;

  if (swipedSinceIdle && now - lastSwipeMs >= IDLE_TIMEOUT_MS) {
    swipedSinceIdle = false;
    sendEvent(F("IDLE"), EVKEY_IDLE);
  }

  if (debugMode && now - lastDebugMs >= DEBUG_INTERVAL_MS) {
    lastDebugMs = now;
    printDebug(now);
  }
}
