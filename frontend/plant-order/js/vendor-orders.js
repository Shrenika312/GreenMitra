import { initNavbar } from "../../store/components/navbar.js";
import {
  getVendorOrders,
  approveOrder,
  rejectOrder,
  updateOrderStatus,
  getOrderTracking,
  escapeHtml,
  formatMoney,
  formatDate,
  getPlantImage,
  requireRole,
  STATUS_LABELS,
  statusBadgeClass,
  VENDOR_TRACKING_STATUSES,
  connectSocket,
} from "./plant-order.js";

initNavbar();
if (!requireRole("vendor", "admin")) throw new Error("Not authorized");

const listEl = document.getElementById("ordersList");

const loadOrders = async () => {
  listEl.innerHTML = `<div class="spinner-wrap"><div class="spinner"></div>Loading orders...</div>`;
  try {
    const orders = await getVendorOrders();
    if (!orders.length) {
      listEl.innerHTML = `
        <div class="empty-state">
          <i class="bi bi-inbox"></i>
          <h4>No orders received yet</h4>
          <p>When customers place orders for your plants, they will appear here.</p>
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
  const isPending = order.order_status === "pending_vendor_approval";
  const isShipment = ["order_confirmed", "preparing_plant", "packed", "picked_up", "in_transit", "out_for_delivery"].includes(order.order_status);

  // Determine next valid shipment statuses
  const nextStatuses = getNextStatuses(order.order_status);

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
        <div class="info-item"><span class="label">Phone</span><span class="value">${escapeHtml(order.user_phone || "—")}</span></div>
        <div class="info-item"><span class="label">Payment</span><span class="value">${escapeHtml(order.payment_method || "pending")} / ${escapeHtml(order.payment_status || "Pending")}</span></div>
        <div class="info-item"><span class="label">Delivery</span><span class="value">${escapeHtml(order.expected_delivery_date || "—")}</span></div>
      </div>

      ${order.delivery_address ? `
      <div class="info-item mb-2" style="background:#f8f9fa;border-radius:8px;padding:0.5rem 0.75rem;">
        <span class="label" style="display:block;font-size:0.7rem;color:var(--gm-muted);font-weight:600;text-transform:uppercase;">Delivery Address</span>
        <span class="value" style="font-size:0.85rem;">${escapeHtml(order.delivery_address)}</span>
      </div>
      ` : ""}

      <div class="vendor-order-actions">
        ${isPending ? `
          <button class="btn btn-success btn-sm approve-btn" data-order-id="${order.id}" data-order-ref="${escapeHtml(order.order_id)}"><i class="bi bi-check-lg me-1"></i>Approve</button>
          <button class="btn btn-danger btn-sm reject-btn" data-order-id="${order.id}" data-order-ref="${escapeHtml(order.order_id)}"><i class="bi bi-x-lg me-1"></i>Reject</button>
        ` : ""}

        ${isShipment ? `
          <select class="form-select form-select-sm status-select" data-order-id="${order.id}">
            <option value="">Select next status...</option>
            ${nextStatuses.map((s) => `<option value="${s}">${escapeHtml(STATUS_LABELS[s] || s)}</option>`).join("")}
          </select>
          <input type="text" class="form-control form-control-sm location-input" data-order-id="${order.id}" placeholder="Location" />
          <input type="text" class="form-control form-control-sm tracking-input" data-order-id="${order.id}" placeholder="Tracking #" />
          <input type="date" class="form-control form-control-sm delivery-input" data-order-id="${order.id}" />
          <button class="btn btn-info btn-sm update-status-btn" data-order-id="${order.id}"><i class="bi bi-truck me-1"></i>Update Status</button>
        ` : ""}

        <button class="btn btn-outline btn-sm view-tracking-btn" data-order-id="${order.id}"><i class="bi bi-geo-alt me-1"></i>View Tracking</button>
      </div>
    </div>
  `;
};

const getNextStatuses = (currentStatus) => {
  const transitions = {
    order_confirmed: ["preparing_plant"],
    preparing_plant: ["packed"],
    packed: ["picked_up"],
    picked_up: ["in_transit"],
    in_transit: ["out_for_delivery"],
    out_for_delivery: ["delivered"],
  };
  return transitions[currentStatus] || [];
};

const attachHandlers = () => {
  // Approve buttons
  document.querySelectorAll(".approve-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const orderId = btn.dataset.orderId;
      const orderRef = btn.dataset.orderRef;
      const notes = prompt(`Approve order ${orderRef}? Enter optional notes:`);
      if (notes === null) return;
      btn.disabled = true;
      try {
        await approveOrder(orderId, notes || undefined);
        alert(`Order ${orderRef} approved. Customer can now make payment.`);
        loadOrders();
      } catch (err) {
        alert(err.message);
        btn.disabled = false;
      }
    });
  });

  // Reject buttons
  document.querySelectorAll(".reject-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const orderId = btn.dataset.orderId;
      const orderRef = btn.dataset.orderRef;
      const reason = prompt(`Reject order ${orderRef}? Enter a reason:`);
      if (reason === null) return;
      if (!confirm(`Are you sure you want to reject order ${orderRef}?`)) return;
      btn.disabled = true;
      try {
        await rejectOrder(orderId, reason);
        alert(`Order ${orderRef} rejected.`);
        loadOrders();
      } catch (err) {
        alert(err.message);
        btn.disabled = false;
      }
    });
  });

  // Update status buttons
  document.querySelectorAll(".update-status-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const orderId = btn.dataset.orderId;
      const statusSelect = document.querySelector(`.status-select[data-order-id="${orderId}"]`);
      const locationInput = document.querySelector(`.location-input[data-order-id="${orderId}"]`);
      const trackingInput = document.querySelector(`.tracking-input[data-order-id="${orderId}"]`);
      const deliveryInput = document.querySelector(`.delivery-input[data-order-id="${orderId}"]`);

      const status = statusSelect.value;
      if (!status) {
        alert("Please select a status.");
        return;
      }

      const payload = { status };
      if (locationInput.value.trim()) payload.location = locationInput.value.trim();
      if (trackingInput.value.trim()) payload.tracking_number = trackingInput.value.trim();
      if (deliveryInput.value) payload.expected_delivery_date = deliveryInput.value;

      btn.disabled = true;
      btn.innerHTML = `<span class="spinner-border spinner-border-sm me-1"></span>Updating...`;
      try {
        await updateOrderStatus(orderId, payload);
        alert("Order status updated successfully.");
        loadOrders();
      } catch (err) {
        alert(err.message);
        btn.disabled = false;
        btn.innerHTML = `<i class="bi bi-truck me-1"></i>Update Status`;
      }
    });
  });

  // View tracking buttons
  document.querySelectorAll(".view-tracking-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const orderId = btn.dataset.orderId;
      try {
        const data = await getOrderTracking(orderId);
        showTrackingModal(data);
      } catch (err) {
        alert(err.message);
      }
    });
  });
};

const showTrackingModal = (data) => {
  const order = data.order;
  const tracking = data.tracking || [];

  const statusMap = {};
  tracking.forEach((t) => {
    if (!statusMap[t.status]) statusMap[t.status] = t;
  });

  let timelineHtml = "";
  if (tracking.length) {
    timelineHtml = tracking.map((t) => `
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
    timelineHtml = `<div class="text-center text-muted py-3">No tracking events recorded yet.</div>`;
  }

  const modal = document.createElement("div");
  modal.className = "modal-overlay";
  modal.innerHTML = `
    <div class="modal-box">
      <button class="modal-close">&times;</button>
      <h3><i class="bi bi-geo-alt me-2"></i>Order ${escapeHtml(order.order_id)} — Tracking</h3>
      <div class="info-grid mb-3">
        <div class="info-item"><span class="label">Customer</span><span class="value">${escapeHtml(order.user_name || "N/A")}</span></div>
        <div class="info-item"><span class="label">Plant</span><span class="value">${escapeHtml(order.plant_name || "N/A")}</span></div>
        <div class="info-item"><span class="label">Status</span><span class="value">${escapeHtml(STATUS_LABELS[order.order_status] || order.order_status)}</span></div>
      </div>
      <div class="timeline">
        ${timelineHtml}
      </div>
    </div>
  `;

  modal.querySelector(".modal-close").addEventListener("click", () => modal.remove());
  modal.addEventListener("click", (e) => {
    if (e.target === modal) modal.remove();
  });
  document.body.appendChild(modal);
};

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
