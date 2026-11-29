const mysql = require("mysql2");
const bcrypt = require("bcryptjs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const dbName = process.env.DB_NAME || "greenmitra";

const dbConfig = {
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  multipleStatements: true,
  connectTimeout: Number(process.env.DB_CONNECT_TIMEOUT || 10000),
};

// Use a pool instead of a single shared connection. A lone createConnection()
// dies permanently after a MySQL restart / timeout / network drop, which makes
// every subsequent query fail with "Can't add new command when connection is in
// closed state". The pool opens connections lazily and transparently replaces
// dead ones, so the API self-heals without a server restart.
const db = mysql.createPool({
  ...dbConfig,
  database: dbName,
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 10),
  waitForConnections: true,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
});

const query = (sql, params = []) => db.promise().query(sql, params);

// The pool connects directly to `dbName`, so the database must exist before a
// pooled connection can be opened. CREATE DATABASE cannot run on a connection
// that already selected a database, so it uses a separate bootstrap connection.
const ensureDatabaseExists = async () => {
  const bootstrap = mysql.createConnection(dbConfig);
  try {
    await bootstrap.promise().query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\``);
  } finally {
    try {
      await bootstrap.promise().end();
    } catch (closeError) {
      // Ignore bootstrap connection shutdown errors.
    }
  }
};

const ensureColumn = async (table, column, definition) => {
  const [rows] = await query(
    `SELECT COUNT(*) AS count
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [dbName, table, column]
  );

  if (rows[0].count === 0) {
    await query(`ALTER TABLE \`${table}\` ADD COLUMN ${definition}`);
  }
};

const ensureIndex = async (table, indexName, definition) => {
  const [rows] = await query(
    `SELECT COUNT(*) AS count
     FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND INDEX_NAME = ?`,
    [dbName, table, indexName]
  );

  if (rows[0].count === 0) {
    await query(`ALTER TABLE \`${table}\` ADD ${definition}`);
  }
};

const initializeDatabase = async () => {
  try {
    await ensureDatabaseExists();

    await query(`
      CREATE TABLE IF NOT EXISTS users (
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

      CREATE TABLE IF NOT EXISTS plants (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(150) NOT NULL,
        plant_name VARCHAR(150) NULL,
        scientific_name VARCHAR(200) NOT NULL,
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
        UNIQUE KEY unique_scientific_name (scientific_name),
        INDEX idx_plants_status (status),
        INDEX idx_plants_vendor (vendor_id),
        FOREIGN KEY (vendor_id) REFERENCES users(id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

      CREATE TABLE IF NOT EXISTS batches (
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

      CREATE TABLE IF NOT EXISTS orders (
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
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (plant_id) REFERENCES plants(id) ON DELETE CASCADE,
        FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE SET NULL,
        FOREIGN KEY (vendor_id) REFERENCES users(id) ON DELETE SET NULL,
        INDEX idx_orders_vendor (vendor_id),
        INDEX idx_orders_status (status)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

      CREATE TABLE IF NOT EXISTS traceability_logs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        batch_id INT NOT NULL,
        stage VARCHAR(150) NOT NULL,
        location VARCHAR(255) NULL,
        note TEXT NULL,
        timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (batch_id) REFERENCES batches(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

      CREATE TABLE IF NOT EXISTS verification_logs (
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

      CREATE TABLE IF NOT EXISTS revoked_tokens (
        id INT AUTO_INCREMENT PRIMARY KEY,
        token_hash CHAR(64) NOT NULL UNIQUE,
        expires_at DATETIME NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_revoked_tokens_expires (expires_at)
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

       CREATE TABLE IF NOT EXISTS payments (
         id INT AUTO_INCREMENT PRIMARY KEY,
         order_id INT NOT NULL,
         user_id INT NOT NULL,
         amount DECIMAL(10,2) NOT NULL DEFAULT 0,
         payment_method ENUM('pending','cod','online') NOT NULL DEFAULT 'pending',
         transaction_id VARCHAR(255) NULL,
         gateway_order_id VARCHAR(255) NULL,
         payment_status ENUM('Pending','Processing','Paid','Failed','Refunded') NOT NULL DEFAULT 'Pending',
         payment_date TIMESTAMP NULL,
         created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
         INDEX idx_payments_order (order_id),
         INDEX idx_payments_status (payment_status),
         FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
         FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
       ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
     `);

    await query("ALTER TABLE users MODIFY role ENUM('admin', 'vendor', 'customer', 'student', 'researcher') NOT NULL DEFAULT 'customer'");
    // ===== Ensure marketplace plant columns =====

await ensureColumn(
  "plants",
  "plant_name",
  "plant_name VARCHAR(150) NULL"
);

await ensureColumn(
  "plants",
  "scientific_name",
  "scientific_name VARCHAR(200) NULL"
);

await ensureColumn(
  "plants",
  "medicinal_uses",
  "medicinal_uses TEXT NULL"
);

await ensureColumn(
  "plants",
  "description",
  "description TEXT NULL"
);

await ensureColumn(
  "plants",
  "category",
  "category VARCHAR(100) NULL"
);

await ensureColumn(
  "plants",
  "family",
  "family VARCHAR(150) NULL"
);

await ensureColumn(
  "plants",
  "plant_parts",
  "plant_parts SET('leaves','roots','bark','seeds','flowers','whole_plant') NULL"
);

await ensureColumn(
  "plants",
  "benefits",
  "benefits TEXT NULL"
);

await ensureColumn(
  "plants",
  "habitat",
  "habitat TEXT NULL"
);

await ensureColumn(
  "plants",
  "image_url",
  "image_url VARCHAR(500) NULL"
);

await ensureColumn(
  "plants",
  "price",
  "price DECIMAL(10,2) NOT NULL DEFAULT 0"
);

await ensureColumn(
  "plants",
  "stock_quantity",
  "stock_quantity INT NOT NULL DEFAULT 0"
);

await ensureColumn(
  "plants",
  "seed_available",
  "seed_available TINYINT(1) NOT NULL DEFAULT 0"
);

await ensureColumn(
  "plants",
  "vendor_id",
  "vendor_id INT NULL"
);

await ensureColumn(
  "plants",
  "vendor_name",
  "vendor_name VARCHAR(150) NULL"
);

await ensureColumn(
  "plants",
  "model_url",
  "model_url VARCHAR(500) NULL"
);

await ensureColumn(
  "plants",
  "status",
  "status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'approved'"
);

await ensureColumn(
  "plants",
  "popularity",
  "popularity INT NOT NULL DEFAULT 0"
);
    await ensureColumn("batches", "packaging_date", "packaging_date DATE NULL");
    await ensureColumn("orders", "total_amount", "total_amount DECIMAL(10,2) NOT NULL DEFAULT 0");
    await ensureColumn("orders", "vendor_id", "vendor_id INT NULL");
    await ensureColumn("orders", "batch_id", "batch_id INT NULL");
    await ensureColumn(
  "orders",
  "placed_at",
  "placed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP"
);
    await query("ALTER TABLE orders MODIFY status ENUM('pending', 'processing', 'completed', 'cancelled', 'verified', 'approved', 'dispatched', 'delivered') DEFAULT 'pending'");
    await ensureColumn("traceability_logs", "timestamp", "timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP");
    await ensureColumn(
  "traceability_logs",
  "recorded_at",
  "recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP"
);
await ensureColumn(
  "traceability_logs",
  "note",
  "note TEXT NULL"
);

    await query(`
  ALTER TABLE plants
  MODIFY scientific_name VARCHAR(200) NULL
`);

    // ===== Plant Store / Marketplace order schema extensions =====
    // orders: marketplace order columns (idempotent — preserves existing data)
    await ensureColumn("orders", "order_id", "order_id VARCHAR(50) NULL");
    await ensureColumn("orders", "delivery_address", "delivery_address TEXT NULL");
    await ensureColumn("orders", "unit_price", "unit_price DECIMAL(10,2) NOT NULL DEFAULT 0");
    await ensureColumn("orders", "order_status", "order_status ENUM('pending_vendor_approval','approved_awaiting_payment','payment_processing','payment_completed','payment_failed','cod_confirmed','order_confirmed','preparing_plant','packed','picked_up','in_transit','out_for_delivery','delivered','rejected','cancelled') NOT NULL DEFAULT 'pending_vendor_approval'");
    await ensureColumn("orders", "payment_method", "payment_method ENUM('pending','cod','online') NOT NULL DEFAULT 'pending'");
    await ensureColumn("orders", "payment_status", "payment_status ENUM('Pending','Processing','Paid','Failed','Refunded') NOT NULL DEFAULT 'Pending'");
    await ensureColumn("orders", "transaction_id", "transaction_id VARCHAR(255) NULL");
    await ensureColumn("orders", "tracking_number", "tracking_number VARCHAR(100) NULL");
    await ensureColumn("orders", "current_location", "current_location VARCHAR(255) NULL");
    await ensureColumn("orders", "expected_delivery_date", "expected_delivery_date DATE NULL");
    await ensureColumn("orders", "notes", "notes TEXT NULL");
    await ensureColumn("orders", "customer_name", "customer_name VARCHAR(100) NULL");
    await ensureColumn("orders", "customer_phone", "customer_phone VARCHAR(30) NULL");
    await ensureColumn("orders", "customer_email", "customer_email VARCHAR(150) NULL");
    await ensureColumn("orders", "created_at", "created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP");
    await ensureIndex("orders", "uk_orders_order_id", "UNIQUE INDEX uk_orders_order_id (order_id)");
    await ensureIndex(
  "orders",
  "idx_orders_user_created",
  "INDEX idx_orders_user_created (user_id, created_at)"
);

await ensureIndex(
  "orders",
  "idx_orders_plant",
  "INDEX idx_orders_plant (plant_id)"
);

    // notifications: marketplace columns (vendor_id + order_id) for vendor/user notifications
    await ensureColumn("notifications", "vendor_id", "vendor_id INT NULL");
    await ensureColumn("notifications", "order_id", "order_id INT NULL");

    // payments: online payment gateway metadata
    await ensureColumn("payments", "gateway_order_id", "gateway_order_id VARCHAR(255) NULL");

    // users: delivery address columns (optional profile fields for marketplace)
    await ensureColumn("users", "phone", "phone VARCHAR(30) NULL");
    await ensureColumn("users", "address", "address TEXT NULL");
    await ensureColumn("users", "city", "city VARCHAR(100) NULL");
    await ensureColumn("users", "state", "state VARCHAR(100) NULL");
    await ensureColumn("users", "pincode", "pincode VARCHAR(20) NULL");
    await ensureColumn("users", "country", "country VARCHAR(100) NULL");

    // Backfill orders.vendor_id for existing orders
    // Backfill orders.vendor_id for existing orders.
// Current database structure:
// orders.batch_id -> batches.id
// batches.plant_id -> plants.id
// plants.vendor_id -> vendor

await query(`

  UPDATE orders o

  LEFT JOIN batches b
    ON b.id = o.batch_id

  LEFT JOIN plants p
    ON p.id = b.plant_id

  SET o.vendor_id = p.vendor_id

  WHERE o.vendor_id IS NULL
    AND o.batch_id IS NOT NULL
    AND p.vendor_id IS NOT NULL

`);

    await query("UPDATE plants SET plant_name = name WHERE plant_name IS NULL");
    await query("UPDATE plants SET status = 'rejected' WHERE name LIKE 'Smoke %' OR scientific_name LIKE '% smoke %'");

    const [adminRows] = await query("SELECT COUNT(*) AS count FROM users WHERE email = ?", ["admin@greenmitra.com"]);
    if (adminRows[0].count === 0) {
      const adminPassword = bcrypt.hashSync(process.env.DEFAULT_ADMIN_PASSWORD || "admin123", 10);
      await query(
        "INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)",
        ["Admin GreenMitra", "admin@greenmitra.com", adminPassword, "admin"]
      );
    }

    const samplePlants = [
      {
        name: "Tulsi",
        scientific_name: "Ocimum tenuiflorum",
        category: "Ayurveda",
        family: "Lamiaceae",
        plant_parts: "leaves",
        description: "Holy basil used in traditional AYUSH practices for daily wellness and respiratory comfort.",
        medicinal_uses: "Supports immunity, respiratory wellness, cough relief, digestion, and stress balance.",
        benefits: "Immune support, anti-inflammatory support, antioxidant properties, and mental clarity.",
        habitat: "Thrives in warm climates, sunny balconies, gardens, and well-drained soil.",
        image_url: "assets/tulasi.avif",
        price: 99,
        stock_quantity: 25,
        seed_available: 1,
      },
      {
        name: "Ashwagandha",
        scientific_name: "Withania somnifera",
        category: "Ayurveda",
        family: "Solanaceae",
        plant_parts: "roots",
        description: "A valued adaptogenic herb used to support resilience, vitality, and relaxation.",
        medicinal_uses: "Helps support stress management, sleep quality, energy, and nervous system wellness.",
        benefits: "Adaptogenic support, vitality, calmness, and recovery.",
        habitat: "Grows well in dry, sunny areas with sandy or well-drained soil.",
        image_url: "assets/ashwagandha.webp",
        price: 149,
        stock_quantity: 18,
        seed_available: 1,
      },
      {
        name: "Neem",
        scientific_name: "Azadirachta indica",
        category: "Ayurveda",
        family: "Meliaceae",
        plant_parts: "leaves",
        description: "A classic medicinal tree known for skin, oral hygiene, and natural cleansing uses.",
        medicinal_uses: "Used for skin care, oral hygiene, immune support, and natural pest control.",
        benefits: "Antimicrobial support, skin wellness, garden protection, and purification.",
        habitat: "Common in tropical and subtropical regions; prefers sunlight and low watering once mature.",
        image_url: "assets/neem.webp",
        price: 129,
        stock_quantity: 35,
        seed_available: 1,
      },
      {
        name: "Aloe Vera",
        scientific_name: "Aloe barbadensis miller",
        category: "Ayurveda",
        family: "Asphodelaceae",
        plant_parts: "leaves",
        description: "A succulent medicinal plant widely used for soothing skin and hydration support.",
        medicinal_uses: "Used for skin soothing, minor burns, hydration support, and digestive wellness.",
        benefits: "Cooling, skin comfort, wound-care support, and easy home cultivation.",
        habitat: "Prefers sandy soil, bright light, and low water.",
        image_url: "assets/aloevera.jpg",
        price: 119,
        stock_quantity: 30,
        seed_available: 1,
      },
      {
        name: "Brahmi",
        scientific_name: "Bacopa monnieri",
        category: "Siddha",
        family: "Plantaginaceae",
        plant_parts: "leaves",
        description: "A creeping medicinal herb traditionally used for cognitive and calming support.",
        medicinal_uses: "Supports memory, focus, mental clarity, calmness, and learning.",
        benefits: "Cognitive support, relaxation, and student wellness.",
        habitat: "Prefers moist soil, partial sunlight, and regular watering.",
        image_url: "assets/brahmi.webp",
        price: 139,
        stock_quantity: 22,
        seed_available: 1,
      },
      {
        name: "Giloy",
        scientific_name: "Tinospora cordifolia",
        category: "Ayurveda",
        family: "Menispermaceae",
        plant_parts: "whole_plant",
        description: "A climbing medicinal plant used in Ayurveda for immune and fever-management support.",
        medicinal_uses: "Supports immunity, fever management, detoxification, and general wellness.",
        benefits: "Immune support, seasonal wellness, and restorative herbal care.",
        habitat: "Grows as a climber in warm climates with moderate watering.",
        image_url: "assets/giloy.webp",
        price: 159,
        stock_quantity: 16,
        seed_available: 1,
      },
    ];

    for (const plant of samplePlants) {
      await query(
        `INSERT INTO plants
         (name, plant_name, scientific_name, category, family, plant_parts, description,
          medicinal_uses, benefits, habitat, image_url, price, stock_quantity, seed_available, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved')
         ON DUPLICATE KEY UPDATE
          name = VALUES(name),
          plant_name = VALUES(plant_name),
          category = VALUES(category),
          family = VALUES(family),
          plant_parts = VALUES(plant_parts),
          description = VALUES(description),
          medicinal_uses = VALUES(medicinal_uses),
          benefits = VALUES(benefits),
          habitat = VALUES(habitat),
          image_url = VALUES(image_url),
          price = VALUES(price),
          stock_quantity = VALUES(stock_quantity),
          seed_available = VALUES(seed_available),
          status = 'approved'`,
        [
          plant.name,
          plant.name,
          plant.scientific_name,
          plant.category,
          plant.family,
          plant.plant_parts,
          plant.description,
          plant.medicinal_uses,
          plant.benefits,
          plant.habitat,
          plant.image_url,
          plant.price,
          plant.stock_quantity,
          plant.seed_available,
        ]
      );
    }

    // Seed plant parts data for sample plants
    const [plantRows] = await query("SELECT id, name FROM plants WHERE status = 'approved'");
    const plantIdMap = {};
    plantRows.forEach((p) => { plantIdMap[p.name.toLowerCase()] = p.id; });

    const samplePlantParts = [
      {
        plant: "tulsi",
        parts: [
          {
            part_name: "Leaf",
            medicinal_uses: "Supports immunity, respiratory wellness, cough relief, and digestion. Traditionally used in Ayurveda for common cold and seasonal discomfort.",
            benefits: "Immune support, anti-inflammatory properties, antioxidant protection, and mental clarity.",
            traditional_uses: "Used in Ayurvedic formulations like Tulsi tea, kadha (herbal decoction), and as a daily wellness herb in Indian households.",
            preparation: "Fresh leaves can be brewed as tea, added to kadha, or consumed raw. Dried leaves are used in herbal powders and capsules.",
            safety_information: "Generally safe in culinary amounts. Consult a healthcare provider before use during pregnancy or if taking blood-thinning medication.",
            model_node_name: "Leaf",
          },
          {
            part_name: "Stem",
            medicinal_uses: "Used in traditional preparations for digestive support and as a mild stimulant in herbal teas.",
            benefits: "Digestive support, mild energy boost, and aromatic properties.",
            traditional_uses: "Stems are included in herbal teas and decoctions in traditional Ayurvedic practice.",
            preparation: "Stems can be dried and brewed with leaves for tea, or used in herbal formulations.",
            safety_information: "Use in moderation. Consult a healthcare provider for prolonged use.",
            model_node_name: "Stem",
          },
          {
            part_name: "Root",
            medicinal_uses: "Traditionally used for strength, vitality, and overall wellness support.",
            benefits: "Grounding energy, vitality support, and traditional wellness applications.",
            traditional_uses: "Roots are used in traditional Ayurvedic preparations for strength and vitality.",
            preparation: "Roots are typically dried, powdered, and used in herbal formulations.",
            safety_information: "Consult a healthcare provider before use, especially during pregnancy.",
            model_node_name: "Root",
          },
          {
            part_name: "Flower",
            medicinal_uses: "Used in traditional remedies for soothing effects and respiratory comfort.",
            benefits: "Calming properties, respiratory comfort, and aromatic wellness.",
            traditional_uses: "Flowers are used in herbal teas and traditional remedies for their soothing properties.",
            preparation: "Flowers can be dried and brewed as a calming tea.",
            safety_information: "Generally safe in culinary amounts. Consult a healthcare provider for medicinal use.",
            model_node_name: "Flower",
          },
          {
            part_name: "Seed",
            medicinal_uses: "Seeds are used in traditional preparations for their nutritional and wellness properties.",
            benefits: "Nutritional support and traditional wellness applications.",
            traditional_uses: "Seeds are used in Ayurvedic preparations and as a nutritional supplement.",
            preparation: "Seeds can be dried and ground into powder for use in formulations.",
            safety_information: "Consult a healthcare provider before use.",
            model_node_name: "Seed",
          },
        ],
      },
      {
        plant: "ashwagandha",
        parts: [
          {
            part_name: "Root",
            medicinal_uses: "Helps support stress management, sleep quality, energy, and nervous system wellness. A primary adaptogenic herb in Ayurveda.",
            benefits: "Adaptogenic support, stress relief, improved sleep, vitality, and recovery.",
            traditional_uses: "A cornerstone of Ayurvedic medicine for over 3,000 years, used in formulations like Ashwagandha churna and rasayana preparations.",
            preparation: "Roots are dried and powdered, then taken with warm milk or water. Also available as capsules and tinctures.",
            safety_information: "Avoid during pregnancy. Consult a healthcare provider if taking sedatives or thyroid medication.",
            model_node_name: "Root",
          },
          {
            part_name: "Leaf",
            medicinal_uses: "Used in traditional preparations for calming effects and general wellness.",
            benefits: "Calming properties and general wellness support.",
            traditional_uses: "Leaves are used in traditional Ayurvedic preparations for their calming properties.",
            preparation: "Leaves can be dried and used in teas or herbal formulations.",
            safety_information: "Consult a healthcare provider before use.",
            model_node_name: "Leaf",
          },
          {
            part_name: "Stem",
            medicinal_uses: "Used in traditional preparations for vitality and wellness support.",
            benefits: "Vitality support and traditional wellness applications.",
            traditional_uses: "Stems are used in some traditional Ayurvedic preparations.",
            preparation: "Stems are typically dried and used in herbal formulations.",
            safety_information: "Consult a healthcare provider before use.",
            model_node_name: "Stem",
          },
          {
            part_name: "Flower",
            medicinal_uses: "Used in traditional remedies for calming and soothing effects.",
            benefits: "Calming properties and traditional wellness applications.",
            traditional_uses: "Flowers are used in some traditional preparations for their soothing properties.",
            preparation: "Flowers can be dried and used in herbal teas.",
            safety_information: "Generally safe in culinary amounts.",
            model_node_name: "Flower",
          },
          {
            part_name: "Seed",
            medicinal_uses: "Seeds are used in traditional preparations for nutritional support.",
            benefits: "Nutritional support and traditional wellness applications.",
            traditional_uses: "Seeds are used in some Ayurvedic preparations.",
            preparation: "Seeds can be dried and ground for use in formulations.",
            safety_information: "Consult a healthcare provider before use.",
            model_node_name: "Seed",
          },
        ],
      },
      {
        plant: "neem",
        parts: [
          {
            part_name: "Leaf",
            medicinal_uses: "Used for skin care, oral hygiene, immune support, and natural cleansing. A classic Ayurvedic herb for purification.",
            benefits: "Antimicrobial support, skin wellness, blood purification, and oral hygiene.",
            traditional_uses: "Used in Ayurveda for skin conditions, dental care (neem twigs), and as a natural purifier for centuries.",
            preparation: "Leaves can be made into paste for skin application, brewed as tea, or used in herbal formulations.",
            safety_information: "Avoid during pregnancy and when trying to conceive. Do not consume large amounts. Consult a healthcare provider.",
            model_node_name: "Leaf",
          },
          {
            part_name: "Bark",
            medicinal_uses: "Traditionally used for oral health, skin conditions, and digestive support.",
            benefits: "Oral hygiene, skin wellness, and digestive support.",
            traditional_uses: "Neem bark is used in Ayurvedic dental care and skin preparations.",
            preparation: "Bark is dried and powdered for use in tooth powders and skin formulations.",
            safety_information: "Consult a healthcare provider before internal use.",
            model_node_name: "Bark",
          },
          {
            part_name: "Stem",
            medicinal_uses: "Used in traditional preparations for cleansing and wellness support.",
            benefits: "Cleansing properties and traditional wellness applications.",
            traditional_uses: "Stems are used in traditional Ayurvedic preparations.",
            preparation: "Stems can be dried and used in herbal formulations.",
            safety_information: "Consult a healthcare provider before use.",
            model_node_name: "Stem",
          },
          {
            part_name: "Flower",
            medicinal_uses: "Used in traditional remedies for digestive support and skin wellness.",
            benefits: "Digestive support and skin wellness.",
            traditional_uses: "Neem flowers are used in some traditional preparations and regional cuisine.",
            preparation: "Flowers can be dried and used in herbal preparations.",
            safety_information: "Consult a healthcare provider before use.",
            model_node_name: "Flower",
          },
          {
            part_name: "Seed",
            medicinal_uses: "Seeds are used for their oil, which has traditional applications for skin and hair care.",
            benefits: "Skin and hair care support, natural pest control properties.",
            traditional_uses: "Neem seed oil is used in traditional skin and hair preparations.",
            preparation: "Seeds are cold-pressed to extract neem oil for topical applications.",
            safety_information: "Neem oil is for external use only. Do not ingest. Consult a healthcare provider.",
            model_node_name: "Seed",
          },
        ],
      },
      {
        plant: "aloe vera",
        parts: [
          {
            part_name: "Leaf",
            medicinal_uses: "Used for skin soothing, minor burns, hydration support, and digestive wellness.",
            benefits: "Cooling, skin comfort, wound-care support, and hydration.",
            traditional_uses: "Used for centuries in Ayurveda and traditional medicine for skin care and digestive wellness.",
            preparation: "Gel from fresh leaves is applied topically for skin. Internal use should use prepared aloe gel products.",
            safety_information: "Do not consume the yellow latex layer. Consult a healthcare provider before internal use, especially during pregnancy.",
            model_node_name: "Leaf",
          },
          {
            part_name: "Root",
            medicinal_uses: "Used in some traditional preparations for digestive support.",
            benefits: "Digestive support in traditional applications.",
            traditional_uses: "Roots are used in some traditional preparations.",
            preparation: "Roots are typically dried and used in herbal formulations.",
            safety_information: "Consult a healthcare provider before use.",
            model_node_name: "Root",
          },
          {
            part_name: "Flower",
            medicinal_uses: "Used in traditional remedies for their soothing properties.",
            benefits: "Soothing properties and traditional wellness applications.",
            traditional_uses: "Aloe flowers are used in some traditional preparations.",
            preparation: "Flowers can be dried and used in herbal teas.",
            safety_information: "Generally safe in culinary amounts.",
            model_node_name: "Flower",
          },
        ],
      },
      {
        plant: "brahmi",
        parts: [
          {
            part_name: "Leaf",
            medicinal_uses: "Supports memory, focus, mental clarity, calmness, and learning. A traditional cognitive wellness herb.",
            benefits: "Cognitive support, memory enhancement, relaxation, and student wellness.",
            traditional_uses: "Used in Ayurveda for centuries as a medhya rasayana (brain tonic) to support intellect and memory.",
            preparation: "Leaves are dried and powdered, taken with honey or ghee. Also available as capsules and liquid extracts.",
            safety_information: "Consult a healthcare provider before use, especially with thyroid medication or during pregnancy.",
            model_node_name: "Leaf",
          },
          {
            part_name: "Stem",
            medicinal_uses: "Used in traditional preparations for cognitive and calming support.",
            benefits: "Cognitive support and calming properties.",
            traditional_uses: "Stems are used in traditional Ayurvedic preparations.",
            preparation: "Stems can be dried and used in herbal formulations.",
            safety_information: "Consult a healthcare provider before use.",
            model_node_name: "Stem",
          },
          {
            part_name: "Root",
            medicinal_uses: "Used in traditional preparations for nervous system wellness.",
            benefits: "Nervous system support and traditional wellness applications.",
            traditional_uses: "Roots are used in some traditional preparations.",
            preparation: "Roots are typically dried and used in herbal formulations.",
            safety_information: "Consult a healthcare provider before use.",
            model_node_name: "Root",
          },
          {
            part_name: "Flower",
            medicinal_uses: "Used in traditional remedies for calming effects.",
            benefits: "Calming properties and traditional wellness applications.",
            traditional_uses: "Flowers are used in some traditional preparations.",
            preparation: "Flowers can be dried and used in herbal teas.",
            safety_information: "Generally safe in culinary amounts.",
            model_node_name: "Flower",
          },
        ],
      },
      {
        plant: "giloy",
        parts: [
          {
            part_name: "Stem",
            medicinal_uses: "Supports immunity, fever management, detoxification, and general wellness. Known as 'Amrita' in Ayurveda.",
            benefits: "Immune support, seasonal wellness, detoxification, and restorative herbal care.",
            traditional_uses: "A revered Ayurvedic herb used in formulations like Giloy satva and decoctions for immune support.",
            preparation: "Stems are boiled to make a decoction, or dried and powdered for use in formulations.",
            safety_information: "Consult a healthcare provider before use, especially with autoimmune conditions or during pregnancy.",
            model_node_name: "Stem",
          },
          {
            part_name: "Leaf",
            medicinal_uses: "Used in traditional preparations for immune and digestive support.",
            benefits: "Immune support and digestive wellness.",
            traditional_uses: "Leaves are used in traditional Ayurvedic preparations.",
            preparation: "Leaves can be dried and used in herbal formulations.",
            safety_information: "Consult a healthcare provider before use.",
            model_node_name: "Leaf",
          },
          {
            part_name: "Root",
            medicinal_uses: "Used in traditional preparations for general wellness and vitality.",
            benefits: "Vitality support and traditional wellness applications.",
            traditional_uses: "Roots are used in some traditional preparations.",
            preparation: "Roots are typically dried and used in herbal formulations.",
            safety_information: "Consult a healthcare provider before use.",
            model_node_name: "Root",
          },
          {
            part_name: "Flower",
            medicinal_uses: "Used in traditional remedies for their wellness properties.",
            benefits: "Traditional wellness applications.",
            traditional_uses: "Flowers are used in some traditional preparations.",
            preparation: "Flowers can be dried and used in herbal teas.",
            safety_information: "Generally safe in culinary amounts.",
            model_node_name: "Flower",
          },
        ],
      },
    ];

    for (const plantPartGroup of samplePlantParts) {
      const plantId = plantIdMap[plantPartGroup.plant];
      if (!plantId) continue;
      for (const part of plantPartGroup.parts) {
        await query(
          `INSERT INTO plant_parts
           (plant_id, part_name, medicinal_uses, benefits, traditional_uses, preparation, safety_information, model_node_name)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
            medicinal_uses = VALUES(medicinal_uses),
            benefits = VALUES(benefits),
            traditional_uses = VALUES(traditional_uses),
            preparation = VALUES(preparation),
            safety_information = VALUES(safety_information),
            model_node_name = VALUES(model_node_name)`,
          [
            plantId,
            part.part_name,
            part.medicinal_uses,
            part.benefits,
            part.traditional_uses,
            part.preparation,
            part.safety_information,
            part.model_node_name,
          ]
        );
      }
    }

    console.log("Database initialized successfully");
  } catch (error) {
    console.error("Database initialization failed:", error);
  }
};

(async () => {
  try {
    await ensureDatabaseExists();

    // Probe the pool. mysql2 pools open connections lazily and discard dead
    // ones automatically, so a successful probe means queries will work.
    await query("SELECT 1");

    console.log("MySQL Connected Successfully");
    await initializeDatabase();
  } catch (error) {
    console.error(
      `Database connection failed (${dbConfig.user}@${dbConfig.host}:${dbConfig.port}/${dbName}):`,
      error
    );

    if (error.code === "ER_ACCESS_DENIED_ERROR") {
      console.error(
        "Hint: DB_USER / DB_PASSWORD in backend/.env do not match your MySQL credentials."
      );
    } else if (error.code === "ETIMEDOUT" || error.code === "ECONNREFUSED") {
      console.error(
        "Hint: MySQL is not reachable. Make sure the MySQL service is running and DB_HOST / DB_PORT in backend/.env are correct."
      );
    } else if (error.code === "ER_BAD_DB_ERROR") {
      console.error(`Hint: database "${dbName}" does not exist and could not be created.`);
    }
  }
})();

module.exports = db;
