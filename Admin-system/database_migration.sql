-- Admin System database migration
-- The main schema already contains the Rwanda hierarchy and tap-protection columns.
-- Run `cd backend && npm run migrate` first, then use this script as a safe sync step.

BEGIN;

CREATE TABLE IF NOT EXISTS provinces (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS location_districts (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  province_id INTEGER NOT NULL REFERENCES provinces(id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_location_districts_name_province
  ON location_districts(name, province_id);

CREATE TABLE IF NOT EXISTS sectors (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  district_id INTEGER NOT NULL REFERENCES location_districts(id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_sectors_name_district
  ON sectors(name, district_id);

ALTER TABLE users ADD COLUMN IF NOT EXISTS sector_id INTEGER REFERENCES sectors(id);
CREATE INDEX IF NOT EXISTS idx_users_sector_id ON users(sector_id);

ALTER TABLE devices ADD COLUMN IF NOT EXISTS admin_registered BOOLEAN DEFAULT FALSE;
ALTER TABLE devices ADD COLUMN IF NOT EXISTS personal_pin VARCHAR(255);
ALTER TABLE devices ALTER COLUMN personal_pin TYPE VARCHAR(255);
CREATE INDEX IF NOT EXISTS idx_devices_admin_registered ON devices(admin_registered);

COMMIT;
