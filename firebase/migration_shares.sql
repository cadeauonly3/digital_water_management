BEGIN;

-- Water prepaid balance per user
CREATE TABLE IF NOT EXISTS water_balance (
  id SERIAL PRIMARY KEY,
  customer_id VARCHAR(50) NOT NULL UNIQUE,
  balance_liters DECIMAL(10, 2) DEFAULT 0,
  total_purchased_liters DECIMAL(10, 2) DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES users(customer_id)
);

-- Water purchase records
CREATE TABLE IF NOT EXISTS water_purchases (
  id SERIAL PRIMARY KEY,
  customer_id VARCHAR(50) NOT NULL,
  liters DECIMAL(10, 2) NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  transaction_id VARCHAR(100) NOT NULL UNIQUE,
  status VARCHAR(20) DEFAULT 'COMPLETED',
  created_at BIGINT NOT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES users(customer_id)
);

CREATE INDEX IF NOT EXISTS idx_water_purchases_customer_id ON water_purchases(customer_id);
CREATE INDEX IF NOT EXISTS idx_water_purchases_created_at ON water_purchases(created_at);

-- Water sharing between users/taps
CREATE TABLE IF NOT EXISTS water_shares (
  id SERIAL PRIMARY KEY,
  from_customer_id VARCHAR(50) NOT NULL,
  to_customer_id VARCHAR(50) NOT NULL,
  from_device_id VARCHAR(100),
  to_device_id VARCHAR(100) NOT NULL,
  to_device_name VARCHAR(150),
  allocated_liters DECIMAL(10, 2) DEFAULT 0,
  status VARCHAR(20) DEFAULT 'pending',
  created_at BIGINT NOT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (from_customer_id) REFERENCES users(customer_id),
  FOREIGN KEY (to_customer_id) REFERENCES users(customer_id),
  FOREIGN KEY (to_device_id) REFERENCES devices(device_id)
);

CREATE INDEX IF NOT EXISTS idx_water_shares_from ON water_shares(from_customer_id);
CREATE INDEX IF NOT EXISTS idx_water_shares_to ON water_shares(to_customer_id);
CREATE INDEX IF NOT EXISTS idx_water_shares_status ON water_shares(status);
CREATE INDEX IF NOT EXISTS idx_water_shares_to_device ON water_shares(to_device_id);

-- Shared device access control
CREATE TABLE IF NOT EXISTS shared_device_access (
  id SERIAL PRIMARY KEY,
  share_id INTEGER NOT NULL,
  device_id VARCHAR(100) NOT NULL,
  customer_id VARCHAR(50) NOT NULL,
  can_open_close BOOLEAN DEFAULT true,
  can_set_limit BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (share_id) REFERENCES water_shares(id),
  FOREIGN KEY (device_id) REFERENCES devices(device_id),
  FOREIGN KEY (customer_id) REFERENCES users(customer_id)
);

CREATE INDEX IF NOT EXISTS idx_shared_device_access_device ON shared_device_access(device_id);
CREATE INDEX IF NOT EXISTS idx_shared_device_access_customer ON shared_device_access(customer_id);

COMMIT;
