-- ============================================================================
-- Water Monitor - Complete Database Schema
-- Database: water_monitor (PostgreSQL)
-- Reconstructed from backend code (migration SQL files were not persisted in repo)
-- Generated: June 27, 2026
-- ============================================================================

BEGIN;

-- ============================================================================
-- SYSTEM TABLES (Key-Value Stores)
-- ============================================================================

CREATE TABLE IF NOT EXISTS settings (
  key         VARCHAR(255) PRIMARY KEY,
  value       TEXT NOT NULL,
  updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS meta (
  key         VARCHAR(255) PRIMARY KEY,
  value       TEXT NOT NULL,
  updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- AUTH / USERS
-- ============================================================================

CREATE TABLE IF NOT EXISTS auth_users (
  id            VARCHAR(255) PRIMARY KEY,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role          VARCHAR(50) NOT NULL DEFAULT 'user',
  customer_id   VARCHAR(255) REFERENCES users(customer_id),
  name          VARCHAR(255),
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS users (
  customer_id           VARCHAR(255) PRIMARY KEY,
  uid                   VARCHAR(255) NOT NULL,
  email                 VARCHAR(255) NOT NULL,
  name                  VARCHAR(255) NOT NULL,
  phone                 VARCHAR(255) NOT NULL,
  location              VARCHAR(255),
  house_number          VARCHAR(255),
  device_id             VARCHAR(255) REFERENCES devices(device_id),
  payment_status        VARCHAR(50) DEFAULT 'UNPAID',
  valve_status          VARCHAR(50) DEFAULT 'CLOSED',
  valve_command         VARCHAR(50) DEFAULT 'CLOSE',
  price_per_liter       NUMERIC DEFAULT 2.5,
  total_liters          NUMERIC DEFAULT 0,
  last_notified_liters  NUMERIC DEFAULT 0,
  balance               NUMERIC DEFAULT 0,
  monthly_bill          NUMERIC DEFAULT 0,
  current_month         VARCHAR(7),
  device_online         BOOLEAN DEFAULT false,
  last_device_sync_at   BIGINT DEFAULT 0,
  latest_transaction_id VARCHAR(255),
  password_hash         VARCHAR(255),
  sector_id             INTEGER REFERENCES sectors(id),
  created_at            TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at            TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- DEVICES
-- ============================================================================

CREATE TABLE IF NOT EXISTS devices (
  device_id              VARCHAR(255) PRIMARY KEY,
  customer_id            VARCHAR(255) REFERENCES users(customer_id),
  tap_name               VARCHAR(255),
  online                 BOOLEAN DEFAULT false,
  last_seen              BIGINT,
  last_telemetry_at      BIGINT,
  flow_rate_lpm          NUMERIC,
  firmware_version       VARCHAR(100),
  wifi_rssi              NUMERIC,
  sensor_payload         JSONB,
  allowed_liters         NUMERIC,
  dispensed_liters       NUMERIC DEFAULT 0,
  dispensed_cost         NUMERIC DEFAULT 0,
  price_per_jerrycan     NUMERIC DEFAULT 50,
  liters_per_jerrycan    NUMERIC DEFAULT 20,
  auto_close_enabled     BOOLEAN DEFAULT false,
  manual_closed          BOOLEAN DEFAULT false,
  current_valve_state    VARCHAR(50) DEFAULT 'CLOSED',
  last_notified_jerrycans NUMERIC DEFAULT 0,
  last_command_ack_at    BIGINT,
  admin_registered       BOOLEAN DEFAULT false,
  personal_pin           VARCHAR(255),
  created_at             TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at             TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS device_auth_users (
  device_id   VARCHAR(255) PRIMARY KEY REFERENCES devices(device_id),
  auth_token  VARCHAR(255) NOT NULL
);

-- ============================================================================
-- TELEMETRY & COMMANDS
-- ============================================================================

CREATE TABLE IF NOT EXISTS device_telemetry (
  id              SERIAL PRIMARY KEY,
  device_id       VARCHAR(255) NOT NULL REFERENCES devices(device_id),
  customer_id     VARCHAR(255) REFERENCES users(customer_id),
  recorded_at     BIGINT NOT NULL,
  liters_delta    NUMERIC DEFAULT 0,
  flow_rate_lpm   NUMERIC DEFAULT 0,
  valve_open      BOOLEAN,
  wifi_rssi       NUMERIC,
  firmware_version VARCHAR(100),
  sensor_payload  JSONB DEFAULT '{}',
  raw_payload     JSONB DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS device_commands (
  id                SERIAL PRIMARY KEY,
  device_id         VARCHAR(255) NOT NULL REFERENCES devices(device_id),
  customer_id       VARCHAR(255) REFERENCES users(customer_id),
  command_type      VARCHAR(100) NOT NULL,
  command_payload   JSONB,
  status            VARCHAR(50) NOT NULL DEFAULT 'pending',
  created_at        BIGINT NOT NULL,
  delivered_at      BIGINT,
  acknowledged_at   BIGINT,
  response_payload  JSONB,
  updated_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- USAGE & BILLING
-- ============================================================================

CREATE TABLE IF NOT EXISTS monthly_usage (
  customer_id   VARCHAR(255) NOT NULL REFERENCES users(customer_id),
  month         VARCHAR(7) NOT NULL,
  day           VARCHAR(10) NOT NULL,
  liters        NUMERIC DEFAULT 0,
  updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (customer_id, month, day)
);

CREATE TABLE IF NOT EXISTS bills (
  customer_id       VARCHAR(255) NOT NULL REFERENCES users(customer_id),
  month             VARCHAR(7) NOT NULL,
  total_liters      NUMERIC,
  total_cost        NUMERIC,
  highest_day_value VARCHAR(10),
  highest_day_liters NUMERIC,
  lowest_day_value  VARCHAR(10),
  lowest_day_liters NUMERIC,
  average_liters    NUMERIC,
  payment_status    VARCHAR(50) DEFAULT 'UNPAID',
  generated_at      BIGINT,
  UNIQUE (customer_id, month)
);

CREATE TABLE IF NOT EXISTS payments (
  id              VARCHAR(255) PRIMARY KEY,
  customer_id     VARCHAR(255) NOT NULL REFERENCES users(customer_id),
  transaction_id  VARCHAR(255),
  month           VARCHAR(7),
  total_liters    NUMERIC,
  amount_paid     NUMERIC,
  paid_at         BIGINT,
  payment_method  VARCHAR(50) DEFAULT 'mobile_money',
  status          VARCHAR(50) DEFAULT 'VERIFIED'
);

-- ============================================================================
-- NOTIFICATIONS
-- ============================================================================

CREATE TABLE IF NOT EXISTS notifications (
  id            SERIAL PRIMARY KEY,
  customer_id   VARCHAR(255) REFERENCES users(customer_id),
  type          VARCHAR(100),
  title         VARCHAR(255),
  body          TEXT,
  read          BOOLEAN DEFAULT false,
  created_at    BIGINT,
  updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- WATER SHARING
-- ============================================================================

CREATE TABLE IF NOT EXISTS water_shares (
  id                SERIAL PRIMARY KEY,
  from_customer_id  VARCHAR(255) NOT NULL REFERENCES users(customer_id),
  to_customer_id    VARCHAR(255) REFERENCES users(customer_id),
  from_device_id    VARCHAR(255),
  to_device_id      VARCHAR(255) REFERENCES devices(device_id),
  to_device_name    VARCHAR(255),
  allocated_liters  NUMERIC DEFAULT 0,
  status            VARCHAR(50) NOT NULL DEFAULT 'pending',
  created_at        BIGINT NOT NULL,
  updated_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS shared_device_access (
  id              SERIAL PRIMARY KEY,
  share_id        INTEGER NOT NULL REFERENCES water_shares(id),
  device_id       VARCHAR(255) NOT NULL REFERENCES devices(device_id),
  customer_id     VARCHAR(255) NOT NULL REFERENCES users(customer_id),
  can_open_close  BOOLEAN DEFAULT false,
  can_set_limit   BOOLEAN DEFAULT false
);

-- ============================================================================
-- PREPAID WATER
-- ============================================================================

CREATE TABLE IF NOT EXISTS water_balance (
  customer_id            VARCHAR(255) PRIMARY KEY REFERENCES users(customer_id),
  balance_liters         NUMERIC DEFAULT 0,
  total_purchased_liters NUMERIC DEFAULT 0,
  updated_at             TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS water_purchases (
  id              SERIAL PRIMARY KEY,
  customer_id     VARCHAR(255) NOT NULL REFERENCES users(customer_id),
  liters          NUMERIC NOT NULL,
  amount          NUMERIC DEFAULT 0,
  transaction_id  VARCHAR(255),
  status          VARCHAR(50) DEFAULT 'COMPLETED',
  created_at      BIGINT
);

-- ============================================================================
-- LOCATION HIERARCHY (Rwanda)
-- ============================================================================

CREATE TABLE IF NOT EXISTS provinces (
  id    SERIAL PRIMARY KEY,
  name  VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS location_districts (
  id          SERIAL PRIMARY KEY,
  name        VARCHAR(255) NOT NULL,
  province_id INTEGER NOT NULL REFERENCES provinces(id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_location_districts_name_province
  ON location_districts(name, province_id);

CREATE TABLE IF NOT EXISTS sectors (
  id          SERIAL PRIMARY KEY,
  name        VARCHAR(255) NOT NULL,
  district_id INTEGER NOT NULL REFERENCES location_districts(id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_sectors_name_district
  ON sectors(name, district_id);

-- ============================================================================
-- INDEXES
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_users_uid ON users(uid);
CREATE INDEX IF NOT EXISTS idx_users_sector_id ON users(sector_id);
CREATE INDEX IF NOT EXISTS idx_users_device_id ON users(device_id);
CREATE INDEX IF NOT EXISTS idx_devices_customer_id ON devices(customer_id);
CREATE INDEX IF NOT EXISTS idx_devices_admin_registered ON devices(admin_registered);
CREATE INDEX IF NOT EXISTS idx_device_telemetry_device_recorded ON device_telemetry(device_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_device_commands_device_status ON device_commands(device_id, status);
CREATE INDEX IF NOT EXISTS idx_monthly_usage_customer_month ON monthly_usage(customer_id, month);
CREATE INDEX IF NOT EXISTS idx_notifications_customer_read ON notifications(customer_id, read);
CREATE INDEX IF NOT EXISTS idx_water_shares_from ON water_shares(from_customer_id, status);
CREATE INDEX IF NOT EXISTS idx_water_shares_to ON water_shares(to_customer_id, status);

COMMIT;
