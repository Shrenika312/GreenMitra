-- GreenMitra MySQL schema

DROP TABLE IF EXISTS notifications;
DROP TABLE IF EXISTS plant_reviews;
DROP TABLE IF EXISTS wishlist;
DROP TABLE IF EXISTS plant_parts;
DROP TABLE IF EXISTS verification_logs;
DROP TABLE IF EXISTS traceability_logs;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS batches;
DROP TABLE IF EXISTS plants;
DROP TABLE IF EXISTS users;

CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role ENUM('admin', 'vendor', 'customer', 'student', 'researcher') NOT NULL DEFAULT 'customer',
  institution VARCHAR(255) NULL,
  phone VARCHAR(30) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE plants (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  plant_name VARCHAR(150) NULL,
  scientific_name VARCHAR(200) NOT NULL UNIQUE,
  medicinal_uses TEXT NULL,
  description TEXT NULL,
  price DECIMAL(10,2) NOT NULL DEFAULT 0,
  category VARCHAR(100) NULL,
  stock_quantity INT NOT NULL DEFAULT 0,
  seed_available TINYINT(1) NOT NULL DEFAULT 0,
  vendor_id INT NULL,
  vendor_name VARCHAR(150) NULL,
  family VARCHAR(150) NULL,
  plant_parts SET('leaves', 'roots', 'bark', 'seeds', 'flowers', 'whole_plant') NOT NULL DEFAULT 'leaves',
  benefits TEXT NULL,
  habitat TEXT NULL,
  image_url VARCHAR(500) NULL,
  model_url VARCHAR(500) NULL,
  status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'approved',
  popularity INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_plants_status (status),
  INDEX idx_plants_vendor (vendor_id),
  FOREIGN KEY (vendor_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE batches (
  id INT AUTO_INCREMENT PRIMARY KEY,
  plant_id INT NOT NULL,
  vendor_id INT NOT NULL,
  batch_code VARCHAR(100) NOT NULL UNIQUE,
  harvest_date DATE NULL,
  packaging_date DATE NULL,
  expiry_date DATE NULL,
  quantity_available INT DEFAULT 0,
  quality_grade ENUM('A', 'B', 'C') DEFAULT 'B',
  status ENUM('raw', 'verified', 'packaged', 'dispatched', 'delivered') DEFAULT 'verified',
  qr_code VARCHAR(500) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (plant_id) REFERENCES plants(id) ON DELETE CASCADE,
  FOREIGN KEY (vendor_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  plant_id INT NOT NULL,
  batch_id INT NULL,
  vendor_id INT NULL,
  quantity INT NOT NULL DEFAULT 1,
  total_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
  status ENUM('pending', 'processing', 'completed', 'cancelled', 'verified', 'approved', 'dispatched', 'delivered') DEFAULT 'pending',
  qr_code VARCHAR(500) NULL,
  placed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (plant_id) REFERENCES plants(id) ON DELETE CASCADE,
  FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL,
  FOREIGN KEY (vendor_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_orders_vendor (vendor_id),
  INDEX idx_orders_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE traceability_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  batch_id INT NOT NULL,
  stage VARCHAR(150) NOT NULL,
  location VARCHAR(255) NULL,
  note TEXT NULL,
  timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE verification_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NULL,
  batch_id INT NULL,
  plant_id INT NOT NULL,
  image_filename VARCHAR(500) NULL,
  species_predicted VARCHAR(255) NULL,
  confidence DECIMAL(5,2) NULL,
  status ENUM('verified', 'unverified', 'review_required') DEFAULT 'review_required',
  model_version VARCHAR(100) NULL,
  message TEXT NULL,
  processed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL,
  FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL,
  FOREIGN KEY (plant_id) REFERENCES plants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE wishlist (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  plant_id INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_wishlist_item (user_id, plant_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (plant_id) REFERENCES plants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE plant_reviews (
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

CREATE TABLE notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NULL,
  type VARCHAR(80) NOT NULL,
  title VARCHAR(150) NOT NULL,
  message TEXT NOT NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE plant_parts (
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
