/**
 * SMOKE TEST — Vendor/Admin status transition bug
 *
 * Reproduces the reported error:
 *   "Invalid status transition from order_confirmed to in_transit"
 * and verifies:
 *   1. Backend rejects invalid jumps (state machine intact)
 *   2. Backend accepts every valid sequential transition
 *   3. Frontend dropdown maps exactly mirror backend VALID_TRANSITIONS
 *
 * Usage: node test_status_transitions.js
 */
const axios = require("axios");
const fs = require("fs");
const path = require("path");
const mysql = require("mysql2");

const BASE = "http://127.0.0.1:5001/api";
const backendStatus = require("./config/marketplaceStatus");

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

/** Evaluate the object literal assigned to `name` inside a source file. */
const extractObject = (file, name) => {
  const src = fs.readFileSync(file, "utf8");
  const m = src.match(new RegExp(`(?:const|let|var|export const)\\s+${name}\\s*=\\s*\\{`));
  if (!m) return null;
  const start = src.indexOf("{", src.indexOf(m[0]));
  let depth = 0;
  let end = -1;
  for (let j = start; j < src.length; j++) {
    if (src[j] === "{") depth++;
    else if (src[j] === "}") { depth--; if (depth === 0) { end = j + 1; break; } }
  }
  if (end === -1) return null;
  // eslint-disable-next-line no-new-func
  return new Function(`return (${src.slice(start, end)})`)();
};

(async () => {
  try {
    /* ---------------------------------------------------------------- */
    console.log("\n[1] FRONTEND MAPS MIRROR THE BACKEND STATE MACHINE");
    /* ---------------------------------------------------------------- */
    const vendorMap = extractObject(
      path.join(__dirname, "../frontend/js/vendor-dashboard.js"),
      "SHIPMENT_TRANSITIONS"
    );
    ok("vendor-dashboard.js exposes SHIPMENT_TRANSITIONS", !!vendorMap);

    const storeTransitions = extractObject(
      path.join(__dirname, "../frontend/store/js/store.js"),
      "VALID_TRANSITIONS"
    );
    ok("store.js exposes VALID_TRANSITIONS", !!storeTransitions);

    if (storeTransitions) {
      ok(
        "store.js VALID_TRANSITIONS matches backend exactly",
        JSON.stringify(storeTransitions) === JSON.stringify(backendStatus.VALID_TRANSITIONS),
        "\n    frontend=" + JSON.stringify(storeTransitions) +
          "\n    backend =" + JSON.stringify(backendStatus.VALID_TRANSITIONS)
      );
    }

    if (vendorMap) {
      let mismatch = null;
      for (const [from, allowed] of Object.entries(backendStatus.VALID_TRANSITIONS)) {
        const expected = allowed.filter((s) =>
          backendStatus.VENDOR_TRACKING_STATUSES.includes(s)
        );
        const actual = vendorMap[from] || [];
        if (JSON.stringify(expected) !== JSON.stringify(actual)) {
          mismatch = `${from}: frontend=${JSON.stringify(actual)} backend=${JSON.stringify(expected)}`;
          break;
        }
      }
      ok("vendor-dropdown options == backend vendor-allowed transitions",
        !mismatch, mismatch ? `\n    ${mismatch}` : "");

      ok('order_confirmed only offers ["preparing_plant"]',
        JSON.stringify(vendorMap.order_confirmed) === JSON.stringify(["preparing_plant"]),
        `got ${JSON.stringify(vendorMap && vendorMap.order_confirmed)}`);
    }


    /* ---------------------------------------------------------------- */
    console.log("\n[2] LIVE BACKEND: INVALID JUMP REJECTED, VALID CHAIN ACCEPTED");
    /* ---------------------------------------------------------------- */
    const testEmail = `smoketrans_${Date.now()}@example.com`;
    await axios.post(`${BASE}/auth/register`, {
      name: "Trans Test Vendor",
      email: testEmail,
      password: "SmokeTest123!",
      role: "vendor",
    });
    const login = await axios.post(`${BASE}/auth/login`, {
      email: testEmail,
      password: "SmokeTest123!",
    });
    const token = login.data?.data?.token || login.data?.token;
    const vendorId = login.data?.data?.user?.id;
    ok("temp vendor registered + logged in", !!token && !!vendorId);

    const auth = { headers: { Authorization: `Bearer ${token}` }, validateStatus: () => true };

    const owners = await q(`SELECT id FROM users WHERE id <> ? LIMIT 1`, [vendorId]);
    const plantRows = await q(`SELECT id, price FROM plants LIMIT 1`);
    const ref = `SMT-${Date.now().toString().slice(-9)}`;
    const ins = await q(
      `INSERT INTO orders (order_id, user_id, plant_id, vendor_id, quantity, unit_price, total_amount, delivery_address, order_status, payment_method, payment_status, status)
       VALUES (?, ?, ?, ?, 1, ?, ?, 'Trans Test Address', 'order_confirmed', 'online', 'Paid', 'pending')`,
      [ref, owners[0].id, plantRows[0].id, vendorId, plantRows[0].price, plantRows[0].price]
    );
    const oid = ins.insertId;
    console.log(`  (synthetic order #${oid} at order_confirmed, vendor=${testEmail})`);

    // The exact reported failure: order_confirmed -> in_transit
    const bad1 = await axios.put(`${BASE}/vendor/orders/${oid}/status`,
      { status: "in_transit" }, auth);
    ok("order_confirmed -> in_transit still rejected (400)",
      bad1.status === 400 && /Invalid status transition/.test(String(bad1.data?.message)),
      `got ${bad1.status}: ${JSON.stringify(bad1.data)}`);

    const bad2 = await axios.put(`${BASE}/vendor/orders/${oid}/status`,
      { status: "picked_up" }, auth);
    ok("order_confirmed -> picked_up still rejected (400)",
      bad2.status === 400, `got ${bad2.status}`);

    // Walk ONLY the statuses the fixed dropdown offers
    const chain = ["preparing_plant", "packed", "picked_up", "in_transit", "out_for_delivery", "delivered"];
    for (const next of chain) {
      const res = await axios.put(`${BASE}/vendor/orders/${oid}/status`,
        { status: next }, auth);
      const rows = await q(`SELECT order_status FROM orders WHERE id = ?`, [oid]);
      ok(`valid step accepted: -> ${next} (200 + DB updated)`,
        res.status === 200 && rows[0].order_status === next,
        `got ${res.status} db=${rows[0].order_status} msg=${JSON.stringify(res.data)}`);
    }

    // Terminal state protected
    const afterDelivered = await axios.put(`${BASE}/vendor/orders/${oid}/status`,
      { status: "preparing_plant" }, auth);
    ok("delivered -> preparing_plant rejected (terminal state protected)",
      afterDelivered.status === 400, `got ${afterDelivered.status}`);

    /* ---------------------------------------------------------------- */
    console.log("\n[3] CLEANUP");
    /* ---------------------------------------------------------------- */
    await q(`DELETE FROM order_tracking WHERE order_id = ?`, [oid]);
    await q(`DELETE FROM notifications WHERE order_id = ?`, [oid]);
    await q(`DELETE FROM orders WHERE id = ?`, [oid]);
    await q(`DELETE FROM users WHERE email = ?`, [testEmail]);
    const left = await q(
      `SELECT (SELECT COUNT(*) FROM orders WHERE order_id = ?) AS o,
              (SELECT COUNT(*) FROM users WHERE email = ?) AS u`,
      [ref, testEmail]
    );
    ok("synthetic order + temp vendor removed", left[0].o === 0 && left[0].u === 0,
      JSON.stringify(left[0]));

    console.log(`\n==== RESULT: ${pass} passed, ${fail} failed ====`);
    process.exitCode = fail ? 1 : 0;
  } catch (err) {
    console.error("TEST ERROR:", err.response ? JSON.stringify(err.response.data) : err.message);
    process.exitCode = 1;
  } finally {
    db.end();
  }
})();
