import { initNavbar } from "../../store/components/navbar.js";

import {
  getOrder,
  initiatePayment,
  verifyPayment,
  escapeHtml,
  formatMoney,
  getPlantImage,
  requireAuth,
} from "./plant-order.js";


// ---------------------------------------------------------
// INITIAL SETUP
// ---------------------------------------------------------

initNavbar();

if (!requireAuth()) {
  throw new Error("Not authenticated");
}

const orderId = new URLSearchParams(window.location.search).get("orderId");
const contentEl = document.getElementById("paymentContent");
let lastRenderedStatus = "";


// ---------------------------------------------------------
// VALIDATE ORDER ID
// ---------------------------------------------------------

if (!orderId) {
  contentEl.innerHTML = `
    <div class="alert alert-danger">
      <i class="bi bi-exclamation-triangle me-2"></i>
      Invalid order ID.
    </div>
  `;
} else {
  loadOrder();
}


// ---------------------------------------------------------
// LOAD ORDER
// ---------------------------------------------------------

async function loadOrder() {
  try {
    const order = await getOrder(orderId);

    lastRenderedStatus = [
      order.order_status,
      order.payment_status,
      order.transaction_id,
    ].join("|");

    renderPayment(order);
  } catch (err) {
    console.error("Failed to load order:", err);

    contentEl.innerHTML = `
      <div class="alert alert-danger">
        <i class="bi bi-exclamation-triangle me-2"></i>
        ${escapeHtml(err.message || "Failed to load order.")}
      </div>
    `;
  }
}


// ---------------------------------------------------------
// RENDER PAYMENT PAGE
// ---------------------------------------------------------

function renderPayment(order) {
  const img = getPlantImage(order);
  const isPaid =
    order.payment_status === "Paid" ||
    [
      "payment_completed",
      "order_confirmed",
      "preparing_plant",
      "packed",
      "picked_up",
      "in_transit",
      "out_for_delivery",
      "delivered",
    ].includes(order.order_status);

  if (isPaid) {
    renderCompletedPayment(order, "Payment successful. Your order is confirmed.");
    return;
  }

  if (order.order_status === "cod_confirmed") {
    renderCompletedPayment(order, "COD order confirmed. You will pay when the plant is delivered.");
    return;
  }

  if (order.order_status === "payment_processing") {
    contentEl.innerHTML = `
      <div class="panel">
        <div class="alert alert-warning">
          <i class="bi bi-hourglass-split me-2"></i>
          Payment is processing. Refresh this page or check tracking for the latest status.
        </div>

        <a href="track.html?orderId=${encodeURIComponent(order.order_id || order.id)}" class="btn btn-success">
          <i class="bi bi-geo-alt me-1"></i>
          Track Order
        </a>

        <button id="refreshPaymentStatus" class="btn btn-outline-success ms-2" type="button">
          <i class="bi bi-arrow-clockwise me-1"></i>
          Refresh Status
        </button>
      </div>
    `;

    document
      .getElementById("refreshPaymentStatus")
      ?.addEventListener("click", loadOrder);

    return;
  }

  // Payment is allowed only after vendor approval
  if (
    order.order_status !== "approved_awaiting_payment" &&
    order.order_status !== "payment_failed"
  ) {
    contentEl.innerHTML = `
      <div class="panel">

        <div class="alert alert-info">
          <i class="bi bi-info-circle me-2"></i>

          Payment is only available after vendor approval.

          <br>

          Current status:
          <strong>
            ${escapeHtml(order.order_status || "Unknown")}
          </strong>
        </div>

        <a href="my-orders.html" class="btn btn-secondary">
          <i class="bi bi-arrow-left me-1"></i>
          Back to My Orders
        </a>

      </div>
    `;

    return;
  }


  // -------------------------------------------------------
  // PREVIOUSLY SELECTED PAYMENT METHOD
  // -------------------------------------------------------

  const preferred =
    order.payment_method === "online"
      ? "online"
      : order.payment_method === "cod"
        ? "cod"
        : null;


  const retryNote =
    order.order_status === "payment_failed"
      ? `
      <div class="alert alert-warning mb-3">
        <i class="bi bi-exclamation-triangle me-2"></i>
        The previous online payment failed. You can retry online payment below.
      </div>
    `
      : "";

  const preferredNote = preferred
    ? `
      <div class="alert alert-info mb-3">

        <i class="bi bi-info-circle me-2"></i>

        You selected

        <strong>
          ${
            preferred === "cod"
              ? "Cash on Delivery"
              : "Online Payment"
          }
        </strong>

        when placing this order.

        It is highlighted below.
        You can still change the payment method.

      </div>
    `
    : "";


  // -------------------------------------------------------
  // PAYMENT PAGE HTML
  // -------------------------------------------------------

  contentEl.innerHTML = `

    <!-- ORDER SUMMARY -->

    <div class="panel">

      <h4>
        <i class="bi bi-bag-check me-2"></i>
        Order Summary
      </h4>


      <div class="d-flex gap-3 align-items-center mb-3">

        <img
          src="${escapeHtml(img)}"
          alt="${escapeHtml(order.plant_name || "Plant")}"
          style="
            width:64px;
            height:64px;
            object-fit:cover;
            border-radius:10px;
          "
          onerror="this.src='../assets/img1.webp'"
        />


        <div>

          <div class="fw-bold">
            ${escapeHtml(order.plant_name || "Plant")}
          </div>


          <div class="text-muted small">

            Order:

            <strong>
              ${escapeHtml(order.order_id || order.id)}
            </strong>

          </div>


          <div
            style="
              font-size:0.9rem;
              margin-top:2px;
            "
          >

            <span
              class="badge bg-success-subtle text-success"
              style="font-weight:600;"
            >

              <i class="bi bi-shop me-1"></i>
              Vendor:

            </span>


            <strong>
              ${escapeHtml(order.vendor_name || "Vendor")}
            </strong>


            ${
              order.vendor_phone
                ? `
                  &nbsp;

                  <i class="bi bi-telephone me-1"></i>

                  <a
                    href="tel:${escapeHtml(order.vendor_phone)}"
                    style="color:inherit;"
                  >
                    ${escapeHtml(order.vendor_phone)}
                  </a>
                `
                : ""
            }

          </div>

        </div>

      </div>


      <!-- ORDER DETAILS -->

      <div class="info-grid mb-3">

        <div class="info-item">

          <span class="label">
            Quantity
          </span>

          <span class="value">
            ${Number(order.quantity || 0)}
          </span>

        </div>


        <div class="info-item">

          <span class="label">
            Unit Price
          </span>

          <span class="value">
            ${formatMoney(order.unit_price || 0)}
          </span>

        </div>


        <div class="info-item">

          <span class="label">
            Total Amount
          </span>

          <span
            class="value"
            style="
              color:var(--gm-green);
              font-size:1.1rem;
            "
          >
            ${formatMoney(order.total_amount || 0)}
          </span>

        </div>

      </div>

    </div>


    <!-- PREFERRED PAYMENT MESSAGE -->

    ${retryNote}

    ${preferredNote}


    <!-- PAYMENT METHODS -->

    <div class="payment-methods">


      <!-- COD -->

      <div
        class="payment-card"

        ${
          preferred === "cod"
            ? `
              style="
                border-color:var(--gm-green,#198754);
                box-shadow:
                  0 0 0 2px
                  rgba(25,135,84,.25);
              "
            `
            : ""
        }
      >

        ${
          preferred === "cod"
            ? `
              <span class="badge bg-success mb-2">
                Your choice at checkout
              </span>
            `
            : ""
        }


        <i class="bi bi-cash-coin"></i>


        <h3>
          Cash on Delivery
        </h3>


        <p>
          Pay when you receive the plant
          at your doorstep.
        </p>


        <button
          id="payCOD"
          class="btn btn-success btn-lg btn-block"
          type="button"
          ${order.order_status === "payment_failed" ? "disabled" : ""}
        >

          <i class="bi bi-cash me-1"></i>

          ${order.order_status === "payment_failed" ? "COD Unavailable After Failed Online Attempt" : "Confirm COD Order"}

        </button>

      </div>



      <!-- ONLINE PAYMENT -->

      <div
        class="payment-card"

        ${
          preferred === "online"
            ? `
              style="
                border-color:var(--gm-green,#198754);
                box-shadow:
                  0 0 0 2px
                  rgba(25,135,84,.25);
              "
            `
            : ""
        }
      >

        ${
          preferred === "online"
            ? `
              <span class="badge bg-success mb-2">
                Your choice at checkout
              </span>
            `
            : ""
        }


        <i class="bi bi-credit-card"></i>


        <h3>
          Online Payment
        </h3>


        <p>
          Pay securely via Razorpay
          (UPI, cards, net banking).
        </p>


        <button
          id="payOnline"
          class="btn btn-success btn-lg btn-block"
          type="button"
        >

          <i class="bi bi-credit-card me-1"></i>

          Pay Online

        </button>

      </div>

    </div>


    <!-- PAYMENT MESSAGE -->

    <div
      id="paymentMsg"
      class="mt-3"
    ></div>

  `;


  // -------------------------------------------------------
  // BUTTON EVENTS
  // -------------------------------------------------------

  document
    .getElementById("payCOD")
    .addEventListener("click", () => {
      handleCOD(order);
    });


  document
    .getElementById("payOnline")
    .addEventListener("click", () => {
      handleOnline(order);
    });
}


// =========================================================
// CASH ON DELIVERY
// =========================================================

async function handleCOD(order) {

  const msgEl = document.getElementById("paymentMsg");
  const btn = document.getElementById("payCOD");

  if (!btn) {
    return;
  }


  btn.disabled = true;

  btn.innerHTML = `
    <span
      class="spinner-border spinner-border-sm me-2"
    ></span>

    Confirming...
  `;


  try {

    await initiatePayment(order.id, "cod");


    msgEl.innerHTML = `
      <div class="alert alert-success">

        <i class="bi bi-check-circle me-2"></i>

        COD order confirmed!

        You will pay

        <strong>
          ${formatMoney(order.total_amount || 0)}
        </strong>

        when you receive the plant.


        <br>


        <a
          href="track.html?orderId=${encodeURIComponent(
            order.order_id || order.id
          )}"
          class="btn btn-success btn-sm mt-2"
        >

          <i class="bi bi-geo-alt me-1"></i>

          Track Order

        </a>

      </div>
    `;


    btn.style.display = "none";


    const onlineBtn =
      document.getElementById("payOnline");

    if (onlineBtn) {
      onlineBtn.disabled = true;
    }

  } catch (err) {

    console.error("COD payment error:", err);


    msgEl.innerHTML = `
      <div class="alert alert-danger">

        <i class="bi bi-exclamation-triangle me-2"></i>

        ${escapeHtml(
          err.message || "Unable to confirm COD order."
        )}

      </div>
    `;


    btn.disabled = false;

    btn.innerHTML = `
      <i class="bi bi-cash me-1"></i>

      Confirm COD Order
    `;
  }
}


// =========================================================
// ONLINE PAYMENT
// =========================================================

async function handleOnline(order) {

  const msgEl = document.getElementById("paymentMsg");
  const btn = document.getElementById("payOnline");


  if (!btn) {
    return;
  }


  btn.disabled = true;

  btn.innerHTML = `
    <span
      class="spinner-border spinner-border-sm me-2"
    ></span>

    Initiating payment...
  `;


  try {

    // -----------------------------------------------------
    // CREATE PAYMENT
    // -----------------------------------------------------

    const result =
      await initiatePayment(order.id, "online");


    const payment = result.payment;


    if (!payment) {
      throw new Error(
        "Payment information was not returned by the server."
      );
    }


    // =====================================================
    // TEST / SANDBOX MODE
    // =====================================================

    if (payment.test_mode) {

      showTestPaymentModal(
        order,
        payment,
        msgEl,
        btn
      );

      return;
    }


    // =====================================================
    // REAL RAZORPAY PAYMENT
    // =====================================================

    loadRazorpayCheckout(
      order,
      payment,
      msgEl,
      btn
    );

  } catch (err) {

    console.error(
      "Online payment initiation error:",
      err
    );


    msgEl.innerHTML = `
      <div class="alert alert-danger">

        <i class="bi bi-exclamation-triangle me-2"></i>

        ${escapeHtml(
          err.message || "Unable to initiate payment."
        )}

      </div>
    `;


    btn.disabled = false;

    btn.innerHTML = `
      <i class="bi bi-credit-card me-1"></i>

      Pay Online
    `;
  }
}


// =========================================================
// TEST PAYMENT MODAL
// =========================================================

function showTestPaymentModal(
  order,
  payment,
  msgEl,
  btn
) {

  msgEl.innerHTML = `

    <div
      class="modal-overlay"
      id="testPaymentModal"
    >

      <div class="modal-box">


        <button
          class="modal-close"
          id="closeTestPayment"
          type="button"
        >
          &times;
        </button>


        <h3>

          <i class="bi bi-credit-card me-2"></i>

          Test Payment (Sandbox)

        </h3>


        <p class="text-muted">

          This is a sandbox payment.

          No real money will be charged.

        </p>


        <div class="info-grid mb-3">


          <div class="info-item">

            <span class="label">
              Amount
            </span>

            <span class="value">

              ${formatMoney(
                Number(payment.amount || 0) / 100
              )}

            </span>

          </div>


          <div class="info-item">

            <span class="label">
              Gateway
            </span>

            <span class="value">

              ${escapeHtml(
                payment.gateway || "test"
              )}

            </span>

          </div>


          <div class="info-item">

            <span class="label">
              Gateway Order
            </span>

            <span class="value">

              ${escapeHtml(
                payment.gateway_order_id || "-"
              )}

            </span>

          </div>


        </div>


        <button
          id="simulatePay"
          class="btn btn-success btn-lg btn-block"
          type="button"
        >

          <i class="bi bi-check-circle me-1"></i>

          Simulate Successful Payment

        </button>


      </div>

    </div>

  `;


  // -------------------------------------------------------
  // CLOSE MODAL
  // -------------------------------------------------------

  const closeBtn =
    document.getElementById("closeTestPayment");


  if (closeBtn) {

    closeBtn.addEventListener(
      "click",
      () => {

        const modal =
          document.getElementById(
            "testPaymentModal"
          );

        if (modal) {
          modal.remove();
        }


        btn.disabled = false;

        btn.innerHTML = `
          <i class="bi bi-credit-card me-1"></i>

          Pay Online
        `;
      }
    );
  }


  // -------------------------------------------------------
  // SIMULATE SUCCESSFUL PAYMENT
  // -------------------------------------------------------

  const simulateBtn =
    document.getElementById("simulatePay");


  if (!simulateBtn) {
    return;
  }


  simulateBtn.addEventListener(
    "click",
    async () => {

      simulateBtn.disabled = true;

      simulateBtn.innerHTML = `
        <span
          class="spinner-border spinner-border-sm me-2"
        ></span>

        Verifying...
      `;


      try {

        await verifyPayment(
          order.id,
          {
            paymentId: "test_payment",

            signature: "test_signature",

            gatewayOrderId:
              payment.gateway_order_id,
          }
        );


        const modal =
          document.getElementById(
            "testPaymentModal"
          );


        if (modal) {
          modal.remove();
        }


        showPaymentSuccess(
          order,
          msgEl,
          btn
        );

      } catch (err) {

        console.error(
          "Test payment verification error:",
          err
        );


        const modal =
          document.getElementById(
            "testPaymentModal"
          );


        if (modal) {
          modal.remove();
        }


        msgEl.innerHTML = `
          <div class="alert alert-danger">

            <i class="bi bi-exclamation-triangle me-2"></i>

            ${escapeHtml(
              err.message ||
              "Payment verification failed."
            )}

          </div>
        `;


        btn.disabled = false;

        btn.innerHTML = `
          <i class="bi bi-credit-card me-1"></i>

          Pay Online
        `;
      }
    }
  );
}


// =========================================================
// LOAD RAZORPAY SCRIPT
// =========================================================

function loadRazorpayCheckout(
  order,
  payment,
  msgEl,
  btn
) {

  // If Razorpay is already loaded,
  // open checkout immediately.

  if (window.Razorpay) {

    openRazorpayCheckout(
      order,
      payment,
      msgEl,
      btn
    );

    return;
  }


  // -------------------------------------------------------
  // CREATE RAZORPAY SCRIPT
  // -------------------------------------------------------

  const script =
    document.createElement("script");


  script.src =
    "https://checkout.razorpay.com/v1/checkout.js";


  script.async = true;


  // -------------------------------------------------------
  // SCRIPT LOADED
  // -------------------------------------------------------

  script.onload = () => {

    if (!window.Razorpay) {

      msgEl.innerHTML = `
        <div class="alert alert-danger">

          Razorpay checkout loaded,
          but Razorpay is not available.

        </div>
      `;


      btn.disabled = false;

      btn.innerHTML = `
        <i class="bi bi-credit-card me-1"></i>

        Pay Online
      `;

      return;
    }


    openRazorpayCheckout(
      order,
      payment,
      msgEl,
      btn
    );
  };


  // -------------------------------------------------------
  // SCRIPT ERROR
  // -------------------------------------------------------

  script.onerror = () => {

    msgEl.innerHTML = `
      <div class="alert alert-danger">

        <i class="bi bi-exclamation-triangle me-2"></i>

        Failed to load Razorpay checkout.

        Please check your internet connection
        and try again.

      </div>
    `;


    btn.disabled = false;

    btn.innerHTML = `
      <i class="bi bi-credit-card me-1"></i>

      Pay Online
    `;
  };


  document.body.appendChild(script);
}


// =========================================================
// OPEN RAZORPAY CHECKOUT
// =========================================================

function openRazorpayCheckout(
  order,
  payment,
  msgEl,
  btn
) {

  try {

    const options = {

      // Razorpay public Key ID
      key: payment.key_id,

      // Amount in paise
      amount: payment.amount,

      currency: payment.currency,

      name: payment.name || "GreenMitra",

      description:
        payment.description ||
        `Payment for order ${
          order.order_id || order.id
        }`,

      // Razorpay order ID
      order_id:
        payment.gateway_order_id,


      // ---------------------------------------------------
      // PAYMENT SUCCESS
      // ---------------------------------------------------

      handler: async (response) => {

        try {

          btn.innerHTML = `
            <span
              class="spinner-border spinner-border-sm me-2"
            ></span>

            Verifying payment...
          `;


          await verifyPayment(
            order.id,
            {
              paymentId:
                response.razorpay_payment_id,

              signature:
                response.razorpay_signature,

              gatewayOrderId:
                response.razorpay_order_id,
            }
          );


          showPaymentSuccess(
            order,
            msgEl,
            btn
          );

        } catch (err) {

          console.error(
            "Razorpay verification error:",
            err
          );


          msgEl.innerHTML = `
            <div class="alert alert-danger">

              <i
                class="bi bi-exclamation-triangle me-2"
              ></i>

              ${escapeHtml(
                err.message ||
                "Payment verification failed."
              )}

            </div>
          `;


          btn.disabled = false;

          btn.innerHTML = `
            <i class="bi bi-credit-card me-1"></i>

            Pay Online
          `;
        }
      },


      // ---------------------------------------------------
      // PAYMENT MODAL CLOSED
      // ---------------------------------------------------

      modal: {

        ondismiss: () => {

          btn.disabled = false;

          btn.innerHTML = `
            <i class="bi bi-credit-card me-1"></i>

            Pay Online
          `;
        },

      },

    };


    // -----------------------------------------------------
    // OPTIONAL PREFILL CUSTOMER INFORMATION
    // -----------------------------------------------------

    if (order.customer_name || order.user_name) {

      options.prefill = {

        name:
          order.customer_name ||
          order.user_name ||
          "",

        email:
          order.user_email ||
          "",

        contact:
          order.customer_phone ||
          order.user_phone ||
          "",
      };
    }


    // -----------------------------------------------------
    // CREATE RAZORPAY INSTANCE
    // -----------------------------------------------------

    const rzp =
      new window.Razorpay(options);


    // -----------------------------------------------------
    // PAYMENT FAILED EVENT
    // -----------------------------------------------------

    rzp.on(
      "payment.failed",
      function (response) {

        console.error(
          "Razorpay payment failed:",
          response
        );


        const errorMessage =
          response &&
          response.error &&
          response.error.description
            ? response.error.description
            : "Payment failed. Please try again.";


        msgEl.innerHTML = `
          <div class="alert alert-danger">

            <i
              class="bi bi-exclamation-triangle me-2"
            ></i>

            ${escapeHtml(errorMessage)}

          </div>
        `;


        btn.disabled = false;

        btn.innerHTML = `
          <i class="bi bi-credit-card me-1"></i>

          Pay Online
        `;
      }
    );


    // -----------------------------------------------------
    // OPEN RAZORPAY
    // -----------------------------------------------------

    rzp.open();

  } catch (err) {

    console.error(
      "Unable to open Razorpay:",
      err
    );


    msgEl.innerHTML = `
      <div class="alert alert-danger">

        <i
          class="bi bi-exclamation-triangle me-2"
        ></i>

        ${escapeHtml(
          err.message ||
          "Unable to open Razorpay checkout."
        )}

      </div>
    `;


    btn.disabled = false;

    btn.innerHTML = `
      <i class="bi bi-credit-card me-1"></i>

      Pay Online
    `;
  }
}


// =========================================================
// PAYMENT SUCCESS UI
// =========================================================

function showPaymentSuccess(
  order,
  msgEl,
  btn
) {

  msgEl.innerHTML = `
    <div class="alert alert-success">

      <i class="bi bi-check-circle me-2"></i>

      <strong>
        Payment successful!
      </strong>

      Your order is confirmed.

      <br>


      <a
        href="track.html?orderId=${encodeURIComponent(
          order.order_id || order.id
        )}"
        class="btn btn-success btn-sm mt-2"
      >

        <i class="bi bi-geo-alt me-1"></i>

        Track Order

      </a>


      <a
        href="my-orders.html"
        class="btn btn-outline-success btn-sm mt-2 ms-2"
      >

        <i class="bi bi-bag me-1"></i>

        My Orders

      </a>

    </div>
  `;


  btn.style.display = "none";


  const codBtn =
    document.getElementById("payCOD");


  if (codBtn) {
    codBtn.disabled = true;
  }
}

function renderCompletedPayment(order, message) {
  contentEl.innerHTML = `
    <div class="panel">
      <div class="alert alert-success">
        <i class="bi bi-check-circle me-2"></i>
        <strong>${escapeHtml(message)}</strong>
      </div>

      <div class="info-grid mb-3">
        <div class="info-item">
          <span class="label">Order</span>
          <span class="value">${escapeHtml(order.order_id || order.id)}</span>
        </div>

        <div class="info-item">
          <span class="label">Payment</span>
          <span class="value">${escapeHtml(order.payment_method || "online")} / ${escapeHtml(order.payment_status || "Confirmed")}</span>
        </div>

        <div class="info-item">
          <span class="label">Status</span>
          <span class="value">${escapeHtml(order.order_status || "confirmed")}</span>
        </div>
      </div>

      <a href="track.html?orderId=${encodeURIComponent(order.order_id || order.id)}" class="btn btn-success">
        <i class="bi bi-geo-alt me-1"></i>
        Track Order
      </a>

      <a href="my-orders.html" class="btn btn-outline-success ms-2">
        <i class="bi bi-bag me-1"></i>
        My Orders
      </a>
    </div>
  `;
}

window.addEventListener("pageshow", (event) => {
  if (!orderId) {
    return;
  }

  if (event.persisted || lastRenderedStatus) {
    loadOrder();
  }
});
