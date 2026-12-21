// ===================== PIN DEFINITIONS =====================
#include <Arduino.h>

#define SENSOR_ID "arduino-node-01"
#define FLOW_SENSOR_PIN 23
#define TURBIDITY_PIN 34
#define PH_SENSOR_PIN 35
#define BUZZER_PIN 25
#define VALVE_PIN 19


// ===================== CALIBRATION REFERENCES =====================
// pH conversion:
// pH = 7 + ((2.5 - voltagePH) / 0.18)
// where voltagePH = rawADC * (3.3 / 4095.0)
//
// Turbidity calibration references from field testing:
// clean water reference  = 3400+
// dirty water threshold  = below 3000
//
// Flow conversion:
// flowRate (L/min) = pulseCount / 7.5 measured over 1 second

const float PH_REFERENCE_VOLTAGE = 2.5;
const float PH_VOLTAGE_PER_PH = 0.18;
const int TURBIDITY_CLEAN_REFERENCE = 3400;
const int TURBIDITY_DIRTY_REFERENCE = 3000;
const float FLOW_PULSES_PER_LITER_PER_SECOND = 7.5;

// ===================== VARIABLES =====================
volatile int flowPulseCount = 0;
float flowRate = 0;

// ===================== INTERRUPT FUNCTION =====================
void IRAM_ATTR pulseCounter() {
  flowPulseCount++;
}

float getTurbidityClarityPercent(int rawTurbidity) {
  float percent = ((float)(rawTurbidity - TURBIDITY_DIRTY_REFERENCE) / (float)(TURBIDITY_CLEAN_REFERENCE - TURBIDITY_DIRTY_REFERENCE)) * 100.0;
  if (percent < 0.0) percent = 0.0;
  if (percent > 100.0) percent = 100.0;
  return percent;
}

// ===================== SETUP =====================
void setup() {
  Serial.begin(115200);

  pinMode(FLOW_SENSOR_PIN, INPUT_PULLUP);
  pinMode(BUZZER_PIN, OUTPUT);
  pinMode(VALVE_PIN, OUTPUT);

  digitalWrite(BUZZER_PIN, LOW);
  digitalWrite(VALVE_PIN, LOW);

  attachInterrupt(digitalPinToInterrupt(FLOW_SENSOR_PIN), pulseCounter, RISING);

  Serial.println("=== SMART WATER QUALITY & LEAKAGE SYSTEM STARTED ===");
  Serial.print("Sensor ID: ");
  Serial.println(SENSOR_ID);
}

// ===================== LOOP =====================
void loop() {
  // -------- FLOW SENSOR --------
  flowPulseCount = 0;
  delay(1000); // measure for 1 second
  flowRate = flowPulseCount / FLOW_PULSES_PER_LITER_PER_SECOND;

  // -------- SENSOR READINGS --------
  int turbidityRaw = analogRead(TURBIDITY_PIN);
  int phRaw = analogRead(PH_SENSOR_PIN);

  // -------- pH CONVERSION --------
  float voltagePH = phRaw * (3.3 / 4095.0);
  float pH = 7 + ((PH_REFERENCE_VOLTAGE - voltagePH) / PH_VOLTAGE_PER_PH);

  // -------- NORMALIZATION --------
  float clarityPercent = getTurbidityClarityPercent(turbidityRaw);

  // -------- CONDITIONS --------
  bool badWater = (turbidityRaw < TURBIDITY_DIRTY_REFERENCE || pH < 6.5 || pH > 8.5);
  bool leak = (flowRate > 3.0);

  // -------- DISPLAY DATA --------
  Serial.println("\n------ SENSOR DATA ------");
  Serial.print("Sensor ID: ");
  Serial.println(SENSOR_ID);
  Serial.print("Sample Time (ms): ");
  Serial.println(millis());

  Serial.print("Flow Rate (L/min): ");
  Serial.println(flowRate);

  Serial.print("Turbidity Value: ");
  Serial.println(turbidityRaw);

  Serial.print("Turbidity Clarity (%): ");
  Serial.println(clarityPercent);

  Serial.print("pH Value: ");
  Serial.println(pH);

  // -------- WATER QUALITY STATUS --------
  if (turbidityRaw < TURBIDITY_DIRTY_REFERENCE) {
    Serial.println("Turbidity: DIRTY WATER");
  } else {
    Serial.println("Turbidity: CLEAN WATER");
  }

  if (pH < 6.5) {
    Serial.println("pH: TOO ACIDIC");
  } else if (pH > 8.5) {
    Serial.println("pH: TOO ALKALINE");
  } else {
    Serial.println("pH: NORMAL");
  }

  // -------- FINAL WATER STATUS --------
  if (badWater) {
    digitalWrite(BUZZER_PIN, HIGH);
  } else {
    Serial.println("FINAL STATUS: WATER IS SAFE");
    digitalWrite(BUZZER_PIN, LOW);
  }

  // -------- LEAK DETECTION --------
  if (leak) {
    Serial.println("ALERT: LEAK DETECTED!");
    Serial.println("ACTION: CLOSING VALVE");
    digitalWrite(VALVE_PIN, HIGH);
  } else {
    Serial.println("No Leak Detected");
    digitalWrite(VALVE_PIN, LOW);
  }

  Serial.println("--------------------------");
}
