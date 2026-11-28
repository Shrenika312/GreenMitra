const QRCode = require("qrcode");

const generateOrderQRCode = async (order) => {
  const payload = {
    orderId: order.id,
    userId: order.user_id,
    plantId: order.plant_id,
    batchId: order.batch_id,
    timestamp: new Date().toISOString()
  };

  const text = JSON.stringify(payload);
  return QRCode.toDataURL(text, { errorCorrectionLevel: "H" });
};

const generateBatchQRCode = async (batch) => {
  const payload = {
    batchId: batch.id,
    batchCode: batch.batch_code,
    plantId: batch.plant_id,
    vendorId: batch.vendor_id,
    harvestDate: batch.harvest_date,
    packagingDate: batch.packaging_date,
    deliveryStatus: batch.status,
    scanPath: `/api/qr/batch/${batch.id}`,
    timestamp: new Date().toISOString(),
  };

  return QRCode.toDataURL(JSON.stringify(payload), { errorCorrectionLevel: "H" });
};

module.exports = {
  generateOrderQRCode,
  generateBatchQRCode,
};
