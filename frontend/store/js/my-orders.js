import { initNavbar } from "../components/navbar.js";
import {
  getMyOrders,
  cancelOrder,
  escapeHtml,
  formatMoney,
  formatDate,
  getPlantImage,
  statusBadgeClass,
  STATUS_LABELS,
  requireAuth,
  subscribeMyOrdersLive,
} from "./store.js";

initNavbar();
if (!requireAuth()) throw new Error("Not authenticated");

const listEl = document.getElementById("ordersList");

const loadOrders = async () => {
  listEl.innerHTML = `<div class="spinner-wrap"><div class="spinner"></div>Loading orders...</div>`;
  try {
    const orders = await getMyOrders();
    if (!orders.length) {
      listEl.innerHTML = `
        <div class="empty-state">
          <i class="bi bi-bag-x"></i>
          <h4>No orders yet</h4>
          <p>Browse the plant store and place your first order.</p>
          <a href="index.html" class="btn btn-success"><i class="bi bi-shop me-1"></i>Go to Store</a>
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
  const canPay = order.order_status === "approved_awaiting_payment";
  const canCancel = ["pending_vendor_approval", "approved_awaiting_payment", "payment_processing", "payment_completed", "payment_failed", "cod_confirmed", "order_confirmed", "preparing_plant", "packed", "picked_up"].includes(order.order_status);

  return `
    <div class="panel mb-3" data-order-id="${order.id}">
      <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
        <div>
          <h4 class="mb-1" style="font-size:1rem;">Order <strong>${escapeHtml(order.order_id)}</strong></h4>
          <span class="status-badge ${badgeClass}">${escapeHtml(statusLabel)}</span>
        </div>
        <div class="text-end">
          <div class="fw-bold" style="color:var(--gm-green);font-size:1.1rem;">${formatMoney(order.total_amount)}</div>
          <small class="text-muted">${formatDate(order.placed_at || order.created_at)}</small>
        </div>
      </div>

      <div class="d-flex gap-3 align-items-center mb-2">
        <img src="${escapeHtml(img)}" alt="${escapeHtml(order.plant_name)}" style="width:64px;height:64px;object-fit:cover;border-radius:10px;" onerror="this.src='../assets/img1.webp'" />
        <div>
          <div class="fw-bold">${escapeHtml(order.plant_name)}</div>
          <div class="text-muted small">${escapeHtml(order.scientific_name || "")}</div>
          <div class="text-muted small"><i class="bi bi-shop me-1"></i>${escapeHtml(order.vendor_name || "Vendor")}</div>
        </div>
      </div>

      <div class="info-grid mb-2">
        <div class="info-item"><span class="label">Quantity</span><span class="value">${order.quantity}</span></div>
        <div class="info-item"><span class="label">Unit Price</span><span class="value">${formatMoney(order.unit_price)}</span></div>
        <div class="info-item"><span class="label">Payment</span><span class="value">${escapeHtml(order.payment_method || "pending")} / ${escapeHtml(order.payment_status || "Pending")}</span></div>
        <div class="info-item"><span class="label">Expected Delivery</span><span class="value">${escapeHtml(order.expected_delivery_date || "—")}</span></div>
      </div>

      <div class="d-flex flex-wrap gap-2 mt-2">
        <a href="track-order.html?orderId=${encodeURIComponent(order.order_id)}" class="btn btn-outline btn-sm"><i class="bi bi-geo-alt me-1"></i>Track Order</a>
        <a href="order-detail.html?orderId=${encodeURIComponent(order.order_id)}" class="btn btn-secondary btn-sm"><i class="bi bi-eye me-1"></i>Details</a>
        ${canPay ? `<a href="payment.html?orderId=${encodeURIComponent(order.order_id)}" class="btn btn-success btn-sm"><i class="bi bi-credit-card me-1"></i>Make Payment</a>` : ""}
        ${canCancel ? `<button class="btn btn-danger btn-sm cancel-btn" data-order-id="${order.id}" data-order-ref="${escapeHtml(order.order_id)}"><i class="bi bi-x-octagon me-1"></i>Cancel</button>` : ""}
      </div>
    </div>
  `;
};

const attachHandlers = () => {
  document.querySelectorAll(".cancel-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const orderId = btn.dataset.orderId;
      const orderRef = btn.dataset.orderRef;
      const reason = prompt(`Cancel order ${orderRef}? Enter a reason (optional):`);
      if (reason === null) return; // user cancelled prompt
      if (!confirm(`Are you sure you want to cancel order ${orderRef}?`)) return;
      btn.disabled = true;
      try {
        await cancelOrder(orderId, reason);
        alert("Order cancelled successfully.");
        loadOrders();
      } catch (err) {
        alert(err.message);
        btn.disabled = false;
      }
    });
  });
};

// Live updates: refresh the list when an order changes
subscribeMyOrdersLive(() => {
  loadOrders();
});

loadOrders();

window.addEventListener("pageshow", (event) => {
  if (event.persisted) {
    loadOrders();
  }
});
