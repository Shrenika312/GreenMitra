const API_BASE = "http://localhost:5000/api";

// ===== Track by Order ID =====
async function trackOrder() {
  const orderId = document.getElementById("orderId").value.trim();
  const token = localStorage.getItem("token");
  const timeline = document.getElementById("timeline");

  if (!orderId) {
    timeline.innerHTML = `<div class="alert alert-warning">Please enter an order ID to track.</div>`;
    return;
  }

  if (!token) {
    alert("Please log in to view order traceability.");
    window.location.href = "index.html";
    return;
  }

  timeline.innerHTML = `<div class="alert alert-info">Loading order traceability...</div>`;

  try {
    const res = await fetch(`${API_BASE}/orders/${orderId}/trace`, {
      headers: {
        Authorization: `Bearer ${token}`
      }
    });
    const payload = await res.json();
    const data = payload.data || payload;

    if (!res.ok) {
      throw new Error(data.message || "Unable to fetch order traceability");
    }

    const { order, timeline: traceData, current_location, estimated_delivery } = data;

    // Build the timeline display
    let timelineHtml = "";

    if (!traceData || !traceData.length) {
      timelineHtml = `<div class="text-center text-muted py-4">
        <i class="bi bi-info-circle me-2"></i>No traceability events recorded yet for this order.
        <p class="small mt-2">The vendor will add traceability events as your order progresses.</p>
      </div>`;
    } else {
      timelineHtml = traceData.map((record, index) => {
        const isLast = index === traceData.length - 1;
        const isCompleted = index < traceData.length - 1;
        const iconClass = isLast ? "stage-icon-active" : "stage-icon-completed";

        return `
        <div class="d-flex mb-3">
          <div class="flex-shrink-0">
            <div class="stage-icon ${iconClass}">
              <i class="bi ${isLast ? 'bi-arrow-right' : 'bi-check'} small"></i>
            </div>
          </div>
          <div class="ms-3 flex-grow-1">
            <div class="d-flex justify-content-between">
              <h6 class="mb-0 fw-bold">${escapeHtml(record.stage)}</h6>
              <small class="text-muted">${new Date(record.recorded_at).toLocaleString()}</small>
            </div>
            ${record.location ? `<p class="mb-1 small text-muted">📍 ${escapeHtml(record.location)}</p>` : ""}
            ${record.note ? `<p class="mb-0 small text-muted">${escapeHtml(record.note)}</p>` : ""}
            ${isLast ? `<span class="badge bg-success mt-1">Current</span>` : ""}
          </div>
        </div>
        `;
      }).join("");
    }

    let deliveryInfo = "";
    if (estimated_delivery) {
      deliveryInfo = `<div class="alert alert-success py-2 mb-0 mt-3">
        <i class="bi bi-truck me-1"></i>
        Estimated delivery: <strong>${new Date(estimated_delivery).toLocaleDateString()}</strong>
      </div>`;
    }

    let locationInfo = "";
    if (current_location) {
      locationInfo = `<div class="alert alert-info py-2 mb-0 mt-3">
        <i class="bi bi-geo-alt me-1"></i>
        Current location: <strong>${escapeHtml(current_location)}</strong>
      </div>`;
    }

    let vendorInfo = "";
    if (order.vendor_name) {
      vendorInfo = `<p class="small mb-1"><strong>Vendor:</strong> ${escapeHtml(order.vendor_name)} ${order.vendor_phone ? `(${escapeHtml(order.vendor_phone)})` : ''}</p>`;
    }

    timeline.innerHTML = `
      <div class="card border-0 bg-light">
        <div class="card-body">
          <h6 class="fw-bold mb-3"><i class="bi bi-receipt me-1"></i>Order #${order.id} — ${escapeHtml(order.plant_name || 'N/A')}</h6>
          <p class="small mb-1">Quantity: ${order.quantity} | Total: ₹${Number(order.total_amount || 0).toLocaleString('en-IN')}</p>
          ${vendorInfo}
          <p class="small mb-0">Status: <span class="fw-bold">${escapeHtml(order.status || 'pending')}</span></p>
          ${locationInfo}
          ${deliveryInfo}
          <h6 class="fw-bold mt-3 mb-2">Traceability Timeline</h6>
          ${timelineHtml}
        </div>
      </div>
    `;
  } catch (err) {
    console.error(err);
    timeline.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message || 'Order trace lookup failed.')}</div>`;
  }
}

// ===== Track by Batch ID =====
async function track() {
  const batchId = document.getElementById("batchId").value.trim();
  const token = localStorage.getItem("token");
  const timeline = document.getElementById("timeline");

  if (!batchId) {
    timeline.innerHTML = `<div class="alert alert-warning">Please enter a batch ID to track.</div>`;
    return;
  }

  if (!token) {
    alert("Please log in to view batch traceability.");
    window.location.href = "index.html";
    return;
  }

  timeline.innerHTML = `<div class="alert alert-info">Loading trace data...</div>`;

  try {
    const res = await fetch(`${API_BASE}/trace/${batchId}`, {
      headers: {
        Authorization: `Bearer ${token}`
      }
    });
    const payload = await res.json();
    const data = payload.data || payload;

    if (!res.ok) {
      throw new Error(data.message || "Unable to fetch trace data");
    }

    if (!data.length) {
      timeline.innerHTML = `<div class="alert alert-secondary">No trace records found for batch ${batchId}.</div>`;
      return;
    }

    timeline.innerHTML = data.map((record, index) => {
      const isLast = index === data.length - 1;
      const iconClass = isLast ? "stage-icon-active" : "stage-icon-completed";

      return `
      <div class="d-flex mb-3">
        <div class="flex-shrink-0">
          <div class="stage-icon ${iconClass}">
            <i class="bi ${isLast ? 'bi-arrow-right' : 'bi-check'} small"></i>
          </div>
        </div>
        <div class="ms-3 flex-grow-1">
          <div class="d-flex justify-content-between">
            <h6 class="mb-0 fw-bold">${escapeHtml(record.stage)}</h6>
            <small class="text-muted">${new Date(record.recorded_at).toLocaleString()}</small>
          </div>
          ${record.location ? `<p class="mb-1 small text-muted">📍 ${escapeHtml(record.location)}</p>` : ""}
          ${record.note ? `<p class="mb-0 small text-muted">${escapeHtml(record.note)}</p>` : ""}
          ${isLast ? `<span class="badge bg-success mt-1">Current</span>` : ""}
        </div>
      </div>
      `;
    }).join("");

    timeline.innerHTML = `
      <div class="card border-0 bg-light">
        <div class="card-body">
          <h6 class="fw-bold mb-3"><i class="bi bi-box-seam me-1"></i>Batch #${batchId} Traceability</h6>
          <h6 class="fw-bold mt-3 mb-2">Timeline</h6>
          ${timeline.innerHTML}
        </div>
      </div>
    `;
  } catch (err) {
    console.error(err);
    timeline.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message || 'Trace lookup failed.')}</div>`;
  }
}

const escapeHtml = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "\u0026amp;",
    "<": "\u0026lt;",
    ">": "\u0026gt;",
    '"': "\u0026quot;",
    "'": "\u0026#39;",
  }[char]));

window.track = track;
window.trackOrder = trackOrder;

// Auto-fill order ID from URL query parameter (?order=123)
document.addEventListener("DOMContentLoaded", () => {
  const params = new URLSearchParams(window.location.search);
  const orderParam = params.get("order");
  if (orderParam) {
    const orderInput = document.getElementById("orderId");
    if (orderInput) {
      orderInput.value = orderParam;
      const orderTab = document.getElementById("order-tab");
      if (orderTab) orderTab.click();
      trackOrder();
    }
  }
});