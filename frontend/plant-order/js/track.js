import { initNavbar } from "../../store/components/navbar.js";
import {
  getOrderTracking,
  escapeHtml,
  formatDate,
  getPlantImage,
  requireAuth,
  trackOrderLive,
  STATUS_LABELS,
  TRACK_TIMELINE,
} from "./plant-order.js";

initNavbar();
if (!requireAuth()) throw new Error("Not authenticated");

const orderId = new URLSearchParams(window.location.search).get("orderId");
const contentEl = document.getElementById("trackContent");

if (!orderId) {
  contentEl.innerHTML = `<div class="alert alert-danger">Invalid order ID.</div>`;
} else {
  loadTracking();
  // Live updates via Socket.IO
  trackOrderLive(orderId, (payload) => {
    loadTracking();
  });
}

async function loadTracking() {
  contentEl.innerHTML = `<div class="spinner-wrap"><div class="spinner"></div>Loading tracking...</div>`;
  try {
    const data = await getOrderTracking(orderId);
    renderTracking(data);
  } catch (err) {
    contentEl.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
  }
}

function renderTracking(data) {
  const order = data.order;
  const tracking = data.tracking || [];
  const img = getPlantImage(order);

  // Build a map of status -> latest tracking event
  const statusMap = {};
  tracking.forEach((t) => {
    if (!statusMap[t.status]) statusMap[t.status] = t;
  });

  // Determine current status index in the timeline
  const currentStatus = order.order_status;
  const currentIndex = TRACK_TIMELINE.findIndex((t) => t.status === currentStatus);

  // Build timeline HTML
  let timelineHtml = "";
  TRACK_TIMELINE.forEach((step, index) => {
    const event = statusMap[step.status];
    const isCompleted = index < currentIndex || (index === currentIndex && currentStatus === "delivered");
    const isCurrent = index === currentIndex && currentStatus !== "delivered";
    const isFuture = index > currentIndex;

    const cls = isCompleted ? "completed" : isCurrent ? "current" : "future";
    const icon = isCompleted ? "bi-check" : isCurrent ? "bi-arrow-right" : "bi-circle";

    timelineHtml += `
      <div class="timeline-item ${cls}">
        <div class="timeline-dot"><i class="bi ${icon}"></i></div>
        <div class="timeline-content">
          <div class="timeline-title">${escapeHtml(step.label)}</div>
          ${event ? `
            <div class="timeline-meta">${formatDate(event.created_at)}</div>
            ${event.location ? `<div class="timeline-location"><i class="bi bi-geo-alt me-1"></i>${escapeHtml(event.location)}</div>` : ""}
            ${event.notes ? `<div class="timeline-notes">${escapeHtml(event.notes)}</div>` : ""}
          ` : isFuture ? `
            <div class="timeline-meta">Pending</div>
          ` : `
            <div class="timeline-meta">${formatDate(order.placed_at || order.created_at)}</div>
          `}
        </div>
      </div>
    `;
  });

  contentEl.innerHTML = `
    <div class="tracking-container">
      <div class="panel mb-3">
        <div class="d-flex gap-3 align-items-center">
          <img src="${escapeHtml(img)}" alt="${escapeHtml(order.plant_name)}" style="width:64px;height:64px;object-fit:cover;border-radius:10px;" onerror="this.src='../assets/img1.webp'" />
          <div>
            <div class="fw-bold" style="font-size:1.1rem;">${escapeHtml(order.plant_name)}</div>
            <div class="text-muted small">Order: <strong>${escapeHtml(order.order_id)}</strong></div>
            <div style="font-size:0.9rem;margin-top:2px;">
              <span class="badge bg-success-subtle text-success" style="font-weight:600;"><i class="bi bi-shop me-1"></i>Vendor:</span>
              <strong>${escapeHtml(order.vendor_name || "Vendor")}</strong>${order.vendor_phone ? ` &nbsp;<i class="bi bi-telephone me-1"></i><a href="tel:${escapeHtml(order.vendor_phone)}" style="color:inherit;">${escapeHtml(order.vendor_phone)}</a>` : ""}
            </div>
          </div>
        </div>
      </div>

      <div class="tracking-header">
        <h2><i class="bi bi-geo-alt me-2"></i>Shipment Status</h2>
        <div class="tracking-location">
          <i class="bi bi-geo-alt-fill"></i>
          Current Location: <strong>${escapeHtml(order.current_location || "Not yet shipped")}</strong>
        </div>
        ${order.expected_delivery_date ? `
        <div class="tracking-delivery">
          <i class="bi bi-truck"></i>
          Expected Delivery: <strong>${escapeHtml(order.expected_delivery_date)}</strong>
        </div>
        ` : ""}
        <div class="mt-2">
          <span class="status-badge ${order.order_status === "delivered" ? "status-delivered" : order.order_status === "cancelled" ? "status-cancelled" : order.order_status === "rejected" ? "status-rejected" : "status-transit"}">
            ${escapeHtml(STATUS_LABELS[order.order_status] || order.order_status)}
          </span>
        </div>
      </div>

      <div class="timeline">
        ${timelineHtml}
      </div>

      <div class="mt-3">
        <a href="my-orders.html" class="btn btn-secondary btn-sm"><i class="bi bi-arrow-left me-1"></i>Back to My Orders</a>
      </div>
    </div>
  `;
}

window.addEventListener("pageshow", (event) => {
  if (event.persisted && orderId) {
    loadTracking();
  }
});
