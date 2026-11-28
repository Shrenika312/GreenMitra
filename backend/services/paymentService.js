/**
 * GreenMitra payment gateway service.
 *
 * Supported gateways:
 *   - test
 *   - razorpay
 *
 * SECURITY:
 * - Razorpay secret is backend-only.
 * - Frontend receives only the Razorpay Key ID.
 * - Razorpay signatures are verified server-side.
 * - Razorpay order IDs used for verification come from the server/database.
 */

const axios = require("axios");
const crypto = require("crypto");

const GATEWAY =
  (process.env.PAYMENT_GATEWAY || "test").toLowerCase();

const CURRENCY =
  process.env.PAYMENT_CURRENCY || "INR";

const RAZORPAY_KEY_ID =
  process.env.RAZORPAY_KEY_ID || "";

const RAZORPAY_KEY_SECRET =
  process.env.RAZORPAY_KEY_SECRET || "";

const RAZORPAY_WEBHOOK_SECRET =
  process.env.RAZORPAY_WEBHOOK_SECRET || "";

const isTestMode = () => GATEWAY === "test";

/**
 * Create Razorpay / test payment order.
 */
const createPaymentIntent = async ({
  orderId,
  orderRef,
  amount,
  currency,
  userName,
  userEmail,
}) => {
  const numericAmount = Number(amount);

  if (
    !Number.isFinite(numericAmount) ||
    numericAmount <= 0
  ) {
    throw new Error("Invalid payment amount");
  }

  const paise = Math.round(
    numericAmount * 100
  );

  const paymentCurrency =
    currency || CURRENCY;

  // =========================================================
  // TEST MODE
  // =========================================================

  if (GATEWAY === "test") {
    const sandboxOrderId =
      `test_ro_${orderId}_${Date.now()}`;

    return {
      gateway: "test",
      test_mode: true,

      key_id:
        "test_publishable_key",

      gateway_order_id:
        sandboxOrderId,

      amount:
        paise,

      currency:
        paymentCurrency,

      name:
        "GreenMitra (Sandbox)",

      description:
        `[SANDBOX] Payment for order ${
          orderRef || orderId
        }`,
    };
  }

  // =========================================================
  // RAZORPAY
  // =========================================================

  if (GATEWAY !== "razorpay") {
    throw new Error(
      `Unsupported payment gateway: ${GATEWAY}`
    );
  }

  if (
    !RAZORPAY_KEY_ID ||
    !RAZORPAY_KEY_SECRET
  ) {
    throw new Error(
      "Razorpay is enabled but RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET is missing"
    );
  }

  const response =
    await axios.post(
      "https://api.razorpay.com/v1/orders",
      {
        amount: paise,

        currency:
          paymentCurrency,

        receipt:
          orderRef ||
          `order_${orderId}`,

        notes: {
          greenmitra_order_id:
            String(orderId),

          user_name:
            userName || "",

          user_email:
            userEmail || "",
        },
      },
      {
        auth: {
          username:
            RAZORPAY_KEY_ID,

          password:
            RAZORPAY_KEY_SECRET,
        },

        headers: {
          "Content-Type":
            "application/json",
        },

        timeout: 15000,
      }
    );

  if (
    !response.data ||
    !response.data.id
  ) {
    throw new Error(
      "Razorpay did not return a valid order ID"
    );
  }

  return {
    gateway:
      "razorpay",

    test_mode:
      false,

    key_id:
      RAZORPAY_KEY_ID,

    gateway_order_id:
      response.data.id,

    amount:
      response.data.amount,

    currency:
      response.data.currency,

    name:
      "GreenMitra",

    description:
      `Payment for order ${
        orderRef || orderId
      }`,
  };
};

/**
 * Verify Razorpay checkout signature.
 *
 * IMPORTANT:
 * gatewayOrderId MUST come from GreenMitra's database.
 */
const verifyPayment = ({
  gateway,
  gatewayOrderId,
  paymentId,
  signature,
}) => {
  // ---------------------------------------------------------
  // TEST MODE
  // ---------------------------------------------------------

  if (gateway === "test") {
    return true;
  }

  // ---------------------------------------------------------
  // RAZORPAY
  // ---------------------------------------------------------

  if (gateway !== "razorpay") {
    return false;
  }

  if (
    !RAZORPAY_KEY_SECRET
  ) {
    return false;
  }

  if (
    !gatewayOrderId ||
    !paymentId ||
    !signature
  ) {
    return false;
  }

  const body =
    `${gatewayOrderId}|${paymentId}`;

  const expectedSignature =
    crypto
      .createHmac(
        "sha256",
        RAZORPAY_KEY_SECRET
      )
      .update(body)
      .digest("hex");

  const expectedBuffer =
    Buffer.from(
      expectedSignature,
      "utf8"
    );

  const receivedBuffer =
    Buffer.from(
      String(signature),
      "utf8"
    );

  if (
    expectedBuffer.length !==
    receivedBuffer.length
  ) {
    return false;
  }

  return crypto.timingSafeEqual(
    expectedBuffer,
    receivedBuffer
  );
};

/**
 * Fetch a Razorpay payment from Razorpay's API.
 *
 * This gives us an additional server-to-server
 * confirmation that the payment actually exists.
 */
const fetchRazorpayPayment = async (
  paymentId
) => {
  if (
    !RAZORPAY_KEY_ID ||
    !RAZORPAY_KEY_SECRET
  ) {
    throw new Error(
      "Razorpay credentials are missing"
    );
  }

  if (!paymentId) {
    throw new Error(
      "Payment ID is required"
    );
  }

  const response =
    await axios.get(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(
        paymentId
      )}`,
      {
        auth: {
          username:
            RAZORPAY_KEY_ID,

          password:
            RAZORPAY_KEY_SECRET,
        },

        timeout: 15000,
      }
    );

  return response.data;
};

/**
 * Verify a Razorpay payment completely.
 *
 * Checks:
 * 1. Signature
 * 2. Razorpay order ID
 * 3. Payment ID
 * 4. Amount
 * 5. Currency
 * 6. Captured status
 */
const verifyRazorpayPayment = async ({
  gatewayOrderId,
  paymentId,
  signature,
  expectedAmount,
  expectedCurrency = "INR",
}) => {
  const signatureValid =
    verifyPayment({
      gateway:
        "razorpay",

      gatewayOrderId,

      paymentId,

      signature,
    });

  if (!signatureValid) {
    return {
      verified: false,
      reason:
        "Invalid Razorpay signature",
    };
  }

  const payment =
    await fetchRazorpayPayment(
      paymentId
    );

  if (
    payment.order_id !==
    gatewayOrderId
  ) {
    return {
      verified: false,
      reason:
        "Payment does not belong to the expected Razorpay order",
    };
  }

  const expectedPaise =
    Math.round(
      Number(expectedAmount) * 100
    );

  if (
    Number(payment.amount) !==
    expectedPaise
  ) {
    return {
      verified: false,
      reason:
        "Payment amount mismatch",
    };
  }

  if (
    payment.currency !==
    expectedCurrency
  ) {
    return {
      verified: false,
      reason:
        "Payment currency mismatch",
    };
  }

  if (
    payment.status !==
    "captured" ||
    payment.captured !== true
  ) {
    return {
      verified: false,
      reason:
        `Payment is not captured. Current status: ${payment.status}`,
    };
  }

  return {
    verified: true,
    payment,
  };
};

/**
 * Verify Razorpay webhook signature.
 *
 * The body MUST be the raw request body.
 */
const verifyWebhookSignature = (
  rawBody,
  signature
) => {
  if (
    !RAZORPAY_WEBHOOK_SECRET ||
    !rawBody ||
    !signature
  ) {
    return false;
  }

  const expected =
    crypto
      .createHmac(
        "sha256",
        RAZORPAY_WEBHOOK_SECRET
      )
      .update(rawBody)
      .digest("hex");

  const expectedBuffer =
    Buffer.from(
      expected,
      "utf8"
    );

  const receivedBuffer =
    Buffer.from(
      String(signature),
      "utf8"
    );

  if (
    expectedBuffer.length !==
    receivedBuffer.length
  ) {
    return false;
  }

  return crypto.timingSafeEqual(
    expectedBuffer,
    receivedBuffer
  );
};

module.exports = {
  createPaymentIntent,

  verifyPayment,

  verifyRazorpayPayment,

  fetchRazorpayPayment,

  verifyWebhookSignature,

  GATEWAY,

  CURRENCY,

  RAZORPAY_KEY_ID,

  isTestMode,
};