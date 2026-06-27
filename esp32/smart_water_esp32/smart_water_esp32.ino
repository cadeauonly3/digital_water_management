/**
 * Smart Water Billing and Control System
 * ESP32 + YF-S201 flow sensor + relay-driven solenoid valve
 *
 * Connects to the backend API with device-level API key authentication.
 *
 * SETUP INSTRUCTIONS:
 * 1. Install libraries:  WiFiManager (tzapu), ArduinoJson, HTTPClient
 * 2. Set DEVICE_ID to match the device registered in the admin dashboard.
 * 3. Set API_KEY to the key generated when registering the device.
 * 4. Set API_BASE_URL to your backend server address.
 * 5. On first boot, connect to the ESP32's WiFi AP ("IVOMO-Setup")
 *    and enter your WiFi credentials at 192.168.4.1.
 */

#include <WiFi.h>
#include <WiFiManager.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <time.h>

// === CONFIGURATION - SET THESE BEFORE FLASHING ===
#define API_BASE_URL "http://192.168.0.237:3000/api"
#define DEVICE_ID "ESP32-001"
#define API_KEY "change-this-to-your-device-api-key"

#define PULSES_PER_LITER 450.0f
#define FLOW_PIN 4
#define RELAY_PIN 5
#define SYNC_INTERVAL_MS 5000UL
#define HEARTBEAT_INTERVAL_MS 15000UL

volatile uint32_t pulseCount = 0;

unsigned long lastSyncAt = 0;
unsigned long lastHeartbeatAt = 0;
bool valveOpen = false;

void IRAM_ATTR pulseISR() {
  pulseCount++;
}

String monthKey() {
  struct tm timeInfo;
  if (!getLocalTime(&timeInfo)) return "1970-01";

  char buffer[8];
  strftime(buffer, sizeof(buffer), "%Y-%m", &timeInfo);
  return String(buffer);
}

String dayKey() {
  struct tm timeInfo;
  if (!getLocalTime(&timeInfo)) return "day01";

  char buffer[6];
  strftime(buffer, sizeof(buffer), "day%d", &timeInfo);
  return String(buffer);
}

unsigned long epochMillis() {
  time_t now;
  time(&now);
  return (unsigned long) now * 1000UL;
}

void setValve(bool open) {
  valveOpen = open;
  digitalWrite(RELAY_PIN, open ? HIGH : LOW);
  Serial.println(open ? "Valve OPEN" : "Valve CLOSED");
}

bool apiGetJson(const String& path, JsonDocument& out) {
  HTTPClient http;
  http.begin(String(API_BASE_URL) + path);
  http.addHeader("X-API-Key", API_KEY);
  int code = http.GET();
  if (code != 200) {
    Serial.printf("GET %s failed: %d\n", path.c_str(), code);
    http.end();
    return false;
  }

  String payload = http.getString();
  http.end();

  DeserializationError error = deserializeJson(out, payload);
  if (error) {
    Serial.printf("GET parse error on %s\n", path.c_str());
    return false;
  }

  return true;
}

bool apiPostJson(const String& path, const String& body, JsonDocument* responseDoc = nullptr) {
  HTTPClient http;
  http.begin(String(API_BASE_URL) + path);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-API-Key", API_KEY);

  int code = http.POST(body);
  if (code < 200 || code >= 300) {
    Serial.printf("POST %s failed: %d\n", path.c_str(), code);
    Serial.println(http.getString());
    http.end();
    return false;
  }

  if (responseDoc != nullptr) {
    String payload = http.getString();
    DeserializationError error = deserializeJson(*responseDoc, payload);
    http.end();
    return !error;
  }

  http.end();
  return true;
}

bool apiAckCommand(int commandId, const char* status, bool appliedValveOpen) {
  StaticJsonDocument<256> doc;
  doc["status"] = status;
  doc["responsePayload"]["valveOpen"] = appliedValveOpen;
  doc["responsePayload"]["recordedAt"] = epochMillis();

  String body;
  serializeJson(doc, body);
  return apiPostJson("/devices/" + String(DEVICE_ID) + "/commands/" + String(commandId) + "/ack", body);
}

void applyControlFromResponse(JsonDocument& response) {
  const char* desiredValveCommand = response["desiredValveCommand"] | "CLOSE";
  setValve(strcmp(desiredValveCommand, "OPEN") == 0);

  JsonVariant pendingCommand = response["pendingCommand"];
  if (!pendingCommand.isNull()) {
    int commandId = pendingCommand["id"] | 0;
    const char* commandType = pendingCommand["commandType"] | "";

    if (strcmp(commandType, "set_valve") == 0) {
      const char* valveCommand = pendingCommand["commandPayload"]["valveCommand"] | desiredValveCommand;
      setValve(strcmp(valveCommand, "OPEN") == 0);
      apiAckCommand(commandId, "acknowledged", valveOpen);
    }
  }
}

void syncTelemetry(float litersDelta, float flowRateLpm) {
  StaticJsonDocument<768> doc;
  doc["online"] = WiFi.status() == WL_CONNECTED;
  doc["recordedAt"] = epochMillis();
  doc["month"] = monthKey();
  doc["day"] = dayKey();
  doc["litersDelta"] = litersDelta;
  doc["flowRateLpm"] = flowRateLpm;
  doc["valveOpen"] = valveOpen;
  doc["firmwareVersion"] = "v2.0.0-api";
  doc["wifiRssi"] = WiFi.RSSI();
  doc["sensors"]["flowSensor"] = "YF-S201";
  doc["sensors"]["pulseCount"] = pulseCount;
  doc["sensors"]["relayActive"] = valveOpen;
  doc["sensors"]["waterPresent"] = litersDelta > 0.0f || flowRateLpm > 0.0f;

  String body;
  serializeJson(doc, body);

  StaticJsonDocument<512> response;
  if (apiPostJson("/devices/" + String(DEVICE_ID) + "/telemetry", body, &response)) {
    applyControlFromResponse(response);
  }
}

void pollControlState() {
  StaticJsonDocument<512> response;
  if (apiGetJson("/devices/" + String(DEVICE_ID) + "/control", response)) {
    const char* valveCommand = response["valveCommand"] | "CLOSE";
    setValve(strcmp(valveCommand, "OPEN") == 0);
  }
}

void connectWifi() {
  WiFiManager wm;
  wm.setConfigPortalTimeout(180);
  wm.setConnectTimeout(30);

  Serial.println("Connecting WiFi or starting config portal...");
  if (!wm.autoConnect("IVOMO-Setup")) {
    Serial.println("Failed to connect and config portal timed out. Rebooting...");
    delay(3000);
    ESP.restart();
  }
  Serial.println("WiFi connected: " + WiFi.SSID());
}

void setup() {
  Serial.begin(115200);
  pinMode(FLOW_PIN, INPUT_PULLUP);
  pinMode(RELAY_PIN, OUTPUT);
  attachInterrupt(digitalPinToInterrupt(FLOW_PIN), pulseISR, RISING);
  setValve(false);

  connectWifi();
  configTime(0, 0, "pool.ntp.org", "time.nist.gov");
  pollControlState();
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    connectWifi();
  }

  noInterrupts();
  uint32_t pulses = pulseCount;
  interrupts();

  const float litersDelta = pulses / PULSES_PER_LITER;
  const float flowRateLpm = (litersDelta * 60000.0f) / max((unsigned long)1, SYNC_INTERVAL_MS);

  if (millis() - lastSyncAt >= SYNC_INTERVAL_MS) {
    lastSyncAt = millis();
    syncTelemetry(litersDelta, flowRateLpm);

    if (litersDelta > 0.0f) {
      noInterrupts();
      pulseCount = 0;
      interrupts();
    }
  }

  if (millis() - lastHeartbeatAt >= HEARTBEAT_INTERVAL_MS) {
    lastHeartbeatAt = millis();
    syncTelemetry(0.0f, flowRateLpm);
  }

  delay(50);
}
