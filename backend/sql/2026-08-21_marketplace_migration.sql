-- ============================================================
-- GreenMitra: Plant Store / Marketplace Order System migration
-- Non-destructive. Run after selecting the GreenMitra database:
--   USE greenmitra;
-- ============================================================

-- 1. Extend `orders` with marketplace columns (idempotent)
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS order_id VARCHAR(50) NULL,
  ADD COLUMN IF NOT EXISTS delivery_address TEXT NULL,
  ADD COLUMN IF NOT EXISTS unit_price DECIMAL(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS order_status ENUM(
    'pending_vendor_approval','approved_awaiting_payment','payment_processing',
    'payment_completed','payment_failed','cod_confirmed','order_confirmed',
    'preparing_plant','packed','picked_up','in_transit','out_for_delivery',
    'delivered','rejected','cancelled'
  ) NOT NULL DEFAULT 'pending_vendor_approval',
  ADD COLUMN IF NOT EXISTS payment_method ENUM('pending','cod','online') NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS payment_status ENUM('Pending','Processing','Paid','Failed','Refunded') NOT NULL DEFAULT 'Pending',
  ADD COLUMN IF NOT EXISTS transaction_id VARCHAR(255) NULL,
  ADD COLUMN IF NOT EXISTS tracking_number VARCHAR(100) NULL,
  ADD COLUMN IF NOT EXISTS current_location VARCHAR(255) NULL,
  ADD COLUMN IF NOT EXISTS expected_delivery_date DATE NULL,
  ADD COLUMN IF NOT EXISTS notes TEXT NULL;

ALTER TABLE orders ADD UNIQUE INDEX IF NOT EXISTS uk_orders_order_id (order_id);

-- 2. Extend `notifications` for marketplace (vendor + order targeting)
ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS vendor_id INT NULL,
  ADD COLUMN IF NOT EXISTS order_id INT NULL;

-- 3. Order tracking audit trail (status changes with location/notes)
CREATE TABLE IF NOT EXISTS order_tracking (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  status VARCHAR(80) NOT NULL,
  location VARCHAR(255) NULL,
  notes TEXT NULL,
  updated_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_order_tracking_order (order_id),
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 4. Payments ledger
CREATE TABLE IF NOT EXISTS payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  user_id INT NOT NULL,
  amount DECIMAL(10,2) NOT NULL DEFAULT 0,
  payment_method ENUM('pending','cod','online') NOT NULL DEFAULT 'pending',
  transaction_id VARCHAR(255) NULL,
  payment_status ENUM('Pending','Processing','Paid','Failed','Refunded') NOT NULL DEFAULT 'Pending',
  payment_date TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_payments_order (order_id),
  INDEX idx_payments_status (payment_status),
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
