const axios = require("axios");
const fs = require("fs");
const path = require("path");
const FormData = require("form-data");

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || "";
const PLANT_ID_API_KEY = process.env.PLANT_ID_API_KEY || process.env.PLANTID_API_KEY || "";
const PLANT_ID_API_URL = process.env.PLANT_ID_API_URL || "https://api.plant.id/v3/identification";
const TREFLE_API_TOKEN = process.env.TREFLE_API_TOKEN || process.env.TREFLE_TOKEN || "";
const TREFLE_API_URL = "https://trefle.io/api/v1";
const PLANT_ID_DETAILS = [
  "common_names",
  "description",
  "taxonomy",
  "url",
  "rank",
  "gbif_id",
  "inaturalist_id",
  "image",
  "edible_parts",
  "propagation_methods",
  "best_light_condition",
  "best_soil_type",
  "best_watering",
  "synonyms",
  "scientific_name",
  "observation",
];
const PLANT_ID_INTEGRATION_VERSION = "plant-id-v3-2026-07-31";
const PLANT_ID_MIN_IMAGES = 2;
const PLANT_ID_OPTIMAL_IMAGES = 3;
const PLANT_ID_CONFIDENCE_THRESHOLD = 95;
const PLANT_ID_MEDIUM_CONFIDENCE_RANGE = [70, 95];
const PLANT_ID_ENDPOINT = "https://api.plant.id/v3/identification";
const PLANT_ID_TIMEOUT_MS = Number(process.env.PLANT_ID_TIMEOUT_MS || 20000);
const plantAliases = {
  tumeric: "Turmeric",
  turmric: "Turmeric",
  haldi: "Turmeric",
  holybasil: "Tulsi",
  basil: "Tulsi",
  tulasi: "Tulsi",
  tulsi: "Tulsi",
  neam: "Neem",
  amla: "Amla",
  aloevera: "Aloe Vera",
};

const demoPlants = [
  {
    species: "Tulsi",
    scientific_name: "Ocimum tenuiflorum",
    confidence: 86.5,
    medicinal_uses: "Supports immunity, respiratory wellness, cough relief, and stress balance.",
    care_instructions: "Grow in sunlight with well-drained soil and moderate watering.",
    image_url: "assets/tulasi.avif",
  },
  {
    species: "Neem",
    scientific_name: "Azadirachta indica",
    confidence: 84.2,
    medicinal_uses: "Traditionally used for skin care, oral hygiene, immune support, and natural pest control.",
    care_instructions: "Grow in warm sunlight and avoid overwatering.",
    image_url: "assets/neem.webp",
  },
  {
    species: "Aloe Vera",
    scientific_name: "Aloe barbadensis miller",
    confidence: 82.8,
    medicinal_uses: "Used for skin soothing, minor burns, hydration support, and digestive wellness.",
    care_instructions: "Use sandy soil, bright light, and light watering.",
    image_url: "assets/aloevera.jpg",
  },
  {
    species: "Ashwagandha",
    scientific_name: "Withania somnifera",
    confidence: 81.4,
    medicinal_uses: "Known as an adaptogen for stress support, vitality, sleep, and nervous system wellness.",
    care_instructions: "Grow in dry, well-drained soil with full sun.",
    image_url: "assets/ashwagandha.webp",
  },
  {
    species: "Brahmi",
    scientific_name: "Bacopa monnieri",
    confidence: 80.6,
    medicinal_uses: "Traditionally used for memory, focus, mental clarity, and calmness.",
    care_instructions: "Prefers moist soil, partial sunlight, and regular watering.",
    image_url: "assets/brahmi.webp",
  },
  {
    species: "Giloy",
    scientific_name: "Tinospora cordifolia",
    confidence: 79.8,
    medicinal_uses: "Used in Ayurveda for immune support, fever management, and general wellness.",
    care_instructions: "Grow on a support structure in warm weather with moderate watering.",
    image_url: "assets/giloy.webp",
  },
  {
    species: "Amla",
    scientific_name: "Phyllanthus emblica",
    confidence: 83.2,
    medicinal_uses: "Used for vitamin C support, digestion, hair care, and antioxidant wellness.",
    care_instructions: "Grow in warm sunlight with fertile, well-drained soil.",
    image_url: "assets/tulasi.avif",
  },
  {
    species: "Mint",
    scientific_name: "Mentha",
    confidence: 82.1,
    medicinal_uses: "Used for digestion, cooling support, freshness, and mild respiratory comfort.",
    care_instructions: "Grow in moist soil with partial sunlight and regular pruning.",
    image_url: "assets/tulasi.avif",
  },
  {
    species: "Lavender",
    scientific_name: "Lavandula",
    confidence: 81.7,
    medicinal_uses: "Used for relaxation, sleep support, aroma therapy, and calming routines.",
    care_instructions: "Grow in full sun with dry, well-drained soil.",
    image_url: "assets/tulasi.avif",
  },
  {
    species: "Turmeric",
    scientific_name: "Curcuma longa",
    confidence: 84.7,
    medicinal_uses: "Used for anti-inflammatory support, skin care, digestion, and general wellness.",
    care_instructions: "Grow in warm, humid conditions with rich soil.",
    image_url: "assets/tulasi.avif",
  },
  {
    species: "Ginger",
    scientific_name: "Zingiber officinale",
    confidence: 84.1,
    medicinal_uses: "Used for nausea, digestion, cold support, and warming herbal preparations.",
    care_instructions: "Grow in partial shade with moist, fertile soil.",
    image_url: "assets/tulasi.avif",
  },
  {
    species: "Lemongrass",
    scientific_name: "Cymbopogon citratus",
    confidence: 80.9,
    medicinal_uses: "Used for digestion, calming tea, aroma, and mild cold support.",
    care_instructions: "Grow in full sun with regular watering.",
    image_url: "assets/tulasi.avif",
  },
  {
    species: "Moringa",
    scientific_name: "Moringa oleifera",
    confidence: 82.9,
    medicinal_uses: "Used for nutrition, antioxidant support, immunity, and general vitality.",
    care_instructions: "Grow in warm sunlight with well-drained soil.",
    image_url: "assets/tulasi.avif",
  },
];

const normalizeText = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const getErrorMessage = (error) => error?.response?.data?.message || error?.message || String(error);

const findKnownPlant = (query) => {
  const normalized = normalizeText(query);
  if (!normalized) return null;
  const alias = plantAliases[normalized];
  if (alias) {
    const aliasNormalized = normalizeText(alias);
    return demoPlants.find((plant) => {
      return normalizeText(plant.species) === aliasNormalized
        || normalizeText(plant.scientific_name) === aliasNormalized;
    }) || demoPlants.find((plant) => normalizeText(plant.species).includes(aliasNormalized));
  }

  return demoPlants.find((plant) => {
    return normalizeText(plant.species).includes(normalized)
      || normalized.includes(normalizeText(plant.species))
      || normalizeText(plant.scientific_name).includes(normalized)
      || normalized.includes(normalizeText(plant.scientific_name));
  });
};

const buildGenericPlant = (plantHint) => {
  const name = String(plantHint || "Medicinal plant").trim();
  return {
    species: name,
    plant_name: name,
    scientific_name: "Fetch from Trefle when API token is configured",
    confidence: 74.5,
    medicinal_uses: `${name} information can be fetched from Trefle when a TREFLE_API_TOKEN is configured.`,
    care_instructions: "Use botanical database details and local cultivation guidance for exact care instructions.",
    image_url: null,
    model_available: false,
    demo_mode: true,
  };
};

const getDemoVerification = (filePath, reason, plantHint = "") => {
  const hintMatch = findKnownPlant(plantHint);
  if (hintMatch) {
    return {
      ...hintMatch,
      plant_name: hintMatch.species,
      message: reason || "Plant matched from the verification input.",
      model_available: false,
      demo_mode: true,
      raw_scores: demoPlants.map((item) => ({
        plant_name: item.species,
        confidence: item.species === hintMatch.species ? hintMatch.confidence : Number((100 - hintMatch.confidence) / (demoPlants.length - 1)).toFixed(2),
      })),
    };
  }

  if (plantHint) {
    return {
      ...buildGenericPlant(plantHint),
      message: reason || "Plant name accepted for botanical lookup.",
      provider: "Built-in fallback",
      raw_scores: [],
    };
  }

  const filename = path.basename(filePath).toLowerCase();
  const matched = findKnownPlant(filename);

  let plant = matched;
  if (!plant) {
    const stats = fs.statSync(filePath);
    plant = demoPlants[stats.size % demoPlants.length];
  }

  return {
    ...plant,
    plant_name: plant.species,
    message: reason || "Demo AI verification completed.",
    model_available: false,
    demo_mode: true,
    provider: "Built-in fallback",
    raw_scores: demoPlants.map((item) => ({
      plant_name: item.species,
      confidence: item.species === plant.species ? plant.confidence : Number((100 - plant.confidence) / (demoPlants.length - 1)).toFixed(2),
    })),
  };
};

const normalizeTreflePlant = (plant) => {
  if (!plant) return null;

  return {
    id: plant.id,
    common_name: plant.common_name,
    scientific_name: plant.scientific_name,
    family: plant.family,
    family_common_name: plant.family_common_name,
    genus: plant.genus,
    year: plant.year,
    bibliography: plant.bibliography,
    author: plant.author,
    image_url: plant.image_url,
    source: "Trefle",
  };
};

const fetchTreflePlantInfo = async (query) => {
  if (!TREFLE_API_TOKEN || !query) return null;

  try {
    const response = await axios.get(`${TREFLE_API_URL}/plants/search`, {
      params: {
        token: TREFLE_API_TOKEN,
        q: query,
      },
      timeout: 10000,
    });

    return normalizeTreflePlant(response.data?.data?.[0]);
  } catch (error) {
    console.warn("Trefle lookup unavailable:", error.message || error);
    return null;
  }
};

const enrichWithTrefle = async (result) => {
  const trefle = await fetchTreflePlantInfo(result.scientific_name || result.plant_name || result.species);
  if (!trefle) return result;

  return {
    ...result,
    trefle,
    plant_name: result.plant_name || trefle.common_name || result.species,
    scientific_name: trefle.scientific_name || result.scientific_name,
    family: trefle.family || result.family,
    image_url: trefle.image_url || result.image_url,
  };
};

const readImageBase64 = (filePath) => fs.readFileSync(filePath, { encoding: "base64" });

const valueFromDetail = (detail) => {
  if (!detail) return null;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail.map((item) => {
      if (!item) return null;
      if (typeof item === "string") return item;
      return item.value || item.name || item.text || item.url || null;
    }).filter(Boolean);
  }
  return detail.value || detail.url || detail.text || null;
};

const getCommonName = (details) => {
  const commonNames = valueFromDetail(details.common_names) || valueFromDetail(details.commonNames) || [];
  return Array.isArray(commonNames) ? commonNames[0] : commonNames;
};

const getSuggestions = (payload) => {
  const result = payload?.result || payload || {};
  return result.classification?.suggestions
    || payload?.classification?.suggestions
    || payload?.suggestions
    || result.suggestions
    || [];
};

const normalizePlantIdResult = (payload, plantHint = "") => {
  const result = payload?.result || payload || {};
  const suggestions = getSuggestions(payload);
  const top = suggestions[0] || {};
  const details = top.details || {};
  const commonName = getCommonName(details);
  const scientificName = top.name || details.scientific_name || "";
  const knownPlant = findKnownPlant(commonName) || findKnownPlant(scientificName) || findKnownPlant(plantHint);
  const displayName = knownPlant?.species || commonName || scientificName || "Unknown plant";
  const description = valueFromDetail(details.description);
  const taxonomy = details.taxonomy || {};
  const confidence = Number(((top.probability || 0) * 100).toFixed(2));
  const imageUrl = valueFromDetail(details.image) || top.similar_images?.[0]?.url || null;

  return {
    species: displayName,
    plant_name: displayName,
    scientific_name: scientificName || knownPlant?.scientific_name || "Unknown",
    confidence,
    confidence_message: getConfidenceMessage(confidence),
    image_count: suggestions[0]?.images ? suggestions[0].images.length : (suggestions.length || 0),
    medicinal_uses: knownPlant?.medicinal_uses || "Medicinal-use details are not available from Plant.id. Verify usage with a qualified herbal or medical professional.",
    care_instructions: knownPlant?.care_instructions || [
      valueFromDetail(details.best_light_condition),
      valueFromDetail(details.best_soil_type),
      valueFromDetail(details.best_watering),
    ].filter(Boolean).join(" ") || "Care information unavailable.",
    family: taxonomy.family || null,
    taxonomy,
    description: typeof description === "string" ? description : description?.value || null,
    image_url: imageUrl,
    edible_parts: valueFromDetail(details.edible_parts),
    propagation_methods: valueFromDetail(details.propagation_methods),
    is_plant: result.is_plant || null,
    model_available: true,
    demo_mode: false,
    provider: "Plant.id",
    integration_version: PLANT_ID_INTEGRATION_VERSION,
    raw_scores: suggestions.slice(0, 5).map((item) => ({
      plant_name: findKnownPlant(item.name)?.species || findKnownPlant(getCommonName(item.details || {}))?.species || getCommonName(item.details || {}) || item.name || "Unknown",
      scientific_name: item.name || "Unknown",
      confidence: Number(((item.probability || 0) * 100).toFixed(2)),
    })),
    plant_id: {
      access_token: payload?.access_token,
      model_version: payload?.model_version,
      custom_id: payload?.custom_id,
    },
  };
};

const getConfidenceMessage = (confidence) => {
  if (confidence >= PLANT_ID_CONFIDENCE_THRESHOLD) {
    return "High confidence match. The plant was identified with strong certainty.";
  }
  if (confidence >= PLANT_ID_MEDIUM_CONFIDENCE_RANGE[0]) {
    return "Moderate confidence match. For a more reliable result, upload 2–3 clear, well-lit close-ups of the leaves, flowers, and the whole plant.";
  }
  return "Low confidence match. Please retake the photo in natural daylight, close to the plant, and upload multiple angles (2–3 images) for accurate identification.";
};

const identifyWithPlantId = async (filePaths, plantHint = "", location = null) => {
  if (!PLANT_ID_API_KEY) return null;

  const paths = Array.isArray(filePaths) && filePaths.length ? filePaths : [filePaths];
  const images = paths.slice(0, 4).map(readImageBase64);

  const body = {
    images,
    similar_images: true,
  };

  if (location) {
    if (location.latitude && location.longitude) {
      body.latitude = location.latitude;
      body.longitude = location.longitude;
    }
    if (location.datetime) body.datetime = location.datetime;
  }

  const response = await axios.post(
    PLANT_ID_API_URL,
    body,
    {
      headers: {
        "Api-Key": PLANT_ID_API_KEY,
        "Content-Type": "application/json",
      },
      params: {
        details: PLANT_ID_DETAILS.join(","),
        language: "en",
      },
      timeout: PLANT_ID_TIMEOUT_MS,
    }
  );

  return normalizePlantIdResult(response.data, plantHint);
};

const identifyWithLegacyAiService = async (filePath, plantHint = "") => {
  const url = AI_SERVICE_URL;
  if (!url) return null;

  const formData = new FormData();
  const stream = fs.createReadStream(filePath);
  formData.append("image", stream);

  const headers = formData.getHeaders();

  try {
    const response = await axios.post(url, formData, { headers, timeout: 20000 });
    const result = response.data;
    const plant = findKnownPlant(plantHint) || findKnownPlant(result.species);
    return enrichWithTrefle(plant ? { ...plant, ...result, plant_name: plant.species } : { ...result, plant_name: plantHint || result.species });
  } catch (error) {
    console.warn("Legacy AI service unavailable:", getErrorMessage(error));
    return null;
  }
};

const verifyPlantImage = async (filePaths, plantHint = "", location = null) => {
  const paths = (Array.isArray(filePaths) ? filePaths : [filePaths]).filter(Boolean);
  const primaryPath = paths[0];

  try {
    const plantIdResult = await identifyWithPlantId(paths, plantHint, location);
    if (plantIdResult) return enrichWithTrefle(plantIdResult);
  } catch (error) {
    console.warn("Plant.id lookup unavailable, falling back:", getErrorMessage(error));
  }

  const legacyResult = await identifyWithLegacyAiService(primaryPath, plantHint);
  if (legacyResult) return legacyResult;

  return enrichWithTrefle({
    ...getDemoVerification(primaryPath, PLANT_ID_API_KEY ? "Plant.id unavailable; using built-in medicinal plant verification." : "Plant.id API key is not configured; using built-in medicinal plant verification.", plantHint),
    offline: true,
    provider: "Built-in fallback",
    integration_version: PLANT_ID_INTEGRATION_VERSION,
  });
};

module.exports = {
  verifyPlantImage,
};
