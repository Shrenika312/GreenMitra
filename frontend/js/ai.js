const API_BASE = "/api";
const aiForm = document.getElementById("aiForm");
const resultBlock = document.getElementById("resultBlock");
const resultContent = document.getElementById("resultContent");
const plantImageInput = document.getElementById("plantImage");
const previewContainer = document.getElementById("previewContainer");
const fileCountHint = document.getElementById("fileCountHint");
const qualityWarning = document.getElementById("qualityWarning");
const plantHintInput = document.getElementById("plantHint");

const MAX_IMAGES = 4;
const MIN_IMAGES_FOR_OPTIMAL = 2;
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const MAX_SOURCE_BYTES = 25 * 1024 * 1024;
const MAX_IMAGE_DIMENSION = 2048;
const BACKEND_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "\u0026amp;",
  "<": "\u0026lt;",
  ">": "\u0026gt;",
  '"': "\u0026quot;",
  "'": "\u0026#39;",
}[char]));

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
      const isLowRes = Math.min(img.width, img.height) < 300 || img.width * img.height < 150000;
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

const prepareImageForUpload = (file) => {
  const extension = file.name.match(/\.([^.]+)$/)?.[1]?.toLowerCase() || "";
  const recognizedImageExtension = ["avif", "bmp", "gif", "heic", "heif", "jpeg", "jpg", "png", "svg", "tif", "tiff", "webp"].includes(extension);
  if (!file.type.startsWith("image/") && !recognizedImageExtension) {
    return Promise.reject(new Error(`"${file.name}" is not a recognized image file.`));
  }
  if (file.size > MAX_SOURCE_BYTES) {
    return Promise.reject(new Error(`"${file.name}" is larger than 25 MB. Choose a smaller image.`));
  }
  if (BACKEND_IMAGE_TYPES.has(file.type.toLowerCase()) && file.size <= MAX_UPLOAD_BYTES) {
    return Promise.resolve(file);
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const context = canvas.getContext("2d");
      if (!context) {
        URL.revokeObjectURL(objectUrl);
        reject(new Error(`Unable to convert "${file.name}" in this browser.`));
        return;
      }

      context.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        URL.revokeObjectURL(objectUrl);
        if (!blob) {
          reject(new Error(`Unable to convert "${file.name}" to JPEG. Try another image.`));
          return;
        }
        if (blob.size > MAX_UPLOAD_BYTES) {
          reject(new Error(`"${file.name}" is still larger than 10 MB after conversion. Choose a smaller image.`));
          return;
        }

        const baseName = file.name.replace(/\.[^.]+$/, "") || "plant-image";
        resolve(new File([blob], `${baseName}.jpg`, { type: "image/jpeg", lastModified: Date.now() }));
      }, "image/jpeg", 0.88);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`This browser cannot read "${file.name}". Try exporting it as JPG, PNG, or WebP.`));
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
    if (quality.isLowRes) warnings.push(`"${file.name}" is small (${quality.width}\u00d7${quality.height}). It can still be uploaded; a larger original may give sharper results.`);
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

  const submitButton = aiForm.querySelector("button[type='submit']");
  submitButton.disabled = true;
  submitButton.textContent = "Verifying...";

  const formData = new FormData();
  try {
    const uploadFiles = await Promise.all(selectedFiles.map(prepareImageForUpload));
    uploadFiles.forEach((file) => formData.append("images", file));
  } catch (error) {
    resultBlock.style.display = "block";
    resultContent.innerHTML = `<p class="text-danger">${escapeHtml(error.message || "Unable to prepare the selected images.")}</p>`;
    submitButton.disabled = false;
    submitButton.textContent = "Verify Species";
    return;
  }
  const plantHint = plantHintInput.value.trim();
  if (plantHint) formData.append("plant_hint", plantHint);
  const location = await getLocationMetadata();
  if (location.latitude) formData.append("latitude", location.latitude);
  if (location.longitude) formData.append("longitude", location.longitude);

  try {
    const response = await fetch(`${API_BASE}/ai/verify`, {
      method: "POST",
      body: formData,
    });

    const responseBody = await response.text();
    let payload = {};
    try {
      const parsedPayload = JSON.parse(responseBody);
      if (parsedPayload && typeof parsedPayload === "object") payload = parsedPayload;
    } catch {
      // Non-JSON proxy and server errors are reported below with the HTTP status.
    }
    const data = payload.data || payload;

    if (!response.ok) {
      resultBlock.style.display = "block";
      const message = payload.message || data.message
        || `Verification failed (HTTP ${response.status}). The server returned an empty or invalid response.`;
      resultContent.innerHTML = `<p class="text-danger">${escapeHtml(message)}</p>`;
      return;
    }
    if (!responseBody || !Object.keys(payload).length) {
      throw new Error("The AI service returned an empty or invalid response.");
    }

    if (data.demo_mode || data.offline || data.provider === "Built-in fallback") {
      resultBlock.style.display = "block";
      resultContent.innerHTML = `
        <div class="alert alert-warning mb-0" role="alert">
          <strong>Image recognition is unavailable.</strong>
          <p class="mb-0">This server returned a demo result, which is not an image identification. Configure a recognition provider in backend/.env and restart the backend.</p>
        </div>
      `;
      return;
    }

    const trefle = data.trefle || null;
    const rawScores = Array.isArray(data.raw_scores) ? data.raw_scores.slice(0, 5) : [];
    const hintProfile = data.hint_profile || null;
    const hasConfidence = data.confidence !== null
      && data.confidence !== undefined
      && data.confidence !== ""
      && Number.isFinite(Number(data.confidence));
    const confidence = hasConfidence ? Number(data.confidence) : null;
    const uncertain = data.identification_status === "uncertain"
      || (hasConfidence && confidence < 70);
    const confidenceColor = confidence >= 95
      ? "text-success fw-bold"
      : confidence !== null && confidence >= 70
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
        <h6 class="fw-bold text-success">${uncertain ? "Possible matches (not confirmed)" : "Other Plant.id matches"}</h6>
        <ul class="list-unstyled mb-0">
          ${rawScores.map((item) => `
            <li class="mb-3">
              <strong>${escapeHtml(item.plant_name || item.scientific_name || 'Unknown')}</strong>
              <span class="${Number(item.confidence) >= 70 ? 'text-warning fw-bold' : 'text-secondary'}">${escapeHtml(item.confidence || 0)}%</span>
              ${item.medicinal_uses ? `<div class="small mt-1"><strong>Traditional uses & reported benefits:</strong> ${escapeHtml(item.medicinal_uses)}</div>` : ''}
              ${item.care_instructions ? `<div class="small"><strong>Care:</strong> ${escapeHtml(item.care_instructions)}</div>` : ''}
            </li>
          `).join("")}
        </ul>
        <small class="text-muted">These are provider suggestions, not confirmed identifications. Traditional-use information is educational and is not medical advice.</small>
      `
      : "";

    const hintBlock = hintProfile
      ? `
        <div class="alert alert-info rounded-3 mt-3">
          <h6 class="fw-bold mb-2">Reference for your hint: ${escapeHtml(hintProfile.plant_name)}</h6>
          <p class="mb-1"><strong>Scientific name:</strong> ${escapeHtml(hintProfile.scientific_name)}</p>
          ${data.hint_match_confidence !== null
            ? `<p class="mb-1"><strong>AI suggestion score for this plant:</strong> ${escapeHtml(data.hint_match_confidence)}% (not confirmed)</p>`
            : '<p class="mb-1">This plant was not among the AI provider’s top suggestions.</p>'}
          <p class="mb-1"><strong>Traditional uses & reported benefits:</strong> ${escapeHtml(hintProfile.medicinal_uses)}</p>
          <p class="mb-0"><strong>Care:</strong> ${escapeHtml(hintProfile.care_instructions)}</p>
        </div>
        <small class="text-muted">Plant information is a general reference, not a diagnosis or treatment recommendation.</small>
      `
      : "";

    resultBlock.style.display = "block";
    resultContent.innerHTML = `
      ${uncertain
        ? `<p><strong>No reliable identification.</strong> The top suggestion is ${escapeHtml(data.plant_name || data.species || 'Unknown')}; it is not confirmed.</p>
      <p><strong>Suggested scientific name:</strong> ${escapeHtml(data.scientific_name || 'Unknown')}</p>
      <p><strong>Suggested family:</strong> ${escapeHtml(data.family || 'Not available')}</p>`
        : `<p><strong>Possible plant match:</strong> ${escapeHtml(data.plant_name || data.species || 'Unknown')}</p>
      <p><strong>Scientific name:</strong> ${escapeHtml(data.scientific_name || 'Unknown')}</p>
      <p><strong>Family:</strong> ${escapeHtml(data.family || 'Not available')}</p>`}
      <p><strong>Confidence:</strong> <span class="${confidenceColor}">${data.confidence ? `${escapeHtml(data.confidence)}%`: 'N/A'}</span></p>
      ${uncertain
        ? '<div class="alert alert-danger rounded-3 py-2 px-3"><small>This result is only a guess. Try clear, close-up photos of the leaves and whole plant in daylight. Avoid low-resolution images.</small></div>'
        : data.confidence_message ? `<div class="alert ${confidence >= 95 ? 'alert-success' : 'alert-warning'} rounded-3 py-2 px-3"><small>${escapeHtml(data.confidence_message)}</small></div>` : ''}
      <p><strong>Provider:</strong> ${escapeHtml(data.provider || 'Unknown')}</p>
      ${data.message ? `<p><strong>Status:</strong> ${escapeHtml(data.message)}</p>` : ''}
      ${data.integration_version ? `<p><strong>Integration:</strong> ${escapeHtml(data.integration_version)}</p>` : ''}
      ${data.medicinal_uses && !uncertain
        ? `<p><strong>Traditional uses & reported benefits:</strong> ${escapeHtml(data.medicinal_uses)}</p>
      <p><strong>Care:</strong> ${escapeHtml(data.care_instructions || 'Care information unavailable.')}</p>
      <small class="text-muted">Traditional-use information is educational and is not medical advice.</small>`
        : ''}
      ${alternativesBlock}
      ${hintBlock}
      ${uncertain ? '' : trefleBlock}
    `;
  } catch (error) {
    resultBlock.style.display = "block";
    resultContent.innerHTML = `<p class="text-danger">${escapeHtml(error.message || "Unable to connect to AI service.")}</p>`;
    console.error(error);
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Verify Species";
  }
});