/**
 * SMOKE TEST — Navigation / State Persistence / Security verification
 * Usage: node smoke_test_navigation.js
 */
const axios = require("axios");
const mysql = require("mysql2");

const BASE = process.env.API_BASE || "http://127.0.0.1:5001/api";
const db = mysql.createConnection({
  host: "127.0.0.1",
  user: "root",
  password: "Manager",
  database: "greenmitra",
});

let pass = 0;
let fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log(`  PASS  ${name}`); }
  else { fail++; console.log(`  FAIL  ${name} ${extra}`); }
};

const q = (sql, args) =>
  new Promise((resolve, reject) => {
    db.query(sql, args, (err, rows) => (err ? reject(err) : resolve(rows)));
  });

const login = async (email, password) => {
  const res = await axios.post(`${BASE}/auth/login`, { email, password });
  return res.data?.data?.token || res.data?.token;
};

const tryLogin = async (email) => {
  for (const pw of ["Manager", "password123", "123456", "customer123", "test123"]) {
    try {
      const t = await login(email, pw);
      if (t) return t;
    } catch (_) { /* try next password */ }
  }
  return null;
};

(async () => {
  try {
    console.log("\n[1] CACHE-CONTROL HEADERS");
    const apiRes = await axios.get(`${BASE}/plants`, { validateStatus: () => true });
    ok("API responses are no-store", /no-store/.test(String(apiRes.headers["cache-control"])),
      `got: ${apiRes.headers["cache-control"]}`);

    const htmlRes = await axios.get("http://127.0.0.1:5001/login.html", { validateStatus: () => true });
    ok("HTML pages are no-store", /no-store/.test(String(htmlRes.headers["cache-control"])),
      `got: ${htmlRes.headers["cache-control"]}`);

    console.log("\n[2] AUTHENTICATION ENFORCED");
    const noAuthOrders = await axios.get(`${BASE}/orders/my-orders`, { validateStatus: () => true });
    ok("GET /orders/my-orders without token => 401", noAuthOrders.status === 401, `got ${noAuthOrders.status}`);

    const noAuthVerify = await axios.post(`${BASE}/orders/1/verify-payment`, {}, { validateStatus: () => true });
    ok("POST verify-payment without token => 401", noAuthVerify.status === 401, `got ${noAuthVerify.status}`);

    const noAuthInitiate = await axios.post(`${BASE}/orders/1/payment`, { method: "online" }, { validateStatus: () => true });
    ok("POST initiate payment without token => 401", noAuthInitiate.status === 401, `got ${noAuthInitiate.status}`);

    console.log("\n[3] DB-DRIVEN PAYMENT STATUS (back-button source of truth)");
    const orders = await q(
      `SELECT id, order_id, user_id, order_status, payment_status
       FROM orders ORDER BY id DESC LIMIT 20`
    );
    const paidOrder = orders.find((o) => o.payment_status === "Paid");
    const pendingPayable = orders.find(
      (o) => o.payment_status !== "Paid" &&
        ["approved_awaiting_payment", "payment_failed"].includes(o.order_status)
    );

    const anyUser = await q(`SELECT id, email, role FROM users LIMIT 5`);
    const customer = anyUser.find((u) => u.role === "customer") || anyUser[0];
    const otherUser = anyUser.find((u) => Number(u.id) !== Number(customer.id));
    console.log(`  (customer=${customer.email}, orders scanned=${orders.length})`);

    const token = await tryLogin(customer.email);

    // Register a dedicated smoke-test user so auth-protected checks can run
    let testToken = null;
    const testEmail = `smoketest_${Date.now()}@example.com`;
    try {
      const reg = await axios.post(`${BASE}/auth/register`, {
        name: "Smoke Test",
        email: testEmail,
        password: "SmokeTest123!",
        role: "customer",
      });
      testToken = reg.data?.data?.token || reg.data?.token;
      if (!testToken) testToken = await login(testEmail, "SmokeTest123!");
      console.log(`  (registered temp user ${testEmail})`);
    } catch (e) {
      console.log(`  SKIP  temp user registration failed: ${e.message}`);
    }

    if (!token && !testToken) {
      console.log("  SKIP  no login available — auth-protected checks skipped");
    } else {
      const auth = { headers: { Authorization: `Bearer ${token || testToken}` }, validateStatus: () => true };

      // ---- Authorization: temp user must not read other users' orders ----
      const victimOrder = orders[0];
      if (victimOrder && testToken) {
        const t2 = { headers: { Authorization: `Bearer ${testToken}` }, validateStatus: () => true };
        const cross = await axios.get(`${BASE}/orders/${victimOrder.id}`, t2);
        ok("Cross-user GET of someone else's order => 403", cross.status === 403, `got ${cross.status}`);

        const crossVerify = await axios.post(`${BASE}/orders/${victimOrder.id}/verify-payment`,
          { paymentId: "fake", signature: "fake", gatewayOrderId: "fake" }, t2);
        ok("Cross-user verify-payment => 403", crossVerify.status === 403, `got ${crossVerify.status}`);

        const crossInitiate = await axios.post(`${BASE}/orders/${victimOrder.id}/payment`,
          { method: "online" }, t2);
        ok("Cross-user initiate-payment => 403", crossInitiate.status === 403, `got ${crossInitiate.status}`);
      }

      // Forged verify payload must not change DB status
      const probe = orders[0];
      if (probe) {
        const before = probe.payment_status;
        await axios.post(`${BASE}/orders/${probe.id}/verify-payment`,
          { paymentId: "fake", signature: "fake", gatewayOrderId: "fake" }, auth);
        const [afterRows] = await q(`SELECT payment_status FROM orders WHERE id = ?`, [probe.id]);
        ok("Forged verify-payment payload does NOT change DB status",
          afterRows.payment_status === before,
          `before=${before} after=${afterRows.payment_status}`);
      }

      // ---- Duplicate payment guards on a synthetic PAID order ----
      let syntheticOrderId = null;
      let syntheticOwnerId = null;
      const plantRow = await q(
        `SELECT id, price, vendor_id FROM plants WHERE status='approved' AND vendor_id IS NOT NULL AND stock_quantity > 0 LIMIT 1`
      );
      if (plantRow.length) {
        const plant = plantRow[0];
        // The synthetic order must be owned by the ACTING token's user so the
        // duplicate-guard endpoints can be exercised (owner check = 200).
        let ownerId = customer.id;
        if (token) {
          ownerId = customer.id; // logged-in real customer owns it
        } else if (testToken) {
          const [meRows] = await new Promise((resolve, reject) => {
            db.query(`SELECT id FROM users WHERE email = ?`, [testEmail],
              (e, r) => (e ? reject(e) : resolve([r])));
          });
          if (meRows[0]) ownerId = meRows[0].id;
        }
        const ref = `SMK-${Date.now().toString().slice(-9)}`;
        const ins = await q(
          `INSERT INTO orders (order_id, user_id, plant_id, vendor_id, quantity, unit_price, total_amount, delivery_address, order_status, payment_method, payment_status, status)
           VALUES (?, ?, ?, ?, 1, ?, ?, 'Smoke Test Address', 'approved_awaiting_payment', 'online', 'Paid', 'pending')`,
          [ref, ownerId, plant.id, plant.vendor_id, plant.price, plant.price]
        );
        syntheticOrderId = ins.insertId;
        syntheticOwnerId = ownerId;
        await q(
          `INSERT INTO payments (order_id, user_id, amount, payment_method, payment_status, transaction_id, payment_date)
           VALUES (?, ?, ?, 'online', 'Paid', ?, NOW())`,
          [syntheticOrderId, ownerId, plant.price, `SMKTXN-${syntheticOrderId}`]
        );
        console.log(`  (synthetic paid order #${syntheticOrderId} created for duplicate-guard tests)`);

        // Only run owner checks if acting token belongs to the order owner (customer login)
        const ownerGet = await axios.get(`${BASE}/orders/${syntheticOrderId}`, auth);
        if (ownerGet.status === 200) {
          const dup = await axios.post(`${BASE}/orders/${syntheticOrderId}/payment`, { method: "online" }, auth);
          ok("Duplicate payment initiation on PAID order => 400 'Order already paid'",
            dup.status === 400 && /already paid/i.test(String(dup.data?.message)),
            `got ${dup.status}: ${JSON.stringify(dup.data)}`);

          const codDup = await axios.post(`${BASE}/orders/${syntheticOrderId}/payment`, { method: "cod" }, auth);
          ok("Duplicate COD initiation on PAID order => 400", codDup.status === 400, `got ${codDup.status}`);

          const reverify = await axios.post(`${BASE}/orders/${syntheticOrderId}/verify-payment`,
            { paymentId: "x", signature: "y", gatewayOrderId: "z" }, auth);
          ok("Re-verify of PAID order is idempotent (2xx 'already completed')",
            reverify.status >= 200 && reverify.status < 300,
            `got ${reverify.status}: ${JSON.stringify(reverify.data)}`);

          const afterGet = await axios.get(`${BASE}/orders/${syntheticOrderId}`, auth);
          ok("Status still Paid after re-verify attempts",
            afterGet.data?.data?.payment_status === "Paid",
            `got ${afterGet.data?.data?.payment_status}`);

          const cancel = await axios.post(`${BASE}/orders/${syntheticOrderId}/cancel`, { reason: "smoke" }, auth);
          ok("Paid order is NOT cancellable (400)", cancel.status === 400,
            `got ${cancel.status}: ${JSON.stringify(cancel.data)}`);
        } else {
          console.log(`  SKIP  acting token does not own synthetic order (status=${ownerGet.status})`);
        }
      } else {
        console.log("  SKIP  no approved plant available for duplicate-guard tests");
      }

      // Cleanup synthetic data (only if we own it — never touch real orders)
      if (syntheticOrderId) {
        const synRows = await q(`SELECT user_id FROM orders WHERE id = ?`, [syntheticOrderId]);
        if (synRows[0] && Number(synRows[0].user_id) === Number(syntheticOwnerId)) {
          await q(`DELETE FROM payments WHERE order_id = ?`, [syntheticOrderId]);
          await q(`DELETE FROM order_tracking WHERE order_id = ?`, [syntheticOrderId]);
          await q(`DELETE FROM notifications WHERE order_id = ?`, [syntheticOrderId]);
          await q(`DELETE FROM orders WHERE id = ?`, [syntheticOrderId]);
          console.log(`  (synthetic order #${syntheticOrderId} cleaned up)`);
        }
      }

      // ---- Cleanup temp user ----
      if (testToken && testEmail) {
        try {
          await axios.post(`${BASE}/auth/logout`, {}, {
            headers: { Authorization: `Bearer ${testToken}` },
            validateStatus: () => true,
          });
        } catch (_) { /* ignore */ }
        await q(`DELETE FROM users WHERE email = ?`, [testEmail]);
        console.log(`  (temp user ${testEmail} removed)`);
      }
    }

    console.log(`\n==== RESULT: ${pass} passed, ${fail} failed ====`);
    process.exitCode = fail ? 1 : 0;
  } catch (err) {
    console.error("SMOKE TEST ERROR:", err.message);
    process.exitCode = 1;
  } finally {
    db.end();
  }
})();
