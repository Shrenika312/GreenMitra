const configuredApiBase = document.querySelector('meta[name="api-base-url"]')?.content.trim();
const API_BASE = (configuredApiBase || `${window.location.origin}/api`).replace(/\/+$/, "");
const aiForm = document.getElementById("aiForm");
const resultBlock = document.getElementById("resultBlock");
const resultContent = document.getElementById("resultContent");
const plantImageInput = document.getElementById("plantImage");
const previewContainer = document.getElementById("previewContainer");
const fileCountHint = document.getElementById("fileCountHint");
const qualityWarning = document.getElementById("qualityWarning");

const MAX_IMAGES = 4;
const MIN_IMAGES_FOR_OPTIMAL = 2;

const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "\u0026amp;",
  "<": "\u0026lt;",
  ">": "\u0026gt;",
  '"': "\u0026quot;",
  "'": "\u0026#39;",
}[char]));

const readResponsePayload = async (response) => {
  const body = await response.text();
  if (!body) return {};

  try {
    return JSON.parse(body);
  } catch {
    return { message: body.slice(0, 300) };
  }
};

const selectedFiles = [];

const updateCountHint = () => {
  const count = selectedFiles.length;
  fileCountHint.textContent = count === 0
    ? "No images selected yet."
    : `${count} image${count > 1 ? "s" : ""} selected. For best accuracy, upload at least ${MIN_IMAGES_FOR_OPTIMAL} clear photos (leaf close-up + whole plant).`;
};

const checkImageQuality = (file) => {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const maxDim = 200;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      canvas.width = Math.max(1, Math.floor(img.width * scale));
      canvas.height = Math.max(1, Math.floor(img.height * scale));
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imageData.data;

      let totalBrightness = 0;
      let pixelCount = 0;
      for (let i = 0; i < data.length; i += 4) {
        totalBrightness += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        pixelCount++;
      }
      const avgBrightness = pixelCount ? totalBrightness / pixelCount : 0;
      const isLowRes = img.width < 400 || img.height < 400;
      const isDark = avgBrightness < 40;
      const isBright = avgBrightness > 245;

      URL.revokeObjectURL(objectUrl);
      resolve({ isLowRes, isDark, isBright, width: img.width, height: img.height, avgBrightness });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ isLowRes: false, isDark: false, isBright: false, width: 0, height: 0, avgBrightness: 128 });
    };
    img.src = objectUrl;
  });
};

plantImageInput.addEventListener("change", async (event) => {
  const incoming = Array.from(event.target.files || []);
  const remainingSlots = MAX_IMAGES - selectedFiles.length;

  if (incoming.length > remainingSlots) {
    alert(`You can upload a maximum of ${MAX_IMAGES} images.`);
    plantImageInput.value = "";
  }

  const toAdd = incoming.slice(0, remainingSlots);
  const warnings = [];

  for (const file of toAdd) {
    const quality = await checkImageQuality(file);
    if (quality.isLowRes) warnings.push(`"${file.name}" is low resolution (${quality.width}\u00d7${quality.height}). A clearer photo will improve accuracy.`);
    if (quality.isDark) warnings.push(`"${file.name}" is too dark. Please retake in natural daylight.`);
    if (quality.isBright) warnings.push(`"${file.name}" appears overexposed. Avoid direct glare.`);
    selectedFiles.push(file);

    const item = document.createElement("div");
    item.className = "preview-item";
    const img = document.createElement("img");
    img.src = URL.createObjectURL(file);
    img.alt = file.name;
    item.appendChild(img);
    const badge = document.createElement("span");
    badge.className = "badge-count";
    badge.textContent = selectedFiles.length;
    item.appendChild(badge);
    previewContainer.appendChild(item);
  }

  if (warnings.length) {
    qualityWarning.innerHTML = `\u26a0\ufe0f ${warnings.join("<br>")}`;
    qualityWarning.style.display = "block";
  } else {
    qualityWarning.style.display = "none";
  }

  updateCountHint();
  plantImageInput.value = "";

  if (selectedFiles.length >= MAX_IMAGES) {
    plantImageInput.disabled = true;
  } else {
    plantImageInput.disabled = false;
  }
});

const getLocationMetadata = () => {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve({});
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        datetime: new Date().toISOString(),
      }),
      () => resolve({}),
      { timeout: 3000, maximumAge: 300000 }
    );
  });
};

aiForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!selectedFiles.length) {
    alert("Please upload at least one plant image.");
    return;
  }

  const plantNameInput = document.getElementById("plantNameHint");
  const submitButton = aiForm.querySelector("button[type='submit']");
  submitButton.disabled = true;
  submitButton.textContent = "Verifying...";

  const formData = new FormData();
  selectedFiles.forEach((file) => {
    formData.append("images", file);
  });
  if (plantNameInput?.value.trim()) {
    formData.append("plant_name", plantNameInput.value.trim());
  }

  const location = await getLocationMetadata();
  if (location.latitude) formData.append("latitude", location.latitude);
  if (location.longitude) formData.append("longitude", location.longitude);
  if (location.datetime) formData.append("datetime", location.datetime);

  try {
    const response = await fetch(`${API_BASE}/ai/verify`, {
      method: "POST",
      body: formData,
    });

    const payload = await readResponsePayload(response);
    const data = payload.data || payload;

    if (!response.ok) {
      resultBlock.style.display = "block";
      const message = payload.message || data.message || `Verification failed (HTTP ${response.status}).`;
      resultContent.innerHTML = `<p class="text-danger">${escapeHtml(message)}</p>`;
      return;
    }

    const trefle = data.trefle || null;
    const rawScores = Array.isArray(data.raw_scores) ? data.raw_scores.slice(0, 5) : [];
    const confidence = Number(data.confidence || 0);
    const confidenceColor = confidence >= 95
      ? "text-success fw-bold"
      : confidence >= 70
        ? "text-warning fw-bold"
        : "text-danger fw-bold";

    const trefleBlock = trefle
      ? `
        <hr>
        <h6 class="fw-bold text-success">Trefle Botanical Information</h6>
        ${trefle.image_url ? `<img src="${escapeHtml(trefle.image_url)}" alt="${escapeHtml(trefle.common_name || data.plant_name || 'Plant')}" class="img-fluid rounded-3 mb-3" style="max-height:220px;object-fit:cover;">` : ''}
        <p><strong>Common name:</strong> ${escapeHtml(trefle.common_name || 'Not available')}</p>
        <p><strong>Family:</strong> ${escapeHtml(trefle.family || 'Not available')}</p>
        <p><strong>Genus:</strong> ${escapeHtml(trefle.genus || 'Not available')}</p>
        <p><strong>Source:</strong> Trefle API</p>
      `
      : '';
    const alternativesBlock = rawScores.length
      ? `
        <hr>
        <h6 class="fw-bold text-success">Top Plant.id Matches</h6>
        <ul class="mb-0">
          ${rawScores.map((item) => `<li>${escapeHtml(item.plant_name || item.scientific_name || 'Unknown')} - <span class="${Number(item.confidence) >= 95 ? 'text-success fw-bold' : 'text-secondary'}">${escapeHtml(item.confidence || 0)}%</span></li>`).join("")}
        </ul>
      `
      : "";

    resultBlock.style.display = "block";
    resultContent.innerHTML = `
      <p><strong>Detected plant:</strong> ${escapeHtml(data.plant_name || data.species || 'Unknown')}</p>
      <p><strong>Scientific name:</strong> ${escapeHtml(data.scientific_name || 'Unknown')}</p>
      <p><strong>Family:</strong> ${escapeHtml(data.family || 'Not available')}</p>
      <p><strong>Confidence:</strong> <span class="${confidenceColor}">${data.confidence ? `${escapeHtml(data.confidence)}%`: 'N/A'}</span></p>
      ${data.confidence_message ? `<div class="alert ${confidence >= 95 ? 'alert-success' : confidence >= 70 ? 'alert-warning' : 'alert-danger'} rounded-3 py-2 px-3"><small>${escapeHtml(data.confidence_message)}</small></div>` : ''}
      <p><strong>Provider:</strong> ${escapeHtml(data.provider || 'Unknown')}</p>
      ${data.message ? `<p><strong>Status:</strong> ${escapeHtml(data.message)}</p>` : ''}
      ${data.integration_version ? `<p><strong>Integration:</strong> ${escapeHtml(data.integration_version)}</p>` : ''}
      <p><strong>Medicinal uses:</strong> ${escapeHtml(data.medicinal_uses || 'Use information unavailable.')}</p>
      <p><strong>Care:</strong> ${escapeHtml(data.care_instructions || 'Care information unavailable.')}</p>
      ${alternativesBlock}
      ${trefleBlock}
    `;
  } catch (error) {
    resultBlock.style.display = "block";
    resultContent.innerHTML = `<p class="text-danger">Unable to connect to AI service. ${escapeHtml(error.message || "")}</p>`;
    console.error(error);
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Verify Species";
  }
});