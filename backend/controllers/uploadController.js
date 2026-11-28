const fs = require("fs");
const path = require("path");
const multer = require("multer");
const { sendSuccess, sendError } = require("../utils/response");

const makeUploader = (folder, allowedExtensions) => {
  const uploadDir = path.join(__dirname, "..", "uploads", folder);

  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      fs.mkdirSync(uploadDir, { recursive: true });
      cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
    },
  });

  return multer({
    storage,
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase().replace(".", "");
      cb(null, allowedExtensions.includes(ext));
    },
  }).single("file");
};

const handleUpload = (folder, allowedExtensions) => [
  (req, res, next) => {
    const upload = makeUploader(folder, allowedExtensions);
    upload(req, res, (err) => {
      if (err) return sendError(res, err.message, 400);
      if (!req.file) return sendError(res, `Valid ${allowedExtensions.join(", ")} file is required`, 400);
      next();
    });
  },
  (req, res) => sendSuccess(res, "Upload successful", { url: `uploads/${folder}/${req.file.filename}` }),
];

exports.uploadImage = handleUpload("images", ["jpg", "jpeg", "png", "webp"]);
exports.uploadModel = handleUpload("models", ["glb", "gltf"]);
