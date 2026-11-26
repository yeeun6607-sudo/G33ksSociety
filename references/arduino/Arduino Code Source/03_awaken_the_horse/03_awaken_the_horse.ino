#include <Wire.h>
#include <Keyboard.h>

#define WORK_ID "03"

const char EVKEY_HIT  = '6';
const char EVKEY_IDLE = '7';

const uint8_t PIN_SDA  = 2;
const uint8_t PIN_SCL  = 3;
const uint8_t MPU_ADDR = 0x68;

const unsigned long SERIAL_BAUD          = 115200;
const unsigned long STARTUP_KEY_BLOCK_MS = 5000;
const unsigned long DEBUG_INTERVAL_MS    = 100;

const float HIT_THRESHOLD_G          = 1.2;
const unsigned long HIT_LOCKOUT_MS   = 200;
const unsigned long IDLE_TIMEOUT_MS  = 12000;

const unsigned long SAMPLE_INTERVAL_US = 5000;
const uint8_t MPU_SMPLRT_DIV  = 4;
const uint8_t MPU_DLPF_CFG    = 1;
const uint8_t MPU_ACCEL_FS    = 2;
const float   ACCEL_LSB_PER_G = 4096.0;

const uint32_t I2C_CLOCK_HZ          = 100000;
const uint32_t WIRE_TIMEOUT_US       = 25000;
const uint8_t  I2C_ERROR_LIMIT       = 3;
const unsigned long STUCK_MS         = 2000;
const unsigned long MPU_RESET_WAIT_MS = 100;
const unsigned long REINIT_RETRY_MS  = 1000;

const uint8_t REG_SMPLRT_DIV   = 0x19;
const uint8_t REG_CONFIG       = 0x1A;
const uint8_t REG_GYRO_CONFIG  = 0x1B;
const uint8_t REG_ACCEL_CONFIG = 0x1C;
const uint8_t REG_ACCEL_XOUT_H = 0x3B;
const uint8_t REG_PWR_MGMT_1   = 0x6B;
const uint8_t REG_WHO_AM_I     = 0x75;

enum InitState : uint8_t { ST_RESET, ST_WAIT_RESET, ST_RUN, ST_RETRY };
InitState state = ST_RESET;
unsigned long stateMs = 0;
uint8_t i2cErrors = 0;

int16_t ax = 0, ay = 0, az = 0;
int16_t pax = 0, pay = 0, paz = 0;
bool havePrev = false;
float jerkG = 0;
float peakG = 0;
bool saturated = false;
unsigned long lastChangeMs = 0;
uint8_t whoAmI = 0;

bool hitLock = false;
unsigned long lastHitMs = 0;
bool hitSinceIdle = false;

bool debugMode = false;
bool keyboardEnabled = true;
bool startupDone = false;
unsigned long lastSampleUs = 0;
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
  Serial.println(F("# " WORK_ID " awaken_the_horse | d=디버그 k=키보드 h=도움말"));
  Serial.print(F("# debug=")); Serial.print(debugMode);
  Serial.print(F(" keyboard=")); Serial.print(keyboardEnabled);
  Serial.print(F(" sensor=")); Serial.print(state == ST_RUN ? F("ok") : F("init"));
  Serial.print(F(" who=0x")); Serial.println(whoAmI, HEX);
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

bool mpuWrite(uint8_t reg, uint8_t val) {
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(reg);
  Wire.write(val);
  uint8_t err = Wire.endTransmission();
  return err == 0 && !wireTimedOut();
}

bool mpuRead(uint8_t reg, uint8_t* buf, uint8_t n) {
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(reg);
  if (Wire.endTransmission(false) != 0) { wireTimedOut(); return false; }
  uint8_t got = Wire.requestFrom(MPU_ADDR, n);
  if (got != n || wireTimedOut()) {
    while (Wire.available()) Wire.read();
    return false;
  }
  for (uint8_t i = 0; i < n; i++) buf[i] = Wire.read();
  return true;
}

bool mpuConfigure() {
  uint8_t v;
  if (!mpuRead(REG_WHO_AM_I, &v, 1)) return false;
  whoAmI = v;
  if (debugMode && v != 0x68) { Serial.print(F("# WHO_AM_I=0x")); Serial.println(v, HEX); }

  if (!mpuWrite(REG_PWR_MGMT_1, 0x01)) return false;
  if (!mpuWrite(REG_SMPLRT_DIV, MPU_SMPLRT_DIV)) return false;
  if (!mpuWrite(REG_CONFIG, MPU_DLPF_CFG & 0x07)) return false;
  if (!mpuWrite(REG_GYRO_CONFIG, 0x00)) return false;
  if (!mpuWrite(REG_ACCEL_CONFIG, (MPU_ACCEL_FS & 0x03) << 3)) return false;

  if (!mpuRead(REG_ACCEL_CONFIG, &v, 1)) return false;
  if ((v & 0x18) != ((MPU_ACCEL_FS & 0x03) << 3)) return false;
  return true;
}

void requestReinit(const __FlashStringHelper* why) {
  if (debugMode) { Serial.print(F("# 센서 재초기화: ")); Serial.println(why); }
  i2cBusRecover();
  state = ST_RESET;
}

void runInit(unsigned long now) {
  switch (state) {
    case ST_RESET:
      havePrev = false;
      i2cErrors = 0;
      if (mpuWrite(REG_PWR_MGMT_1, 0x80)) {
        stateMs = now;
        state = ST_WAIT_RESET;
      } else {
        if (debugMode) Serial.println(F("# MPU6050 응답 없음"));
        stateMs = now;
        state = ST_RETRY;
      }
      break;

    case ST_WAIT_RESET:
      if (now - stateMs >= MPU_RESET_WAIT_MS) {
        if (mpuConfigure()) {
          if (debugMode) Serial.println(F("# MPU6050 준비 완료"));
          lastChangeMs = now;
          lastSampleUs = micros();
          state = ST_RUN;
        } else {
          if (debugMode) Serial.println(F("# MPU6050 설정 실패"));
          stateMs = now;
          state = ST_RETRY;
        }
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

bool isSat(int16_t v) { return v == 32767 || v == -32768; }

void sample(unsigned long now) {
  uint8_t b[6];
  if (!mpuRead(REG_ACCEL_XOUT_H, b, 6)) {
    if (++i2cErrors >= I2C_ERROR_LIMIT) requestReinit(F("I2C 오류"));
    return;
  }
  i2cErrors = 0;

  int16_t x = (int16_t)((b[0] << 8) | b[1]);
  int16_t y = (int16_t)((b[2] << 8) | b[3]);
  int16_t z = (int16_t)((b[4] << 8) | b[5]);

  if (x != ax || y != ay || z != az) lastChangeMs = now;
  ax = x; ay = y; az = z;
  if (now - lastChangeMs > STUCK_MS) { requestReinit(F("값 고정")); return; }

  if (isSat(x) || isSat(y) || isSat(z)) saturated = true;

  if (!havePrev) {
    pax = x; pay = y; paz = z;
    havePrev = true;
    return;
  }

  float dx = (x - pax) / ACCEL_LSB_PER_G;
  float dy = (y - pay) / ACCEL_LSB_PER_G;
  float dz = (z - paz) / ACCEL_LSB_PER_G;
  pax = x; pay = y; paz = z;
  jerkG = sqrt(dx * dx + dy * dy + dz * dz);
  if (jerkG > peakG) peakG = jerkG;

  if (jerkG >= HIT_THRESHOLD_G && !hitLock) {
    sendEvent(F("HIT"), EVKEY_HIT);
    if (debugMode) { Serial.print(F("# 충격 ")); Serial.print(jerkG, 2); Serial.println('g'); }
    hitLock = true;
    lastHitMs = now;
    hitSinceIdle = true;
  }
}

void printDebug(unsigned long now) {
  Serial.print(F("# "));
  if (state != ST_RUN) { Serial.println(F("센서 초기화 중")); return; }
  Serial.print(F("ax="));    Serial.print(ax / ACCEL_LSB_PER_G, 2);
  Serial.print(F(" ay="));   Serial.print(ay / ACCEL_LSB_PER_G, 2);
  Serial.print(F(" az="));   Serial.print(az / ACCEL_LSB_PER_G, 2);
  Serial.print(F(" d="));    Serial.print(jerkG, 2);
  Serial.print(F(" peak=")); Serial.print(peakG, 2);
  Serial.print(F(" thr="));  Serial.print(HIT_THRESHOLD_G, 2);
  Serial.print(F(" lock=")); Serial.print(hitLock);
  if (saturated) Serial.print(F(" SAT"));
  Serial.print(F(" idleIn="));
  if (hitSinceIdle) {
    unsigned long el = now - lastHitMs;
    Serial.print(el >= IDLE_TIMEOUT_MS ? 0 : (IDLE_TIMEOUT_MS - el) / 1000);
    Serial.print('s');
  } else {
    Serial.print('-');
  }
  Serial.print(F(" key=")); Serial.println(keyboardEnabled && startupDone);
  peakG = 0;
  saturated = false;
}

void setup() {
  Serial.begin(SERIAL_BAUD);
  Keyboard.begin();
  wireBegin();
}

void loop() {
  unsigned long now = millis();

  if (!startupDone && now >= STARTUP_KEY_BLOCK_MS) startupDone = true;

  handleSerial();

  if (state != ST_RUN) {
    runInit(now);
  } else {
    unsigned long us = micros();
    if (us - lastSampleUs >= SAMPLE_INTERVAL_US) {
      lastSampleUs += SAMPLE_INTERVAL_US;
      if (us - lastSampleUs >= SAMPLE_INTERVAL_US) lastSampleUs = us;
      sample(now);
    }
  }

  if (hitLock && now - lastHitMs >= HIT_LOCKOUT_MS) hitLock = false;

  if (hitSinceIdle && now - lastHitMs >= IDLE_TIMEOUT_MS) {
    hitSinceIdle = false;
    sendEvent(F("IDLE"), EVKEY_IDLE);
  }

  if (debugMode && now - lastDebugMs >= DEBUG_INTERVAL_MS) {
    lastDebugMs = now;
    printDebug(now);
  }
}
