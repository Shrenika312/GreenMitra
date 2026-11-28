import { getToken, protectPage, logout, setupBfcacheProtection } from "./auth.js";

protectPage();
setupBfcacheProtection();

const token = getToken();
const API_BASE = "http://localhost:5000/api";

const escapeHtml = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "\u0026amp;",
    "<": "\u0026lt;",
    ">": "\u0026gt;",
    '"': "\u0026quot;",
    "'": "\u0026#39;",
  }[char]));

const setText = (id, value) => {
  const el = document.getElementById(id);
  if (el) el.innerText = value;
};

const vendorChip = (vendor) => {
  if (!vendor) return `<span class="vendor-chip unassigned"><i class="bi bi-question-circle"></i>Unassigned</span>`;
  if (vendor === "admin") return `<span class="vendor-chip admin"><i class="bi bi-shield-lock"></i>Admin</span>`;
  return `<span class="vendor-chip"><i class="bi bi-person-badge"></i>${escapeHtml(vendor)}</span>`;
};

// ===== Vendors Overview =====
const loadVendors = async () => {
  const container = document.getElementById("vendorsTable");
  if (!container) return;

  try {
    const res = await fetch(`${API_BASE}/orders/vendors`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const payload = await res.json();
    const data = payload.data || payload;
    if (!res.ok) throw new Error(data.message || "Failed to load vendors");

    const vendors = Array.isArray(data) ? data : (data.items || []);
    setText("totalVendors", vendors.length);

    if (!vendors.length) {
      container.innerHTML = `<div class="text-center text-muted py-4">No vendors registered yet.</div>`;
      return;
    }

    container.innerHTML = `
      <table class="table table-hover align-middle">
        <thead>
          <tr>
            <th>Vendor</th>
            <th>Email</th>
            <th>Plants</th>
            <th>Total Orders</th>
            <th>Pending Orders</th>
            <th>Batches</th>
          </tr>
        </thead>
        <tbody>
          ${vendors.map((v) => `
            <tr>
              <td class="fw-bold">${escapeHtml(v.name)}</td>
              <td>${escapeHtml(v.email || 'N/A')}</td>
              <td>${v.total_plants ?? 0}</td>
              <td>${v.total_orders ?? 0}</td>
              <td><span class="badge badge-pending">${v.pending_orders ?? 0}</span></td>
              <td>${v.total_batches ?? 0}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>`;
  } catch (err) {
    console.error(err);
    container.innerHTML = `<div class="text-center text-danger py-4">Unable to load vendors. ${escapeHtml(err.message)}</div>`;
  }
};

// ===== Plant → Vendor mapping =====
const loadPlants = async () => {
  const container = document.getElementById("plantsTable");
  if (!container) return;

  try {
    const res = await fetch(`${API_BASE}/plants?limit=100`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const payload = await res.json();
    const data = payload.data || payload;
    if (!res.ok) throw new Error(data.message || "Failed to load plants");

    const plants = Array.isArray(data) ? data : (data.items || []);
    const assigned = plants.filter((p) => p.vendor_id).length;
    setText("assignedPlants", assigned);

    if (!plants.length) {
      container.innerHTML = `<div class="text-center text-muted py-4">No plants found.</div>`;
      return;
    }

    container.innerHTML = `
      <table class="table table-hover align-middle">
        <thead>
          <tr>
            <th>Plant</th>
            <th>Category</th>
            <th>Price</th>
            <th>Stock</th>
            <th>Routed To</th>
          </tr>
        </thead>
        <tbody>
          ${plants.map((p) => `
            <tr>
              <td class="fw-bold">${escapeHtml(p.name || p.plant_name)}</td>
              <td>${escapeHtml(p.category || 'N/A')}</td>
              <td>₹${escapeHtml(p.price ?? 0)}</td>
              <td>${p.stock_quantity ?? 0}</td>
              <td>${vendorChip(p.vendor_name || (p.vendor_id ? `Vendor #${p.vendor_id}` : null))}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>`;
  } catch (err) {
    console.error(err);
    container.innerHTML = `<div class="text-center text-danger py-4">Unable to load plants. ${escapeHtml(err.message)}</div>`;
  }
};

// ===== Order → Vendor assignment =====
const loadOrders = async () => {
  const container = document.getElementById("ordersTable");
  if (!container) return;

  try {
    const res = await fetch(`${API_BASE}/orders`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const payload = await res.json();
    const data = payload.data || payload;
    if (!res.ok) throw new Error(data.message || "Failed to load orders");

    const orders = Array.isArray(data) ? data : (data.items || []);
    setText("totalOrders", orders.length);
    setText("pendingOrders", orders.filter((o) => o.status === "pending").length);

    if (!orders.length) {
      container.innerHTML = `<div class="text-center text-muted py-4">No orders found.</div>`;
      return;
    }

    // Fetch vendors for the dropdown
    const vendorsRes = await fetch(`${API_BASE}/orders/vendors`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const vendorsPayload = await vendorsRes.json();
    const vendorsData = vendorsPayload.data || vendorsPayload;
    const vendors = Array.isArray(vendorsData) ? vendorsData : (vendorsData.items || []);

    container.innerHTML = `
      <table class="table table-hover align-middle">
        <thead>
          <tr>
            <th>Order #</th>
            <th>Customer</th>
            <th>Plant</th>
            <th>Qty</th>
            <th>Total</th>
            <th>Status</th>
            <th>Assigned Vendor</th>
            <th>Reassign</th>
          </tr>
        </thead>
        <tbody>
          ${orders.map((o) => `
            <tr>
              <td class="fw-bold">#${o.id}</td>
              <td>${escapeHtml(o.user_name || 'N/A')}</td>
              <td>${escapeHtml(o.plant_name || 'N/A')}</td>
              <td>${o.quantity}</td>
              <td>₹${escapeHtml(o.total_amount ?? 0)}</td>
              <td><span class="badge ${o.status === 'pending' ? 'badge-pending' : 'badge-approved'}">${escapeHtml(o.status || 'pending')}</span></td>
              <td>${vendorChip(o.vendor_name || (o.vendor_id ? `Vendor #${o.vendor_id}` : null))}</td>
              <td>
                <select class="form-select form-select-sm assign-select" data-order-id="${o.id}" onchange="assignVendor(this)">
                  <option value="">Select vendor...</option>
                  ${vendors.map((v) => `
                    <option value="${v.id}" ${Number(o.vendor_id) === Number(v.id) ? "selected" : ""}>${escapeHtml(v.name)}</option>
                  `).join("")}
                </select>
              </td>
            </tr>
          `).join("")}
        </tbody>
      </table>`;
  } catch (err) {
    console.error(err);
    container.innerHTML = `<div class="text-center text-danger py-4">Unable to load orders. ${escapeHtml(err.message)}</div>`;
  }
};

window.assignVendor = async (select) => {
  const orderId = select.dataset.orderId;
  const vendorId = select.value;
  if (!vendorId) return;

  try {
    const res = await fetch(`${API_BASE}/orders/${orderId}/vendor`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ vendor_id: vendorId })
    });
    const payload = await res.json();
    if (!res.ok) throw new Error(payload.message || "Assignment failed");
    alert(payload.message || `Order #${orderId} assigned.`);
    loadOrders();
    loadPlants();
  } catch (error) {
    alert(error.message);
    loadOrders();
  }
};

window.logout = logout;

loadVendors();
loadPlants();
loadOrders();