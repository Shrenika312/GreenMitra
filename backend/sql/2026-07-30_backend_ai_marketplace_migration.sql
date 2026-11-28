-- Non-destructive GreenMitra backend/AI marketplace migration.
-- Run after selecting the GreenMitra database:
-- USE greenmitra;

ALTER TABLE users
  MODIFY role ENUM('admin', 'vendor', 'customer', 'student', 'researcher') NOT NULL DEFAULT 'customer';

ALTER TABLE plants
  ADD COLUMN IF NOT EXISTS plant_name VARCHAR(150) NULL,
  ADD COLUMN IF NOT EXISTS price DECIMAL(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS stock_quantity INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS seed_available TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS vendor_id INT NULL,
  ADD COLUMN IF NOT EXISTS vendor_name VARCHAR(150) NULL,
  ADD COLUMN IF NOT EXISTS model_url VARCHAR(500) NULL,
  ADD COLUMN IF NOT EXISTS status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'approved',
  ADD COLUMN IF NOT EXISTS popularity INT NOT NULL DEFAULT 0;

UPDATE plants SET plant_name = name WHERE plant_name IS NULL;

ALTER TABLE batches
  ADD COLUMN IF NOT EXISTS packaging_date DATE NULL;

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS total_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS vendor_id INT NULL,
  ADD INDEX IF NOT EXISTS idx_orders_vendor (vendor_id),
  ADD INDEX IF NOT EXISTS idx_orders_status (status),
  MODIFY status ENUM('pending', 'processing', 'completed', 'cancelled', 'verified', 'approved', 'dispatched', 'delivered') DEFAULT 'pending';

-- Backfill orders.vendor_id from plant/batch vendor for existing orders
UPDATE orders o
  LEFT JOIN plants p ON p.id = o.plant_id
  LEFT JOIN batches b ON b.id = o.batch_id
  SET o.vendor_id = COALESCE(p.vendor_id, b.vendor_id)
  WHERE o.vendor_id IS NULL;

ALTER TABLE traceability_logs
  ADD COLUMN IF NOT EXISTS timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP;

CREATE TABLE IF NOT EXISTS wishlist (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  plant_id INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_wishlist_item (user_id, plant_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (plant_id) REFERENCES plants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS plant_reviews (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  plant_id INT NOT NULL,
  rating INT NOT NULL,
  review TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY unique_plant_review (user_id, plant_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (plant_id) REFERENCES plants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NULL,
  type VARCHAR(80) NOT NULL,
  title VARCHAR(150) NOT NULL,
  message TEXT NOT NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS plant_parts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  plant_id INT NOT NULL,
  part_name VARCHAR(100) NOT NULL,
  medicinal_uses TEXT NULL,
  benefits TEXT NULL,
  traditional_uses TEXT NULL,
  preparation TEXT NULL,
  safety_information TEXT NULL,
  model_node_name VARCHAR(100) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY unique_plant_part (plant_id, part_name),
  FOREIGN KEY (plant_id) REFERENCES plants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
