BEGIN;

-- PostgreSQL Database Schema for Water Monitor System
-- Database: water_monitor
-- User: postgres
-- Host: localhost
-- Password: postgres

-- Create database (run this first if needed)
-- CREATE DATABASE water_monitor;

-- Connect to water_monitor database before running the rest

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Settings table
CREATE TABLE IF NOT EXISTS settings (
  id SERIAL PRIMARY KEY,
  key VARCHAR(100) NOT NULL UNIQUE,
  value VARCHAR(255) NOT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Meta table for tracking counters
CREATE TABLE IF NOT EXISTS meta (
  id SERIAL PRIMARY KEY,
  key VARCHAR(100) NOT NULL UNIQUE,
  value VARCHAR(255) NOT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Users table
CREATE TABLE IF NOT EXISTS users (
  customer_id VARCHAR(50) PRIMARY KEY,
  uid VARCHAR(255),
  email VARCHAR(255),
  name VARCHAR(255) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  location VARCHAR(255),
  house_number VARCHAR(50),
  device_id VARCHAR(100),
  payment_status VARCHAR(20) DEFAULT 'UNPAID', -- PAID, UNPAID
  valve_status VARCHAR(20) DEFAULT 'CLOSED', -- OPEN, CLOSED
  valve_command VARCHAR(20) DEFAULT 'CLOSE', -- OPEN, CLOSE
  price_per_liter DECIMAL(10, 2) DEFAULT 50,
  total_liters DECIMAL(10, 2) DEFAULT 0,
  last_notified_liters DECIMAL(10, 2) DEFAULT 0,
  balance DECIMAL(10, 2) DEFAULT 0,
  monthly_bill DECIMAL(10, 2) DEFAULT 0,
  current_month VARCHAR(10), -- Format: YYYY-MM
  latest_transaction_id VARCHAR(100),
  device_online BOOLEAN DEFAULT false,
  last_device_sync_at BIGINT DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create index for uid for faster lookups
CREATE INDEX IF NOT EXISTS idx_users_uid ON users(uid);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

-- Authentication users
CREATE TABLE IF NOT EXISTS auth_users (
  id VARCHAR(100) PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'user',
  customer_id VARCHAR(50),
  name VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES users(customer_id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_auth_users_email ON auth_users(email);
CREATE INDEX IF NOT EXISTS idx_auth_users_customer_id ON auth_users(customer_id);

-- Devices table
CREATE TABLE IF NOT EXISTS devices (
  device_id VARCHAR(100) PRIMARY KEY,
  customer_id VARCHAR(50),
  tap_name VARCHAR(150),
  online BOOLEAN DEFAULT false,
  last_seen BIGINT,
  last_telemetry_at BIGINT,
  flow_rate_lpm DECIMAL(10, 2),
  firmware_version VARCHAR(50),
  wifi_rssi INT,
  sensor_payload JSONB,
  allowed_liters DECIMAL(10, 2),
  dispensed_liters DECIMAL(10, 2) DEFAULT 0,
  dispensed_cost DECIMAL(10, 2) DEFAULT 0,
  price_per_jerrycan DECIMAL(10, 2) DEFAULT 50,
  liters_per_jerrycan DECIMAL(10, 2) DEFAULT 20,
  auto_close_enabled BOOLEAN DEFAULT true,
  manual_closed BOOLEAN DEFAULT false,
  last_notified_jerrycans INT DEFAULT 0,
  current_valve_state VARCHAR(20) DEFAULT 'CLOSED',
  last_command_ack_at BIGINT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES users(customer_id)
);

CREATE INDEX IF NOT EXISTS idx_devices_customer_id ON devices(customer_id);
ALTER TABLE devices ADD COLUMN IF NOT EXISTS tap_name VARCHAR(150);
ALTER TABLE devices ADD COLUMN IF NOT EXISTS last_telemetry_at BIGINT;
ALTER TABLE devices ADD COLUMN IF NOT EXISTS flow_rate_lpm DECIMAL(10, 2);
ALTER TABLE devices ADD COLUMN IF NOT EXISTS sensor_payload JSONB;
ALTER TABLE devices ADD COLUMN IF NOT EXISTS allowed_liters DECIMAL(10, 2);
ALTER TABLE devices ADD COLUMN IF NOT EXISTS dispensed_liters DECIMAL(10, 2) DEFAULT 0;
ALTER TABLE devices ADD COLUMN IF NOT EXISTS dispensed_cost DECIMAL(10, 2) DEFAULT 0;
ALTER TABLE devices ADD COLUMN IF NOT EXISTS price_per_jerrycan DECIMAL(10, 2) DEFAULT 50;
ALTER TABLE devices ADD COLUMN IF NOT EXISTS liters_per_jerrycan DECIMAL(10, 2) DEFAULT 20;
ALTER TABLE devices ADD COLUMN IF NOT EXISTS auto_close_enabled BOOLEAN DEFAULT true;
ALTER TABLE devices ADD COLUMN IF NOT EXISTS manual_closed BOOLEAN DEFAULT false;
ALTER TABLE devices ADD COLUMN IF NOT EXISTS last_notified_jerrycans INT DEFAULT 0;
ALTER TABLE devices ADD COLUMN IF NOT EXISTS current_valve_state VARCHAR(20) DEFAULT 'CLOSED';
ALTER TABLE devices ADD COLUMN IF NOT EXISTS last_command_ack_at BIGINT;

-- Per-device telemetry history for ESP32 and attached sensors
CREATE TABLE IF NOT EXISTS device_telemetry (
  id SERIAL PRIMARY KEY,
  device_id VARCHAR(100) NOT NULL,
  customer_id VARCHAR(50),
  recorded_at BIGINT NOT NULL,
  liters_delta DECIMAL(10, 3) DEFAULT 0,
  flow_rate_lpm DECIMAL(10, 3) DEFAULT 0,
  valve_open BOOLEAN,
  wifi_rssi INT,
  firmware_version VARCHAR(50),
  sensor_payload JSONB,
  raw_payload JSONB,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (device_id) REFERENCES devices(device_id),
  FOREIGN KEY (customer_id) REFERENCES users(customer_id)
);

CREATE INDEX IF NOT EXISTS idx_device_telemetry_device_id ON device_telemetry(device_id);
CREATE INDEX IF NOT EXISTS idx_device_telemetry_recorded_at ON device_telemetry(recorded_at);

-- Commands queued for devices (valve control, sync requests, config changes)
CREATE TABLE IF NOT EXISTS device_commands (
  id SERIAL PRIMARY KEY,
  device_id VARCHAR(100) NOT NULL,
  customer_id VARCHAR(50),
  command_type VARCHAR(50) NOT NULL,
  command_payload JSONB,
  status VARCHAR(20) DEFAULT 'pending',
  created_at BIGINT NOT NULL,
  delivered_at BIGINT,
  acknowledged_at BIGINT,
  response_payload JSONB,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (device_id) REFERENCES devices(device_id),
  FOREIGN KEY (customer_id) REFERENCES users(customer_id)
);

CREATE INDEX IF NOT EXISTS idx_device_commands_device_id ON device_commands(device_id);
CREATE INDEX IF NOT EXISTS idx_device_commands_status ON device_commands(status);

-- Monthly usage table
CREATE TABLE IF NOT EXISTS monthly_usage (
  id SERIAL PRIMARY KEY,
  customer_id VARCHAR(50) NOT NULL,
  month VARCHAR(10) NOT NULL, -- Format: YYYY-MM
  day VARCHAR(10) NOT NULL, -- Format: dayDD
  liters DECIMAL(10, 2) DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES users(customer_id),
  UNIQUE(customer_id, month, day)
);

CREATE INDEX IF NOT EXISTS idx_monthly_usage_customer_id ON monthly_usage(customer_id);
CREATE INDEX IF NOT EXISTS idx_monthly_usage_month ON monthly_usage(month);

-- Bills table
CREATE TABLE IF NOT EXISTS bills (
  id SERIAL PRIMARY KEY,
  customer_id VARCHAR(50) NOT NULL,
  month VARCHAR(10) NOT NULL, -- Format: YYYY-MM
  total_liters DECIMAL(10, 2) DEFAULT 0,
  total_cost DECIMAL(10, 2) DEFAULT 0,
  highest_day_value VARCHAR(10),
  highest_day_liters DECIMAL(10, 2),
  lowest_day_value VARCHAR(10),
  lowest_day_liters DECIMAL(10, 2),
  average_liters DECIMAL(10, 2),
  payment_status VARCHAR(20) DEFAULT 'UNPAID', -- PAID, UNPAID
  generated_at BIGINT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES users(customer_id),
  UNIQUE(customer_id, month)
);

CREATE INDEX IF NOT EXISTS idx_bills_customer_id ON bills(customer_id);
CREATE INDEX IF NOT EXISTS idx_bills_month ON bills(month);

-- Payments table
CREATE TABLE IF NOT EXISTS payments (
  id VARCHAR(100) PRIMARY KEY,
  customer_id VARCHAR(50) NOT NULL,
  transaction_id VARCHAR(100) NOT NULL UNIQUE,
  month VARCHAR(10) NOT NULL, -- Format: YYYY-MM
  total_liters DECIMAL(10, 2) DEFAULT 0,
  amount_paid DECIMAL(10, 2) NOT NULL,
  paid_at BIGINT NOT NULL,
  payment_method VARCHAR(50) DEFAULT 'mobile_money', -- mobile_money, card, manual
  status VARCHAR(50) DEFAULT 'VERIFIED', -- PENDING, VERIFIED, FAILED
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES users(customer_id)
);

CREATE INDEX IF NOT EXISTS idx_payments_customer_id ON payments(customer_id);
CREATE INDEX IF NOT EXISTS idx_payments_transaction_id ON payments(transaction_id);

-- Notifications table
CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  customer_id VARCHAR(50) NOT NULL,
  type VARCHAR(50) NOT NULL, -- usage_alert, bill_ready, payment_reminder, cutoff_warning, payment_success
  title VARCHAR(255) NOT NULL,
  body TEXT,
  read BOOLEAN DEFAULT false,
  created_at BIGINT NOT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES users(customer_id)
);

CREATE INDEX IF NOT EXISTS idx_notifications_customer_id ON notifications(customer_id);
CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications(read);

-- Device Auth Users table (for authentication)
CREATE TABLE IF NOT EXISTS device_auth_users (
  id SERIAL PRIMARY KEY,
  device_id VARCHAR(100) NOT NULL UNIQUE,
  auth_token VARCHAR(500),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Insert initial settings
INSERT INTO settings (key, value) 
VALUES ('pricePerLiter', '2.5')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

INSERT INTO settings (key, value)
VALUES ('pricePerJerrycan', '50')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

INSERT INTO settings (key, value)
VALUES ('litersPerJerrycan', '20')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

-- Insert initial meta
INSERT INTO meta (key, value) 
VALUES ('lastCustomerNumber', '0')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

-- Sample data (from database.seed.json)
INSERT INTO users (
  customer_id, 
  name, 
  phone, 
  location, 
  house_number,
  device_id,
  payment_status,
  valve_status,
  valve_command,
  price_per_liter,
  total_liters,
  last_notified_liters,
  balance,
  monthly_bill,
  current_month,
  device_online,
  last_device_sync_at,
  updated_at
) VALUES (
  'WC-0001',
  'Demo Customer',
  '+250700000001',
  'Kigali City > Gasabo > Remera',
  'A-12',
  'ESP32-001',
  'PAID',
  'OPEN',
  'OPEN',
  2.5,
  128.6,
  125,
  0,
  0,
  '2026-05',
  true,
  1747954800000,
  to_timestamp(1747954800000::double precision / 1000)
) ON CONFLICT (customer_id) DO NOTHING;

-- Insert sample device
INSERT INTO devices (
  device_id,
  customer_id,
  tap_name,
  online,
  last_seen,
  last_telemetry_at,
  flow_rate_lpm,
  firmware_version,
  wifi_rssi,
  sensor_payload,
  allowed_liters,
  dispensed_liters,
  dispensed_cost,
  price_per_jerrycan,
  liters_per_jerrycan,
  auto_close_enabled,
  manual_closed,
  last_notified_jerrycans,
  current_valve_state
) VALUES (
  'ESP32-001',
  'WC-0001',
  'Main Yard Tap',
  true,
  1747954800000,
  1747954800000,
  2.4,
  'v1.0.0',
  -61,
  '{"flowSensor":"YF-S201","relay":"solenoid","waterPresent":true}'::jsonb,
  60,
  24,
  60,
  50,
  20,
  true,
  false,
  1,
  'OPEN'
) ON CONFLICT (device_id) DO NOTHING;

INSERT INTO device_telemetry (
  device_id,
  customer_id,
  recorded_at,
  liters_delta,
  flow_rate_lpm,
  valve_open,
  wifi_rssi,
  firmware_version,
  sensor_payload,
  raw_payload
) VALUES (
  'ESP32-001',
  'WC-0001',
  1747954800000,
  1.200,
  2.400,
  true,
  -61,
  'v1.0.0',
  '{"flowSensor":"YF-S201","waterPresent":true}'::jsonb,
  '{"source":"seed"}'::jsonb
) ON CONFLICT DO NOTHING;

-- Insert sample monthly usage
INSERT INTO monthly_usage (customer_id, month, day, liters)
VALUES 
  ('WC-0001', '2026-05', 'day01', 12.5),
  ('WC-0001', '2026-05', 'day02', 11.2),
  ('WC-0001', '2026-05', 'day03', 9.8),
  ('WC-0001', '2026-05', 'day04', 14.1)
ON CONFLICT (customer_id, month, day) DO NOTHING;

-- Insert sample bill
INSERT INTO bills (
  customer_id,
  month,
  total_liters,
  total_cost,
  highest_day_value,
  highest_day_liters,
  lowest_day_value,
  lowest_day_liters,
  average_liters,
  payment_status,
  generated_at
) VALUES (
  'WC-0001',
  '2026-05',
  47.6,
  2380,
  'day04',
  14.1,
  'day03',
  9.8,
  11.9,
  'PAID',
  1747954800000
) ON CONFLICT (customer_id, month) DO NOTHING;

-- Insert sample payment
INSERT INTO payments (
  id,
  customer_id,
  transaction_id,
  month,
  total_liters,
  amount_paid,
  paid_at,
  payment_method,
  status
) VALUES (
  'payment-001',
  'WC-0001',
  'TXN-DEMO-001',
  '2026-05',
  47.6,
  2380,
  1747954800000,
  'mobile_money',
  'VERIFIED'
) ON CONFLICT (id) DO NOTHING;

-- Insert sample notification
INSERT INTO notifications (
  customer_id,
  type,
  title,
  body,
  read,
  created_at
) VALUES (
  'WC-0001',
  'bill_ready',
  'Monthly bill ready',
  'Your 2026-05 bill is FRW 2380 for 47.6 L.',
  false,
  1747954800000
);

-- Create accounts from the mobile app or via POST /api/auth/register
INSERT INTO auth_users (
  id,
  email,
  password_hash,
  role,
  customer_id
) VALUES (
  'auth-demo-user',
  'demo@example.com',
  '$2a$10$6BSIdPSfN0WDr32nTsZ4feTVQW8zQu7oimoeHiVy7xxoA3tnuPdsu',
  'user',
  'WC-0001'
) ON CONFLICT (id) DO NOTHING;

INSERT INTO auth_users (
  id,
  email,
  password_hash,
  role,
  customer_id
) VALUES (
  'auth-demo-admin',
  'admin@water.gov',
  '$2a$10$jGPTYzq3.e3c360jLFtNdO82trBnLh40ooo5xJETmA8R5GNTf3b/2',
  'admin',
  NULL
) ON CONFLICT (id) DO NOTHING;

-- =============================================
-- RWADA ADMINISTRATIVE HIERARCHY & TAP PROTECTION
-- =============================================

CREATE TABLE IF NOT EXISTS provinces (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS location_districts (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  province_id INTEGER NOT NULL REFERENCES provinces(id)
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_location_districts_name_province ON location_districts(name, province_id);

CREATE TABLE IF NOT EXISTS sectors (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  district_id INTEGER NOT NULL REFERENCES location_districts(id)
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_sectors_name_district ON sectors(name, district_id);

DROP INDEX IF EXISTS idx_users_district_id;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_district_id_fkey;
ALTER TABLE users DROP COLUMN IF EXISTS district_id;
ALTER TABLE users ADD COLUMN IF NOT EXISTS sector_id INTEGER REFERENCES sectors(id);
CREATE INDEX IF NOT EXISTS idx_users_sector_id ON users(sector_id);

ALTER TABLE devices ADD COLUMN IF NOT EXISTS admin_registered BOOLEAN DEFAULT FALSE;
ALTER TABLE devices ADD COLUMN IF NOT EXISTS personal_pin VARCHAR(10);
CREATE INDEX IF NOT EXISTS idx_devices_admin_registered ON devices(admin_registered);

-- Provinces
INSERT INTO provinces (name) VALUES ('Eastern'), ('Northern'), ('Southern'), ('Western'), ('Kigali City')
ON CONFLICT (name) DO NOTHING;

-- Districts
INSERT INTO location_districts (name, province_id) VALUES
  ('Bugesera',1),('Gatsibo',1),('Kayonza',1),('Kirehe',1),('Ngoma',1),('Nyagatare',1),('Rwamagana',1),
  ('Burera',2),('Gakenke',2),('Gicumbi',2),('Musanze',2),('Rulindo',2),
  ('Gisagara',3),('Huye',3),('Kamonyi',3),('Muhanga',3),('Nyamagabe',3),('Nyanza',3),('Nyaruguru',3),('Ruhango',3),
  ('Karongi',4),('Ngororero',4),('Nyabihu',4),('Nyamasheke',4),('Rubavu',4),('Rusizi',4),('Rutsiro',4),
  ('Gasabo',5),('Kicukiro',5),('Nyarugenge',5)
ON CONFLICT (name, province_id) DO NOTHING;

-- Sectors
INSERT INTO sectors (name, district_id) VALUES
  -- Bugesera (1)
  ('Gashora',1),('Juru',1),('Kamabuye',1),('Mareba',1),('Mayange',1),('Musenyi',1),('Mwogo',1),('Ngeruka',1),('Nyamata',1),('Nyarugenge',1),('Rilima',1),('Ruhuha',1),('Rweru',1),('Shyara',1),
  -- Gatsibo (2)
  ('Gasange',2),('Gatsibo',2),('Gitoki',2),('Kabarore',2),('Kageyo',2),('Kiramuruzi',2),('Kiziguro',2),('Muhura',2),('Murambi',2),('Ngarama',2),('Nyagihanga',2),('Remera',2),('Rugarama',2),('Rwimbogo',2),
  -- Kayonza (3)
  ('Gahini',3),('Kabare',3),('Kabarondo',3),('Mukarange',3),('Murama',3),('Murundi',3),('Mwiri',3),('Ndego',3),('Nyamirama',3),('Rukara',3),('Ruramira',3),('Rwinkwavu',3),
  -- Kirehe (4)
  ('Gahara',4),('Gatore',4),('Kigarama',4),('Kigina',4),('Mahama',4),('Mpanga',4),('Musaza',4),('Mushikiri',4),('Nasho',4),('Nyamugari',4),('Nyarubuye',4),
  -- Ngoma (5)
  ('Gashanda',5),('Jarama',5),('Karembo',5),('Kazo',5),('Kibungo',5),('Mugesera',5),('Murama',5),('Mutenderi',5),('Remera',5),('Rukira',5),('Rukumberi',5),('Rurenge',5),('Sake',5),('Zaza',5),
  -- Nyagatare (6)
  ('Gatunda',6),('Karama',6),('Karangazi',6),('Katabagemu',6),('Kiyombe',6),('Matimba',6),('Mimuli',6),('Mukama',6),('Musheli',6),('Nyagatare',6),('Rukomo',6),('Rwempasha',6),('Rwimiyaga',6),('Tabagwe',6),
  -- Rwamagana (7)
  ('Fumbwe',7),('Gahengeri',7),('Gishari',7),('Karenge',7),('Kigabiro',7),('Muhazi',7),('Munyaga',7),('Munyiginya',7),('Musha',7),('Muyumbu',7),('Nyakariro',7),('Nzige',7),('Rubona',7),
  -- Burera (8)
  ('Bungwe',8),('Butaro',8),('Cyanika',8),('Cyeru',8),('Gahunga',8),('Gatebe',8),('Gitovu',8),('Kagogo',8),('Kinoni',8),('Kinyababa',8),('Kivuye',8),('Nemba',8),('Rugarama',8),('Rugendabari',8),('Ruhunde',8),('Rusarabuye',8),('Rwerere',8),
  -- Gakenke (9)
  ('Busengo',9),('Coko',9),('Cyabingo',9),('Gakenke',9),('Gashenyi',9),('Janja',9),('Kamubuga',9),('Karambo',9),('Kivuruga',9),('Mataba',9),('Minazi',9),('Mugunga',9),('Muhondo',9),('Muyongwe',9),('Muzo',9),('Nemba',9),('Ruli',9),('Rusasa',9),('Rushashi',9),
  -- Gicumbi (10)
  ('Bukure',10),('Bwisige',10),('Byumba',10),('Cyumba',10),('Giti',10),('Kaniga',10),('Manyagiro',10),('Miyove',10),('Kageyo',10),('Mukarange',10),('Muko',10),('Mutete',10),('Nyamiyaga',10),('Nyankenke',10),('Rubaya',10),('Rukomo',10),('Rushaki',10),('Rutare',10),('Ruvune',10),('Rwamiko',10),('Shangasha',10),
  -- Musanze (11)
  ('Busogo',11),('Cyuve',11),('Gacaca',11),('Gashaki',11),('Gataraga',11),('Kimonyi',11),('Kinigi',11),('Muhoza',11),('Muko',11),('Nkotsi',11),('Nyange',11),('Remera',11),('Rwaza',11),('Shingiro',11),
  -- Rulindo (12)
  ('Base',12),('Burega',12),('Bushoki',12),('Buyoga',12),('Cyinzuzi',12),('Cyungo',12),('Kinihira',12),('Kisaro',12),('Masoro',12),('Mbogo',12),('Murambi',12),('Ngoma',12),('Ntarabana',12),('Rukozo',12),('Rusiga',12),('Shyorongi',12),('Tumba',12),
  -- Gisagara (13)
  ('Gikonko',13),('Gishubi',13),('Kansi',13),('Kibirizi',13),('Kigembe',13),('Mamba',13),('Muganza',13),('Mukindo',13),('Musha',13),('Ndora',13),('Nyanza',13),('Save',13),
  -- Huye (14)
  ('Gishamvu',14),('Karama',14),('Kigoma',14),('Kinazi',14),('Maraba',14),('Mbazi',14),('Mukura',14),('Ngoma',14),('Ruhashya',14),('Rusatira',14),('Rwaniro',14),('Simbi',14),('Tumba',14),
  -- Kamonyi (15)
  ('Gacurabwenge',15),('Karama',15),('Kayenzi',15),('Kayumbu',15),('Mugina',15),('Musambira',15),('Ngamba',15),('Nyamiyaga',15),('Nyarubaka',15),('Rugarika',15),('Rukoma',15),('Runda',15),
  -- Muhanga (16)
  ('Cyeza',16),('Kabacuzi',16),('Kibangu',16),('Kiyumba',16),('Muhanga',16),('Mushishiro',16),('Nyabinoni',16),('Nyamabuye',16),('Nyarusange',16),('Rongi',16),('Rugendabari',16),('Shyogwe',16),
  -- Nyamagabe (17)
  ('Buruhukiro',17),('Cyanika',17),('Gasaka',17),('Gatare',17),('Kaduha',17),('Kamegeri',17),('Kibirizi',17),('Kibumbwe',17),('Kitabi',17),('Mbazi',17),('Mugano',17),('Musange',17),('Musebeya',17),('Mushubi',17),('Nkomane',17),('Tare',17),('Uwinkingi',17),
  -- Nyanza (18)
  ('Busasamana',18),('Busoro',18),('Cyabakamyi',18),('Kibirizi',18),('Kigoma',18),('Mukingo',18),('Muyira',18),('Ntyazo',18),('Nyagisozi',18),('Rwabicuma',18),
  -- Nyaruguru (19)
  ('Cyahinda',19),('Kibeho',19),('Kivu',19),('Mata',19),('Muganza',19),('Munini',19),('Ngera',19),('Ngoma',19),('Nyabimata',19),('Nyagisozi',19),('Ruheru',19),('Ruramba',19),('Rusenge',19),
  -- Ruhango (20)
  ('Bweramana',20),('Byimana',20),('Kabagali',20),('Kinazi',20),('Kinihira',20),('Mbuye',20),('Mwendo',20),('Ntongwe',20),('Ruhango',20),
  -- Karongi (21)
  ('Bwishyura',21),('Gashari',21),('Gishyita',21),('Gitesi',21),('Mubuga',21),('Murambi',21),('Murundi',21),('Mutuntu',21),('Rubengera',21),('Rugabano',21),('Ruganda',21),('Twumba',21),
  -- Ngororero (22)
  ('Bwira',22),('Gatumba',22),('Hindiro',22),('Kabaya',22),('Kageyo',22),('Kavumu',22),('Matyazo',22),('Muhanda',22),('Muhororo',22),('Ndaro',22),('Ngororero',22),('Nyange',22),('Sovu',22),
  -- Nyabihu (23)
  ('Bigogwe',23),('Jenda',23),('Jomba',23),('Kabatwa',23),('Karago',23),('Kintobo',23),('Mukamira',23),('Muringa',23),('Rambura',23),('Rugera',23),('Rurembo',23),('Shyira',23),
  -- Nyamasheke (24)
  ('Bushekeri',24),('Bushenge',24),('Cyato',24),('Gihombo',24),('Kagano',24),('Kanjongo',24),('Karambi',24),('Karengera',24),('Kirimbi',24),('Macuba',24),('Nyabitekeri',24),('Rangiro',24),('Ruharambuga',24),('Shangi',24),
  -- Rubavu (25)
  ('Bugeshi',25),('Busasamana',25),('Cyanzarwe',25),('Gisenyi',25),('Kanama',25),('Kanzenze',25),('Mudende',25),('Nyakiriba',25),('Nyamyumba',25),('Nyundo',25),('Rubavu',25),('Rugerero',25),
  -- Rusizi (26)
  ('Bugarama',26),('Butare',26),('Bweyeye',26),('Gashonga',26),('Giheke',26),('Gihundwe',26),('Gikundamvura',26),('Gitambi',26),('Kamembe',26),('Muganza',26),('Mururu',26),('Nkanka',26),('Nkombo',26),('Nkungu',26),('Nyakabuye',26),('Nyakarenzo',26),('Nzahaha',26),('Rwimbogo',26),
  -- Rutsiro (27)
  ('Boneza',27),('Gihango',27),('Kigeyo',27),('Kivumu',27),('Manihira',27),('Mukura',27),('Murunda',27),('Musasa',27),('Mushonyi',27),('Mushubati',27),('Nyabirasi',27),('Ruhango',27),('Rusebeya',27),
  -- Gasabo (28)
  ('Bumbogo',28),('Gatsata',28),('Jali',28),('Gikomero',28),('Gisozi',28),('Jabana',28),('Kacyiru',28),('Kimihurura',28),('Kimironko',28),('Kinyinya',28),('Ndera',28),('Nduba',28),('Remera',28),('Rusororo',28),('Rutunga',28),
  -- Kicukiro (29)
  ('Gahanga',29),('Gatenga',29),('Gikondo',29),('Kagarama',29),('Kanombe',29),('Kicukiro',29),('Kigarama',29),('Masaka',29),('Niboye',29),('Nyarugunga',29),
  -- Nyarugenge (30)
  ('Gitega',30),('Kanyinya',30),('Kigali',30),('Kimisagara',30),('Mageragere',30),('Muhima',30),('Nyakabanda',30),('Nyamirambo',30),('Nyarugenge',30),('Rwezamenyo',30)
ON CONFLICT (name, district_id) DO NOTHING;

UPDATE users
SET sector_id = (
  SELECT s.id
  FROM sectors s
  JOIN location_districts ld ON ld.id = s.district_id
  WHERE s.name = 'Remera' AND ld.name = 'Gasabo'
  LIMIT 1
),
updated_at = CURRENT_TIMESTAMP
WHERE customer_id = 'WC-0001';

COMMIT;
