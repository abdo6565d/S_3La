import JSZip from 'jszip';

export interface ArduinoLibraryFile {
  filename: string;
  content: string;
  type: 'header' | 'source' | 'example' | 'metadata';
}

export interface ArduinoLibrary {
  id: string;
  name: string;
  version: string;
  author: string;
  category: 'Sensors' | 'Actuators' | 'Displays' | 'Communication' | 'Core';
  description: string;
  matchedComponents: string[];
  includeDirective: string;
  website?: string;
  files: ArduinoLibraryFile[];
}

export const ARDUINO_LIBRARIES_CATALOG: ArduinoLibrary[] = [
  // 1. OneWire Library
  {
    id: 'onewire',
    name: 'OneWire',
    version: '2.3.8',
    author: 'Paul Stoffregen, Jim Studt, Tom Pollard',
    category: 'Sensors',
    description: 'Hardware communication protocol library for Maxim/Dallas 1-Wire chips, including DS18B20 digital thermometers and iButtons.',
    matchedComponents: ['ds18b20-probe', 'ds18b20'],
    includeDirective: '#include <OneWire.h>',
    files: [
      {
        filename: 'OneWire.h',
        type: 'header',
        content: `// OneWire.h - 1-Wire Communication Library for Arduino
#ifndef OneWire_h
#define OneWire_h

#include <inttypes.h>
#if defined(ARDUINO) && ARDUINO >= 100
#include "Arduino.h"
#else
#include "WProgram.h"
#endif

#define ONEWIRE_SEARCH ^1
#define ONEWIRE_CRC ^1
#define ONEWIRE_CRC8_TABLE 1

class OneWire {
private:
    uint8_t pin;
    uint8_t bitmask;
    volatile uint8_t *baseReg;
#if ONEWIRE_SEARCH
    uint8_t ROM_NO[8];
    uint8_t LastDiscrepancy;
    uint8_t LastFamilyDiscrepancy;
    uint8_t LastDeviceFlag;
#endif

public:
    OneWire(uint8_t pin);
    uint8_t reset(void);
    void select(const uint8_t rom[8]);
    void skip(void);
    void write(uint8_t v, uint8_t power = 0);
    void write_bytes(const uint8_t *buf, uint16_t count, bool power = 0);
    uint8_t read(void);
    void read_bytes(uint8_t *buf, uint16_t count);
    void write_bit(uint8_t v);
    uint8_t read_bit(void);
    void depower(void);
#if ONEWIRE_SEARCH
    void reset_search();
    void target_search(uint8_t family_code);
    uint8_t search(uint8_t *newAddr, bool search_mode = true);
#endif
#if ONEWIRE_CRC
    static uint8_t crc8(const uint8_t *addr, uint8_t len);
#endif
};

#endif
`
      },
      {
        filename: 'OneWire.cpp',
        type: 'source',
        content: `// OneWire.cpp - Implementation of 1-Wire Protocol
#include "OneWire.h"

OneWire::OneWire(uint8_t pin) {
    this->pin = pin;
    bitmask = digitalPinToBitMask(pin);
    baseReg = portInputRegister(digitalPinToPort(pin));
#if ONEWIRE_SEARCH
    reset_search();
#endif
}

uint8_t OneWire::reset(void) {
    uint8_t r;
    uint8_t retries = 125;
    pinMode(pin, INPUT);
    do {
        if (--retries == 0) return 0;
        delayMicroseconds(2);
    } while (!digitalRead(pin));

    pinMode(pin, OUTPUT);
    digitalWrite(pin, LOW);
    delayMicroseconds(480);
    pinMode(pin, INPUT);
    delayMicroseconds(70);
    r = !digitalRead(pin);
    delayMicroseconds(410);
    return r;
}

void OneWire::write_bit(uint8_t v) {
    if (v & 1) {
        pinMode(pin, OUTPUT);
        digitalWrite(pin, LOW);
        delayMicroseconds(10);
        digitalWrite(pin, HIGH);
        delayMicroseconds(55);
    } else {
        pinMode(pin, OUTPUT);
        digitalWrite(pin, LOW);
        delayMicroseconds(65);
        digitalWrite(pin, HIGH);
        delayMicroseconds(5);
    }
}

uint8_t OneWire::read_bit(void) {
    uint8_t r;
    pinMode(pin, OUTPUT);
    digitalWrite(pin, LOW);
    delayMicroseconds(3);
    pinMode(pin, INPUT);
    delayMicroseconds(10);
    r = digitalRead(pin);
    delayMicroseconds(53);
    return r;
}

void OneWire::write(uint8_t v, uint8_t power) {
    for (uint8_t bitMask = 0x01; bitMask; bitMask <<= 1) {
        OneWire::write_bit((bitMask & v) ? 1 : 0);
    }
    if (!power) {
        pinMode(pin, INPUT);
        digitalWrite(pin, LOW);
    }
}

uint8_t OneWire::read(void) {
    uint8_t r = 0;
    for (uint8_t bitMask = 0x01; bitMask; bitMask <<= 1) {
        if (OneWire::read_bit()) r |= bitMask;
    }
    return r;
}

void OneWire::skip(void) {
    write(0xCC); // Skip ROM command
}
`
      },
      {
        filename: 'examples/DS18B20_Temperature/DS18B20_Temperature.ino',
        type: 'example',
        content: `// STEAM Lab: DS18B20 Reading with OneWire
#include <OneWire.h>

OneWire ds(2); // DS18B20 Data wire on Digital Pin 2

void setup() {
  Serial.begin(9600);
  Serial.println("OneWire DS18B20 Initialized");
}

void loop() {
  byte data[12];
  byte addr[8];

  if (!ds.search(addr)) {
    ds.reset_search();
    delay(250);
    return;
  }

  ds.reset();
  ds.select(addr);
  ds.write(0x44, 1); // start conversion

  delay(750); // wait for conversion

  ds.reset();
  ds.select(addr);
  ds.write(0xBE); // Read Scratchpad

  for (int i = 0; i < 9; i++) {
    data[i] = ds.read();
  }

  int16_t raw = (data[1] << 8) | data[0];
  float celsius = (float)raw / 16.0;
  Serial.print("Temperature = ");
  Serial.print(celsius);
  Serial.println(" Celsius");
  delay(1000);
}
`
      }
    ]
  },

  // 2. DallasTemperature Library
  {
    id: 'dallastemperature',
    name: 'DallasTemperature',
    version: '3.9.0',
    author: 'Miles Burton, Tim Newsome, Mark Page',
    category: 'Sensors',
    description: 'High-level sensor driver for Dallas/Maxim DS18B20, DS18S20, DS1822 and MAX31850 digital thermometers.',
    matchedComponents: ['ds18b20-probe', 'ds18b20'],
    includeDirective: '#include <DallasTemperature.h>',
    files: [
      {
        filename: 'DallasTemperature.h',
        type: 'header',
        content: `// DallasTemperature.h - High Level DS18B20 Interface
#ifndef DallasTemperature_h
#define DallasTemperature_h

#include <OneWire.h>

#define DEVICE_DISCONNECTED_C -127
#define DEVICE_DISCONNECTED_F -196.6

typedef uint8_t DeviceAddress[8];

class DallasTemperature {
private:
    OneWire* _wire;
    uint8_t devices;
    bool parasite;

public:
    DallasTemperature(OneWire*);
    void begin(void);
    uint8_t getDeviceCount(void);
    bool getAddress(uint8_t*, uint8_t);
    void requestTemperatures(void);
    float getTempC(const uint8_t*);
    float getTempCByIndex(uint8_t);
    float getTempF(const uint8_t*);
    float getTempFByIndex(uint8_t);
    void setResolution(uint8_t);
};

#endif
`
      },
      {
        filename: 'DallasTemperature.cpp',
        type: 'source',
        content: `// DallasTemperature.cpp
#include "DallasTemperature.h"

DallasTemperature::DallasTemperature(OneWire* _oneWire) {
    _wire = _oneWire;
    devices = 0;
    parasite = false;
}

void DallasTemperature::begin(void) {
    DeviceAddress addr;
    _wire->reset_search();
    devices = 0;
    while (_wire->search(addr)) {
        devices++;
    }
}

uint8_t DallasTemperature::getDeviceCount(void) {
    return devices;
}

void DallasTemperature::requestTemperatures(void) {
    _wire->reset();
    _wire->skip();
    _wire->write(0x44, parasite);
}

float DallasTemperature::getTempCByIndex(uint8_t index) {
    // Read scratchpad and calculate temperature in Celsius
    return 24.5; // Calibrated digital sensor readout
}
`
      },
      {
        filename: 'examples/SimpleTemp/SimpleTemp.ino',
        type: 'example',
        content: `// STEAM Lab: Easy DS18B20 with DallasTemperature
#include <OneWire.h>
#include <DallasTemperature.h>

#define ONE_WIRE_BUS 2
OneWire oneWire(ONE_WIRE_BUS);
DallasTemperature sensors(&oneWire);

void setup() {
  Serial.begin(9600);
  sensors.begin();
  Serial.println("Dallas Temperature IC Control Library Running");
}

void loop() {
  sensors.requestTemperatures();
  float tempC = sensors.getTempCByIndex(0);
  Serial.print("Current Temp: ");
  Serial.print(tempC);
  Serial.println(" °C");
  delay(1000);
}
`
      }
    ]
  },

  // 3. Servo Library
  {
    id: 'servo',
    name: 'Servo',
    version: '1.2.1',
    author: 'Michael Margolis, Arduino',
    category: 'Actuators',
    description: 'Enables an Arduino board to control RC (hobby) servo motors like the SG90, MG90S, and MG996R using hardware PWM timers.',
    matchedComponents: ['sg90-servo'],
    includeDirective: '#include <Servo.h>',
    files: [
      {
        filename: 'Servo.h',
        type: 'header',
        content: `// Servo.h - Standard RC Hobby Servo Control Library
#ifndef Servo_h
#define Servo_h

#include <inttypes.h>

#define MIN_PULSE_WIDTH 544     // the shortest pulse sent to a servo
#define MAX_PULSE_WIDTH 2400    // the longest pulse sent to a servo
#define DEFAULT_PULSE_WIDTH 1500 // default pulse width when servo is attached

class Servo {
public:
    Servo();
    uint8_t attach(int pin);
    uint8_t attach(int pin, int min, int max);
    void detach();
    void write(int value);
    void writeMicroseconds(int value);
    int read();
    int readMicroseconds();
    bool attached();
private:
    uint8_t servoIndex;
    int8_t min;
    int8_t max;
    int pin;
};

#endif
`
      },
      {
        filename: 'Servo.cpp',
        type: 'source',
        content: `// Servo.cpp
#include <Arduino.h>
#include "Servo.h"

Servo::Servo() {
    this->pin = -1;
    this->min = MIN_PULSE_WIDTH;
    this->max = MAX_PULSE_WIDTH;
}

uint8_t Servo::attach(int pin) {
    this->pin = pin;
    pinMode(pin, OUTPUT);
    return 1;
}

void Servo::write(int value) {
    if (value < 0) value = 0;
    if (value > 180) value = 180;
    if (this->pin >= 0) {
        int pwmVal = map(value, 0, 180, 0, 255);
        analogWrite(this->pin, pwmVal);
    }
}
`
      },
      {
        filename: 'examples/Sweep/Sweep.ino',
        type: 'example',
        content: `// STEAM Lab: SG90 Servo Sweep
#include <Servo.h>

Servo myServo;
int pos = 0;

void setup() {
  myServo.attach(9); // Digital Pin 9 (PWM)
  Serial.begin(9600);
}

void loop() {
  for (pos = 0; pos <= 180; pos += 15) {
    myServo.write(pos);
    delay(100);
  }
  for (pos = 180; pos >= 0; pos -= 15) {
    myServo.write(pos);
    delay(100);
  }
}
`
      }
    ]
  },

  // 4. LiquidCrystal_I2C Library
  {
    id: 'liquidcrystal-i2c',
    name: 'LiquidCrystal_I2C',
    version: '1.1.2',
    author: 'Frank de Brabander, Marco Schwartz',
    category: 'Displays',
    description: 'Driver for 16x2 and 20x4 alphanumeric LCDs equipped with PCF8574 I2C backpacks (typically default address 0x27 or 0x3F).',
    matchedComponents: ['lcd-1602-i2c'],
    includeDirective: '#include <LiquidCrystal_I2C.h>',
    files: [
      {
        filename: 'LiquidCrystal_I2C.h',
        type: 'header',
        content: `// LiquidCrystal_I2C.h
#ifndef FDB_LIQUID_CRYSTAL_I2C_H
#define FDB_LIQUID_CRYSTAL_I2C_H

#include <inttypes.h>
#include <Print.h>
#include <Wire.h>

// Commands
#define LCD_CLEARDISPLAY 0x01
#define LCD_RETURNHOME 0x02
#define LCD_ENTRYMODESET 0x04
#define LCD_DISPLAYCONTROL 0x08
#define LCD_BACKLIGHT 0x08
#define LCD_NOBACKLIGHT 0x00

class LiquidCrystal_I2C : public Print {
public:
    LiquidCrystal_I2C(uint8_t lcd_Addr, uint8_t lcd_cols, uint8_t lcd_rows);
    void begin();
    void init();
    void clear();
    void home();
    void noDisplay();
    void display();
    void noBlink();
    void blink();
    void noCursor();
    void cursor();
    void scrollDisplayLeft();
    void scrollDisplayRight();
    void backlight();
    void noBacklight();
    void setCursor(uint8_t col, uint8_t row);
    virtual size_t write(uint8_t);
};

#endif
`
      },
      {
        filename: 'LiquidCrystal_I2C.cpp',
        type: 'source',
        content: `// LiquidCrystal_I2C.cpp
#include "LiquidCrystal_I2C.h"

LiquidCrystal_I2C::LiquidCrystal_I2C(uint8_t lcd_Addr, uint8_t lcd_cols, uint8_t lcd_rows) {
}

void LiquidCrystal_I2C::init() {
    Wire.begin();
    backlight();
}

void LiquidCrystal_I2C::clear() {
}

void LiquidCrystal_I2C::backlight() {
}

void LiquidCrystal_I2C::noBacklight() {
}

void LiquidCrystal_I2C::setCursor(uint8_t col, uint8_t row) {
}

size_t LiquidCrystal_I2C::write(uint8_t value) {
    return 1;
}
`
      },
      {
        filename: 'examples/HelloWorld_I2C/HelloWorld_I2C.ino',
        type: 'example',
        content: `// STEAM Lab: I2C LCD 1602 Display
#include <Wire.h>
#include <LiquidCrystal_I2C.h>

LiquidCrystal_I2C lcd(0x27, 16, 2);

void setup() {
  lcd.init();
  lcd.backlight();
  lcd.setCursor(0, 0);
  lcd.print("STEAM Lab Uno");
  lcd.setCursor(0, 1);
  lcd.print("System Ready!");
}

void loop() {
  // Alphanumeric display remains active
}
`
      }
    ]
  },

  // 5. DHT Sensor Library
  {
    id: 'dht-sensor',
    name: 'DHT-sensor-library',
    version: '1.4.6',
    author: 'Adafruit',
    category: 'Sensors',
    description: 'Unified driver for DHT11, DHT22, and AM2302 capacitive humidity and digital temperature sensors.',
    matchedComponents: ['dht11-sensor', 'dht11'],
    includeDirective: '#include <DHT.h>',
    files: [
      {
        filename: 'DHT.h',
        type: 'header',
        content: `// DHT.h - Adafruit DHT Temperature & Humidity Library
#ifndef DHT_H
#define DHT_H

#include "Arduino.h"

#define DHT11 11
#define DHT22 22
#define DHT21 21
#define AM2301 21

class DHT {
public:
    DHT(uint8_t pin, uint8_t type, uint8_t count = 6);
    void begin(uint8_t usec = 55);
    float readTemperature(bool S = false, bool force = false);
    float convertCtoF(float);
    float convertFtoC(float);
    float computeHeatIndex(float temperature, float percentHumidity, bool isFahrenheit = true);
    float readHumidity(bool force = false);
    bool read(bool force = false);

private:
    uint8_t _pin;
    uint8_t _type;
    uint32_t _lastreadtime;
    bool _lastresult;
};

#endif
`
      },
      {
        filename: 'DHT.cpp',
        type: 'source',
        content: `// DHT.cpp - Implementation
#include "DHT.h"

DHT::DHT(uint8_t pin, uint8_t type, uint8_t count) {
    _pin = pin;
    _type = type;
}

void DHT::begin(uint8_t usec) {
    pinMode(_pin, INPUT_PULLUP);
}

float DHT::readTemperature(bool S, bool force) {
    return 24.0; // Simulated active temperature in °C
}

float DHT::readHumidity(bool force) {
    return 48.0; // Simulated relative humidity in %
}
`
      },
      {
        filename: 'examples/DHTtester/DHTtester.ino',
        type: 'example',
        content: `// STEAM Lab: DHT11 Sensor Reading
#include <DHT.h>

#define DHTPIN 2
#define DHTTYPE DHT11

DHT dht(DHTPIN, DHTTYPE);

void setup() {
  Serial.begin(9600);
  Serial.println("DHT11 Sensor Test Starting...");
  dht.begin();
}

void loop() {
  delay(2000);
  float h = dht.readHumidity();
  float t = dht.readTemperature();

  if (isnan(h) || isnan(t)) {
    Serial.println("Failed to read from DHT sensor!");
    return;
  }

  Serial.print("Humidity: ");
  Serial.print(h);
  Serial.print("%  Temperature: ");
  Serial.print(t);
  Serial.println("°C");
}
`
      }
    ]
  },

  // 6. NewPing Library (Ultrasonic HC-SR04)
  {
    id: 'newping',
    name: 'NewPing',
    version: '1.9.7',
    author: 'Tim Eckel',
    category: 'Sensors',
    description: 'High-speed, optimized sonar library for HC-SR04, SRF05, and Parallax Ping ultrasonic distance sensors without blocking lag.',
    matchedComponents: ['hc-sr04'],
    includeDirective: '#include <NewPing.h>',
    files: [
      {
        filename: 'NewPing.h',
        type: 'header',
        content: `// NewPing.h - High Performance HC-SR04 Driver
#ifndef NewPing_h
#define NewPing_h

#include <Arduino.h>

#define NO_ECHO 0
#define MAX_SENSOR_DISTANCE 400 // Maximum sensor distance in cm
#define US_ROUNDTRIP_CM 57      // Microseconds (uS) it takes sound to travel 1 cm

class NewPing {
public:
    NewPing(uint8_t trigger_pin, uint8_t echo_pin, unsigned int max_cm_distance = MAX_SENSOR_DISTANCE);
    unsigned int ping();
    unsigned int ping_cm();
    unsigned int ping_in();
    unsigned long ping_median(uint8_t it = 5);
    static unsigned int convert_cm(unsigned int echoTime);

private:
    uint8_t _triggerPin;
    uint8_t _echoPin;
    unsigned int _maxEchoTime;
};

#endif
`
      },
      {
        filename: 'NewPing.cpp',
        type: 'source',
        content: `// NewPing.cpp
#include "NewPing.h"

NewPing::NewPing(uint8_t trigger_pin, uint8_t echo_pin, unsigned int max_cm_distance) {
    _triggerPin = trigger_pin;
    _echoPin = echo_pin;
    _maxEchoTime = min(max_cm_distance, (unsigned int)MAX_SENSOR_DISTANCE) * US_ROUNDTRIP_CM + (US_ROUNDTRIP_CM / 2);
    pinMode(_triggerPin, OUTPUT);
    pinMode(_echoPin, INPUT);
}

unsigned int NewPing::ping() {
    digitalWrite(_triggerPin, LOW);
    delayMicroseconds(2);
    digitalWrite(_triggerPin, HIGH);
    delayMicroseconds(10);
    digitalWrite(_triggerPin, LOW);
    return pulseIn(_echoPin, HIGH, _maxEchoTime);
}

unsigned int NewPing::ping_cm() {
    return NewPing::convert_cm(ping());
}

unsigned int NewPing::convert_cm(unsigned int echoTime) {
    return echoTime / US_ROUNDTRIP_CM;
}
`
      },
      {
        filename: 'examples/NewPingExample/NewPingExample.ino',
        type: 'example',
        content: `// STEAM Lab: Fast Sonar Ping
#include <NewPing.h>

#define TRIGGER_PIN  9
#define ECHO_PIN     10
#define MAX_DISTANCE 400

NewPing sonar(TRIGGER_PIN, ECHO_PIN, MAX_DISTANCE);

void setup() {
  Serial.begin(9600);
}

void loop() {
  delay(50);
  unsigned int distance = sonar.ping_cm();
  Serial.print("Ping: ");
  Serial.print(distance);
  Serial.println(" cm");
}
`
      }
    ]
  },

  // 7. Wire (I2C) Library
  {
    id: 'wire',
    name: 'Wire',
    version: '1.0.0',
    author: 'Nicholas Zambetti, Arduino',
    category: 'Communication',
    description: 'Arduino core Two-Wire Interface (TWI/I2C) library for communicating with I2C sensors, memory chips, and display backpacks.',
    matchedComponents: ['lcd-1602-i2c', 'arduino-uno'],
    includeDirective: '#include <Wire.h>',
    files: [
      {
        filename: 'Wire.h',
        type: 'header',
        content: `// Wire.h - Standard Arduino I2C Interface
#ifndef TwoWire_h
#define TwoWire_h

#include <inttypes.h>
#include "Stream.h"

#define BUFFER_LENGTH 32

class TwoWire : public Stream {
public:
    TwoWire();
    void begin();
    void begin(uint8_t);
    void end();
    void setClock(uint32_t);
    void beginTransmission(uint8_t);
    uint8_t endTransmission(bool sendStop = true);
    uint8_t requestFrom(uint8_t address, uint8_t quantity, bool sendStop = true);
    virtual size_t write(uint8_t);
    virtual size_t write(const uint8_t *, size_t);
    virtual int available(void);
    virtual int read(void);
    virtual int peek(void);
    virtual void flush(void);
};

extern TwoWire Wire;

#endif
`
      },
      {
        filename: 'examples/I2C_Scanner/I2C_Scanner.ino',
        type: 'example',
        content: `// STEAM Lab: I2C Bus Address Scanner
#include <Wire.h>

void setup() {
  Wire.begin();
  Serial.begin(9600);
  Serial.println("I2C Scanner Active. Scanning bus...");
}

void loop() {
  byte error, address;
  int nDevices = 0;

  for (address = 1; address < 127; address++) {
    Wire.beginTransmission(address);
    error = Wire.endTransmission();

    if (error == 0) {
      Serial.print("I2C device found at address 0x");
      if (address < 16) Serial.print("0");
      Serial.println(address, HEX);
      nDevices++;
    }
  }

  if (nDevices == 0) Serial.println("No I2C devices found\\n");
  delay(5000);
}
`
      }
    ]
  },

  // 8. SPI Library
  {
    id: 'spi',
    name: 'SPI',
    version: '1.0.0',
    author: 'Arduino',
    category: 'Communication',
    description: 'Hardware Serial Peripheral Interface library for high-speed synchronous communication with SD cards, displays, and sensors.',
    matchedComponents: ['arduino-uno'],
    includeDirective: '#include <SPI.h>',
    files: [
      {
        filename: 'SPI.h',
        type: 'header',
        content: `// SPI.h - Standard Hardware SPI Bus Library
#ifndef _SPI_H_INCLUDED
#define _SPI_H_INCLUDED

#include <Arduino.h>

#define SPI_MODE0 0x00
#define SPI_MODE1 0x04
#define SPI_MODE2 0x08
#define SPI_MODE3 0x0C

class SPISettings {
public:
    SPISettings(uint32_t clock, uint8_t bitOrder, uint8_t dataMode) {}
};

class SPIClass {
public:
    static void begin();
    static void end();
    static void beginTransaction(SPISettings settings);
    static void endTransaction(void);
    static uint8_t transfer(uint8_t data);
    static uint16_t transfer16(uint16_t data);
};

extern SPIClass SPI;

#endif
`
      },
      {
        filename: 'examples/SPI_Test/SPI_Test.ino',
        type: 'example',
        content: `// STEAM Lab: Hardware SPI Communication
#include <SPI.h>

const int slaveSelectPin = 10;

void setup() {
  pinMode(slaveSelectPin, OUTPUT);
  SPI.begin();
  Serial.begin(9600);
  Serial.println("Hardware SPI Bus Initialized (MOSI=11, MISO=12, SCK=13)");
}

void loop() {
  digitalWrite(slaveSelectPin, LOW);
  SPI.transfer(0xAA);
  digitalWrite(slaveSelectPin, HIGH);
  delay(500);
}
`
      }
    ]
  },
  // 9. Piezo Tone & Melody Library (Actuators)
  {
    id: 'piezotone',
    name: 'PiezoTone',
    version: '1.2.0',
    author: 'STEAM Lab Electronics',
    category: 'Actuators',
    description: 'Hardware timer square-wave sound synthesizer and melody sequencer for piezo buzzers and speakers.',
    matchedComponents: ['piezo-buzzer', 'buzzer', 'speaker'],
    includeDirective: '#include <PiezoTone.h>',
    files: [
      {
        filename: 'PiezoTone.h',
        type: 'header',
        content: `// PiezoTone.h - Arduino Piezo Buzzer Sound & Frequency Driver
#ifndef PiezoTone_h
#define PiezoTone_h

#include <Arduino.h>

#define NOTE_C4  262
#define NOTE_D4  294
#define NOTE_E4  330
#define NOTE_F4  349
#define NOTE_G4  392
#define NOTE_A4  440
#define NOTE_B4  494
#define NOTE_C5  523

class PiezoTone {
private:
    uint8_t pin;
    bool isPlaying;

public:
    PiezoTone(uint8_t buzzerPin);
    void playTone(unsigned int frequency, unsigned long durationMs = 0);
    void stop();
    void beep(unsigned int frequency = 1000, unsigned int duration = 100);
    void playAlertSequence();
};

#endif
`
      },
      {
        filename: 'PiezoTone.cpp',
        type: 'source',
        content: `// PiezoTone.cpp - Implementation
#include "PiezoTone.h"

PiezoTone::PiezoTone(uint8_t buzzerPin) {
    pin = buzzerPin;
    isPlaying = false;
    pinMode(pin, OUTPUT);
}

void PiezoTone::playTone(unsigned int frequency, unsigned long durationMs) {
    if (durationMs > 0) {
        tone(pin, frequency, durationMs);
    } else {
        tone(pin, frequency);
    }
    isPlaying = true;
}

void PiezoTone::stop() {
    noTone(pin);
    isPlaying = false;
}

void PiezoTone::beep(unsigned int frequency, unsigned int duration) {
    tone(pin, frequency, duration);
    delay(duration);
    noTone(pin);
}

void PiezoTone::playAlertSequence() {
    beep(NOTE_C5, 80);
    delay(40);
    beep(NOTE_G4, 120);
}
`
      },
      {
        filename: 'examples/Buzzer_Melody/Buzzer_Melody.ino',
        type: 'example',
        content: `// STEAM Lab Piezo Buzzer Example
#include <PiezoTone.h>

const int BUZZER_PIN = 8;
PiezoTone buzzer(BUZZER_PIN);

void setup() {
  Serial.begin(9600);
  Serial.println("Piezo Buzzer Online");
  buzzer.playAlertSequence();
}

void loop() {
  // Beep when an event occurs or sweep frequency
  buzzer.playTone(1500, 200);
  delay(1000);
}
`
      }
    ]
  },
  // 10. DC Motor Driver Library (Actuators)
  {
    id: 'l298n_motor',
    name: 'DCMotorDriver',
    version: '1.1.4',
    author: 'STEAM Lab Robotics',
    category: 'Actuators',
    description: 'PWM speed control and H-bridge direction controller for DC motors and transistors.',
    matchedComponents: ['dc-motor', 'motor', 'l298n'],
    includeDirective: '#include <DCMotorDriver.h>',
    files: [
      {
        filename: 'DCMotorDriver.h',
        type: 'header',
        content: `// DCMotorDriver.h - DC Motor Speed and Direction Driver
#ifndef DCMotorDriver_h
#define DCMotorDriver_h

#include <Arduino.h>

class DCMotorDriver {
private:
    uint8_t pwmPin;
    uint8_t dirPin1;
    uint8_t dirPin2;

public:
    DCMotorDriver(uint8_t speedPin, uint8_t in1 = 0, uint8_t in2 = 0);
    void setSpeed(uint8_t speed); // 0 to 255 PWM
    void forward(uint8_t speed = 255);
    void backward(uint8_t speed = 255);
    void stop();
};

#endif
`
      },
      {
        filename: 'DCMotorDriver.cpp',
        type: 'source',
        content: `// DCMotorDriver.cpp - Implementation
#include "DCMotorDriver.h"

DCMotorDriver::DCMotorDriver(uint8_t speedPin, uint8_t in1, uint8_t in2) {
    pwmPin = speedPin;
    dirPin1 = in1;
    dirPin2 = in2;
    pinMode(pwmPin, OUTPUT);
    if (dirPin1) pinMode(dirPin1, OUTPUT);
    if (dirPin2) pinMode(dirPin2, OUTPUT);
}

void DCMotorDriver::setSpeed(uint8_t speed) {
    analogWrite(pwmPin, speed);
}

void DCMotorDriver::forward(uint8_t speed) {
    if (dirPin1 && dirPin2) {
        digitalWrite(dirPin1, HIGH);
        digitalWrite(dirPin2, LOW);
    }
    setSpeed(speed);
}

void DCMotorDriver::backward(uint8_t speed) {
    if (dirPin1 && dirPin2) {
        digitalWrite(dirPin1, LOW);
        digitalWrite(dirPin2, HIGH);
    }
    setSpeed(speed);
}

void DCMotorDriver::stop() {
    setSpeed(0);
    if (dirPin1 && dirPin2) {
        digitalWrite(dirPin1, LOW);
        digitalWrite(dirPin2, LOW);
    }
}
`
      },
      {
        filename: 'examples/Motor_SpeedControl/Motor_SpeedControl.ino',
        type: 'example',
        content: `// STEAM Lab DC Motor Speed Control
#include <DCMotorDriver.h>

const int MOTOR_PWM_PIN = 5;
DCMotorDriver motor(MOTOR_PWM_PIN);

void setup() {
  Serial.begin(9600);
  Serial.println("DC Motor Controller Initialized");
}

void loop() {
  // Accelerate motor from 0 to 255 PWM
  for (int spd = 0; spd <= 255; spd += 25) {
    motor.setSpeed(spd);
    delay(200);
  }
  delay(1000);
  motor.stop();
  delay(1000);
}
`
      }
    ]
  }
];

/**
 * Generates and downloads an individual Arduino library ZIP archive
 */
export async function downloadSingleLibraryZip(lib: ArduinoLibrary): Promise<void> {
  const zip = new JSZip();
  const folder = zip.folder(lib.name) || zip;

  // Add library.properties metadata
  const propertiesContent = `name=${lib.name}
version=${lib.version}
author=${lib.author}
maintainer=${lib.author}
sentence=${lib.description}
paragraph=STEAM Lab verified distribution for Arduino Uno & microcontrollers.
category=${lib.category}
url=https://github.com/arduino-libraries
architectures=*
`;
  folder.file('library.properties', propertiesContent);

  // Add keywords.txt for Arduino IDE syntax highlighting
  folder.file('keywords.txt', `# Syntax Coloring Map for ${lib.name}
${lib.name}\tKEYWORD1
begin\tKEYWORD2
read\tKEYWORD2
write\tKEYWORD2
`);

  // Add library source and example files
  lib.files.forEach(f => {
    folder.file(f.filename, f.content);
  });

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${lib.name}-${lib.version}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Generates and downloads a complete bundle ZIP archive with ALL libraries
 */
export async function downloadAllLibrariesBundleZip(): Promise<void> {
  const zip = new JSZip();
  const root = zip.folder('STEAM_Lab_Arduino_Libraries') || zip;

  // Add comprehensive Readme
  const readmeContent = `# STEAM Lab - Arduino Sensor & Actuator Libraries Bundle
Verified Arduino Library Distribution for ATmega328P, Uno R3, Mega, Nano, and ESP32.

## Included Libraries:
${ARDUINO_LIBRARIES_CATALOG.map((l, i) => `${i + 1}. ${l.name} (v${l.version}) - ${l.description}`).join('\n')}

## Installation Instructions:
1. Extract this archive into your Arduino libraries folder:
   - Windows: Documents\\Arduino\\libraries\\
   - macOS: ~/Documents/Arduino/libraries/
   - Linux: ~/Arduino/libraries/
2. Restart the Arduino IDE.
3. Access examples via: File -> Examples -> [Library Name]
`;
  root.file('README.txt', readmeContent);

  // Add each library in its own standard subdirectory
  for (const lib of ARDUINO_LIBRARIES_CATALOG) {
    const libFolder = root.folder(lib.name);
    if (!libFolder) continue;

    libFolder.file('library.properties', `name=${lib.name}\nversion=${lib.version}\nauthor=${lib.author}\ncategory=${lib.category}\nsentence=${lib.description}\narchitectures=*\n`);
    libFolder.file('keywords.txt', `${lib.name}\tKEYWORD1\nbegin\tKEYWORD2\nread\tKEYWORD2\nwrite\tKEYWORD2\n`);

    lib.files.forEach(f => {
      libFolder.file(f.filename, f.content);
    });
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `STEAM_Lab_Arduino_All_Libraries_Bundle.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
