import { initNavbar } from "../../store/components/navbar.js";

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
} from "./plant-order.js";


/* ============================================================
   INITIALIZATION
============================================================ */

initNavbar();

if (!requireAuth()) {
  throw new Error("Not authenticated");
}

const listEl = document.getElementById("ordersList");

if (!listEl) {
  throw new Error("ordersList element not found");
}


/* ============================================================
   LOAD CONTROL
   Prevent duplicate API calls.
============================================================ */

let isLoading = false;
let reloadQueued = false;


/* ============================================================
   LOAD ORDERS
============================================================ */

const loadOrders = async () => {

  // Prevent multiple simultaneous requests.
  if (isLoading) {
    reloadQueued = true;
    return;
  }

  isLoading = true;

  listEl.innerHTML = `
    <div class="orders-loading">
      <div class="spinner"></div>
      <span>Loading your orders...</span>
    </div>
  `;

  try {

    const orders = await getMyOrders();

    /* --------------------------------------------------------
       No orders
    -------------------------------------------------------- */

    if (!Array.isArray(orders) || orders.length === 0) {

      listEl.className = "orders-list";

      listEl.innerHTML = `
        <div class="empty-state orders-empty">
          <i class="bi bi-bag-x"></i>

          <h4>No orders yet</h4>

          <p>
            Browse the Plant to Order section
            and place your first order.
          </p>

          <a
            href="index.html"
            class="btn btn-success"
          >
            <i class="bi bi-shop me-1"></i>
            Go to Plant to Order
          </a>
        </div>
      `;

      return;
    }


    /* --------------------------------------------------------
       Orders grid
    -------------------------------------------------------- */

    listEl.className = "orders-list";

    listEl.innerHTML = orders
      .map(renderOrderCard)
      .join("");

    attachHandlers();

  } catch (err) {

    console.error(
      "Failed to load orders:",
      err
    );

    listEl.className = "orders-list";

    listEl.innerHTML = `
      <div class="alert alert-danger order-error">
        <i class="bi bi-exclamation-triangle me-1"></i>

        ${escapeHtml(
          err.message ||
          "Unable to load orders"
        )}

        <button
          type="button"
          class="btn btn-sm btn-outline-danger ms-2"
          id="retryOrdersBtn"
        >
          Retry
        </button>
      </div>
    `;

    const retryBtn =
      document.getElementById(
        "retryOrdersBtn"
      );

    if (retryBtn) {
      retryBtn.addEventListener(
        "click",
        loadOrders
      );
    }

  } finally {

    isLoading = false;

    /* --------------------------------------------------------
       If a Socket.IO update arrived while loading,
       perform one fresh reload after the current request.
    -------------------------------------------------------- */

    if (reloadQueued) {

      reloadQueued = false;

      setTimeout(() => {
        loadOrders();
      }, 100);
    }
  }
};


/* ============================================================
   ORDER CARD
============================================================ */

const renderOrderCard = (order) => {

  const img =
    getPlantImage(order);

  const statusLabel =
    STATUS_LABELS[
      order.order_status
    ] ||
    order.order_status ||
    "Pending";

  const badgeClass =
    statusBadgeClass(
      order.order_status
    );


  /* ----------------------------------------------------------
     Payment button
  ---------------------------------------------------------- */

  const canPay =
    order.order_status ===
    "approved_awaiting_payment";


  /* ----------------------------------------------------------
     Cancel button
  ---------------------------------------------------------- */

  const canCancel = [
    "pending_vendor_approval",
    "approved_awaiting_payment",
    "payment_processing",
    "payment_completed",
    "payment_failed",
    "cod_confirmed",
    "order_confirmed",
    "preparing_plant",
    "packed",
    "picked_up",
  ].includes(
    order.order_status
  );


  return `
    <article
      class="panel order-card"
      data-order-id="${order.id}"
    >

      <!-- ==================================================
           CARD HEADER
      =================================================== -->

      <div class="order-card-header">

        <div class="order-card-title">

          <div class="order-number">
            Order
          </div>

          <h4>
            ${escapeHtml(
              order.order_id ||
              `#${order.id}`
            )}
          </h4>

          <span
            class="status-badge ${badgeClass}"
          >
            ${escapeHtml(statusLabel)}
          </span>

        </div>


        <div class="order-price">

          <strong>
            ${formatMoney(
              order.total_amount
            )}
          </strong>

          <small>
            ${formatDate(
              order.placed_at ||
              order.created_at
            )}
          </small>

        </div>

      </div>


      <!-- ==================================================
           PLANT
      =================================================== -->

      <div class="order-product">

        <img
          src="${escapeHtml(img)}"
          alt="${escapeHtml(
            order.plant_name ||
            "Plant"
          )}"
          onerror="this.src='../assets/img1.webp'"
        />

        <div class="order-product-info">

          <h5>
            ${escapeHtml(
              order.plant_name ||
              "Plant"
            )}
          </h5>

          ${
            order.scientific_name
              ? `
                <div class="scientific-name">
                  ${escapeHtml(
                    order.scientific_name
                  )}
                </div>
              `
              : ""
          }

          <div class="vendor-name">

            <i class="bi bi-shop"></i>

            ${escapeHtml(
              order.vendor_name ||
              "Vendor"
            )}

          </div>

        </div>

      </div>


      <!-- ==================================================
           ORDER INFORMATION
      =================================================== -->

      <div class="order-info-grid">

        <div class="order-info-item">

          <span>
            Quantity
          </span>

          <strong>
            ${Number(
              order.quantity || 0
            )}
          </strong>

        </div>


        <div class="order-info-item">

          <span>
            Unit Price
          </span>

          <strong>
            ${formatMoney(
              order.unit_price
            )}
          </strong>

        </div>


        <div class="order-info-item">

          <span>
            Payment
          </span>

          <strong>
            ${escapeHtml(
              order.payment_status ||
              "Pending"
            )}
          </strong>

        </div>


        <div class="order-info-item">

          <span>
            Delivery
          </span>

          <strong>
            ${escapeHtml(
              order.expected_delivery_date ||
              "—"
            )}
          </strong>

        </div>

      </div>


      <!-- ==================================================
           PAYMENT / TRACKING / CANCEL
      =================================================== -->

      <div class="order-actions">

        <a
          href="track.html?orderId=${encodeURIComponent(
            order.order_id
          )}"
          class="btn btn-outline btn-sm"
        >
          <i class="bi bi-geo-alt me-1"></i>
          Track
        </a>


        ${
          canPay
            ? `
              <a
                href="payment.html?orderId=${encodeURIComponent(
                  order.order_id
                )}"
                class="btn btn-success btn-sm"
              >
                <i class="bi bi-credit-card me-1"></i>
                Make Payment
              </a>
            `
            : ""
        }


        ${
          canCancel
            ? `
              <button
                type="button"
                class="btn btn-danger btn-sm cancel-btn"
                data-order-id="${order.id}"
                data-order-ref="${escapeHtml(
                  order.order_id
                )}"
              >
                <i class="bi bi-x-octagon me-1"></i>
                Cancel
              </button>
            `
            : ""
        }

      </div>

    </article>
  `;
};


/* ============================================================
   BUTTON HANDLERS
============================================================ */

const attachHandlers = () => {

  document
    .querySelectorAll(
      ".cancel-btn"
    )
    .forEach((btn) => {

      btn.addEventListener(
        "click",
        async () => {

          const orderId =
            btn.dataset.orderId;

          const orderRef =
            btn.dataset.orderRef;


          const reason =
            prompt(
              `Cancel order ${orderRef}? Enter a reason (optional):`
            );


          if (reason === null) {
            return;
          }


          const confirmed =
            confirm(
              `Are you sure you want to cancel order ${orderRef}?`
            );


          if (!confirmed) {
            return;
          }


          btn.disabled = true;

          btn.innerHTML = `
            <span
              class="spinner-border spinner-border-sm me-1"
            ></span>
            Cancelling...
          `;


          try {

            await cancelOrder(
              orderId,
              reason
            );

            alert(
              "Order cancelled successfully."
            );

            await loadOrders();

          } catch (err) {

            console.error(
              "Cancel order error:",
              err
            );

            alert(
              err.message ||
              "Unable to cancel order"
            );

            btn.disabled = false;

            btn.innerHTML = `
              <i class="bi bi-x-octagon me-1"></i>
              Cancel
            `;
          }
        }
      );
    });
};


/* ============================================================
   REAL-TIME ORDER UPDATES
============================================================ */

subscribeMyOrdersLive(() => {

  /*
   * Do not immediately fire multiple requests.
   * loadOrders() itself prevents duplicate calls.
   */

  loadOrders();

});


/* ============================================================
   INITIAL LOAD
============================================================ */

loadOrders();

window.addEventListener("pageshow", (event) => {
  if (event.persisted) {
    loadOrders();
  }
});
