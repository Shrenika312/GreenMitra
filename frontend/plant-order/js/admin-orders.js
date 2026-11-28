import { initNavbar } from "../../store/components/navbar.js";
import {
  getAllOrders,
  getAdminOrder,
  updateAdminOrderStatus,
  escapeHtml,
  formatMoney,
  formatDate,
  getPlantImage,
  requireRole,
  STATUS_LABELS,
  statusBadgeClass,
  connectSocket,
  getNextStatuses,
} from "./plant-order.js";

initNavbar();
if (!requireRole("admin")) throw new Error("Not authorized");

const listEl = document.getElementById("ordersList");
const statusFilterEl = document.getElementById("statusFilter");
const searchEl = document.getElementById("search");
const applyBtn = document.getElementById("applyFilters");

const loadOrders = async () => {
  listEl.innerHTML = `<div class="spinner-wrap"><div class="spinner"></div>Loading orders...</div>`;
  try {
    const params = {};
    if (statusFilterEl.value) params.status = statusFilterEl.value;
    if (searchEl.value.trim()) params.search = searchEl.value.trim();

    const orders = await getAllOrders(params);
    if (!orders.length) {
      listEl.innerHTML = `
        <div class="empty-state">
          <i class="bi bi-inbox"></i>
          <h4>No orders found</h4>
          <p>Try adjusting your filters.</p>
        </div>`;
      return;
    }
    listEl.innerHTML = orders.map(renderOrderCard).join("");
    attachHandlers();
  } catch (err) {
    listEl.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
  }
};

const renderOrderCard = (order) => {
  const img = getPlantImage(order);
  const statusLabel = STATUS_LABELS[order.order_status] || order.order_status;
  const badgeClass = statusBadgeClass(order.order_status);

  return `
    <div class="vendor-order-card" data-order-id="${order.id}">
      <div class="vendor-order-header">
        <div>
          <h4>Order <strong>${escapeHtml(order.order_id)}</strong></h4>
          <span class="status-badge ${badgeClass}">${escapeHtml(statusLabel)}</span>
        </div>
        <div class="text-end">
          <div class="fw-bold" style="color:var(--gm-green);font-size:1.1rem;">${formatMoney(order.total_amount)}</div>
          <small class="text-muted">${formatDate(order.placed_at || order.created_at)}</small>
        </div>
      </div>

      <div class="d-flex gap-3 align-items-center mb-2">
        <img src="${escapeHtml(img)}" alt="${escapeHtml(order.plant_name)}" style="width:48px;height:48px;object-fit:cover;border-radius:8px;" onerror="this.src='../assets/img1.webp'" />
        <div>
          <div class="fw-bold">${escapeHtml(order.plant_name)}</div>
          <div class="text-muted small">Qty: ${order.quantity} × ${formatMoney(order.unit_price)}</div>
        </div>
      </div>

      <div class="info-grid mb-2">
        <div class="info-item"><span class="label">Customer</span><span class="value">${escapeHtml(order.user_name || "N/A")}</span></div>
        <div class="info-item"><span class="label">Vendor</span><span class="value">${escapeHtml(order.vendor_name || "N/A")}</span></div>
        <div class="info-item"><span class="label">Payment</span><span class="value">${escapeHtml(order.payment_method || "pending")} / ${escapeHtml(order.payment_status || "Pending")}</span></div>
        <div class="info-item"><span class="label">Location</span><span class="value">${escapeHtml(order.current_location || "—")}</span></div>
      </div>

      <div class="vendor-order-actions">
        <select class="form-select form-select-sm admin-status-select" data-order-id="${order.id}">
          <option value="">Force status...</option>
          ${[order.order_status, ...getNextStatuses(order.order_status)]
            .filter((s, i, arr) => s && arr.indexOf(s) === i)
            .map((s) => `
            <option value="${s}" ${order.order_status === s ? "selected" : ""}>${escapeHtml(STATUS_LABELS[s] || s)}</option>
          `).join("")}
        </select>
        <button class="btn btn-warning btn-sm admin-update-btn" data-order-id="${order.id}"><i class="bi bi-shield-check me-1"></i>Force Update</button>
        <button class="btn btn-outline btn-sm admin-detail-btn" data-order-id="${order.id}"><i class="bi bi-eye me-1"></i>Details</button>
      </div>
    </div>
  `;
};

const attachHandlers = () => {
  // Force update status
  document.querySelectorAll(".admin-update-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const orderId = btn.dataset.orderId;
      const select = document.querySelector(`.admin-status-select[data-order-id="${orderId}"]`);
      const status = select.value;
      if (!status) {
        alert("Please select a status.");
        return;
      }
      if (!confirm(`Force update order #${orderId} to "${STATUS_LABELS[status] || status}"?`)) return;
      btn.disabled = true;
      try {
        await updateAdminOrderStatus(orderId, { status });
        alert("Order status updated.");
        loadOrders();
      } catch (err) {
        alert(err.message);
        btn.disabled = false;
      }
    });
  });

  // View details
  document.querySelectorAll(".admin-detail-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const orderId = btn.dataset.orderId;
      try {
        const data = await getAdminOrder(orderId);
        showDetailModal(data);
      } catch (err) {
        alert(err.message);
      }
    });
  });
};

const showDetailModal = (data) => {
  const order = data.order;
  const payments = data.payments || [];
  const tracking = data.tracking || [];

  let paymentsHtml = "";
  if (payments.length) {
    paymentsHtml = payments.map((p) => `
      <div class="info-item">
        <span class="label">${escapeHtml(p.payment_method)}</span>
        <span class="value">${formatMoney(p.amount)} — ${escapeHtml(p.payment_status)}</span>
        <span class="value small">${escapeHtml(p.transaction_id || "—")}</span>
      </div>
    `).join("");
  } else {
    paymentsHtml = `<div class="text-muted small">No payments recorded.</div>`;
  }

  let trackingHtml = "";
  if (tracking.length) {
    trackingHtml = tracking.map((t) => `
      <div class="timeline-item completed">
        <div class="timeline-dot"><i class="bi bi-check"></i></div>
        <div class="timeline-content">
          <div class="timeline-title">${escapeHtml(STATUS_LABELS[t.status] || t.status)}</div>
          <div class="timeline-meta">${formatDate(t.created_at)}</div>
          ${t.location ? `<div class="timeline-location"><i class="bi bi-geo-alt me-1"></i>${escapeHtml(t.location)}</div>` : ""}
          ${t.notes ? `<div class="timeline-notes">${escapeHtml(t.notes)}</div>` : ""}
        </div>
      </div>
    `).join("");
  } else {
    trackingHtml = `<div class="text-muted small">No tracking events recorded.</div>`;
  }

  const modal = document.createElement("div");
  modal.className = "modal-overlay";
  modal.innerHTML = `
    <div class="modal-box">
      <button class="modal-close">&times;</button>
      <h3><i class="bi bi-eye me-2"></i>Order ${escapeHtml(order.order_id)} — Details</h3>

      <div class="info-grid mb-3">
        <div class="info-item"><span class="label">Customer</span><span class="value">${escapeHtml(order.user_name || "N/A")}</span></div>
        <div class="info-item"><span class="label">Vendor</span><span class="value">${escapeHtml(order.vendor_name || "N/A")}</span></div>
        <div class="info-item"><span class="label">Plant</span><span class="value">${escapeHtml(order.plant_name || "N/A")}</span></div>
        <div class="info-item"><span class="label">Quantity</span><span class="value">${order.quantity}</span></div>
        <div class="info-item"><span class="label">Total</span><span class="value">${formatMoney(order.total_amount)}</span></div>
        <div class="info-item"><span class="label">Status</span><span class="value">${escapeHtml(STATUS_LABELS[order.order_status] || order.order_status)}</span></div>
      </div>

      ${order.delivery_address ? `
      <div class="info-item mb-3" style="background:#f8f9fa;border-radius:8px;padding:0.5rem 0.75rem;">
        <span class="label" style="display:block;font-size:0.7rem;color:var(--gm-muted);font-weight:600;text-transform:uppercase;">Delivery Address</span>
        <span class="value" style="font-size:0.85rem;">${escapeHtml(order.delivery_address)}</span>
      </div>
      ` : ""}

      <h4 style="font-size:0.95rem;font-weight:700;color:var(--gm-green);margin:1rem 0 0.5rem;"><i class="bi bi-credit-card me-1"></i>Payments</h4>
      <div class="info-grid mb-3">${paymentsHtml}</div>

      <h4 style="font-size:0.95rem;font-weight:700;color:var(--gm-green);margin:1rem 0 0.5rem;"><i class="bi bi-geo-alt me-1"></i>Tracking Timeline</h4>
      <div class="timeline">${trackingHtml}</div>
    </div>
  `;

  modal.querySelector(".modal-close").addEventListener("click", () => modal.remove());
  modal.addEventListener("click", (e) => {
    if (e.target === modal) modal.remove();
  });
  document.body.appendChild(modal);
};

applyBtn.addEventListener("click", () => {
  loadOrders();
});

searchEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter") loadOrders();
});

// Live updates via Socket.IO
const socket = connectSocket();
if (socket) {
  socket.on("order_update", (payload) => {
    loadOrders();
  });
}

loadOrders();

window.addEventListener("pageshow", (event) => {
  if (event.persisted) {
    loadOrders();
  }
});
