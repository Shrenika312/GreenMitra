const assert = require("node:assert/strict");
const { test } = require("node:test");

const providerEnv = ["PLANT_ID_API_KEY", "PLANTID_API_KEY", "AI_SERVICE_URL"];
const originalEnv = Object.fromEntries(
  providerEnv.map((key) => [key, process.env[key]])
);
providerEnv.forEach((key) => delete process.env[key]);

const servicePath = require.resolve("../services/aiServiceClient");
delete require.cache[servicePath];
const {
  verifyPlantImage,
  getPlantIdFailureMessage,
  normalizePlantIdResult,
  getKnownPlantInfo,
  createPlantIdRequestBody,
} = require("../services/aiServiceClient");

providerEnv.forEach((key) => {
  if (originalEnv[key] === undefined) delete process.env[key];
  else process.env[key] = originalEnv[key];
});

test("does not infer a plant from the filename when no recognition provider is configured", async () => {
  await assert.rejects(
    verifyPlantImage(["/tmp/neem.jpg"], "neem"),
    (error) => {
      assert.equal(error.status, 503);
      assert.match(error.message, /PLANT_ID_API_KEY/);
      return true;
    }
  );
});

test("provides safe, actionable guidance when Plant.id rejects the API key", () => {
  const message = getPlantIdFailureMessage({
    response: { status: 401 },
  });
  assert.match(message, /rejected the API key/);
  assert.doesNotMatch(message, /secret|key=.*\w+/i);
});

test("distinguishes Plant.id quota errors from rate limits", () => {
  assert.match(getPlantIdFailureMessage({ response: { status: 402 } }), /credits|billing/i);
  assert.match(getPlantIdFailureMessage({ response: { status: 429 } }), /rate limit|Wait/i);
});

test("includes a bounded provider validation detail for HTTP 400 errors", () => {
  const message = getPlantIdFailureMessage({
    response: {
      status: 400,
      data: { detail: [{ loc: ["query", "details"], msg: "Unsupported detail field" }] },
    },
  });
  assert.match(message, /Unsupported detail field/);
  assert.doesNotMatch(message, /[\r\n\t]/);
});

test("marks a low-confidence Plant.id suggestion as uncertain", () => {
  const result = normalizePlantIdResult({
    result: {
      classification: {
        suggestions: [{
          name: "Carex oshimensis",
          probability: 0.3681,
          details: {
            common_names: ["Japanese sedge"],
            taxonomy: { family: "Cyperaceae" },
          },
        }],
      },
    },
  });

  assert.equal(result.plant_name, "Japanese sedge");
  assert.equal(result.confidence, 36.81);
  assert.equal(result.identification_status, "uncertain");
  assert.equal(result.raw_scores[0].medicinal_uses, null);
});

test("marks a moderate-confidence Plant.id result as a possible match", () => {
  const result = normalizePlantIdResult({
    result: {
      classification: {
        suggestions: [{
          name: "Cymbopogon citratus",
          probability: 0.72,
          details: { common_names: ["Lemongrass"] },
        }],
      },
    },
  });

  assert.equal(result.identification_status, "possible_match");
  assert.match(result.raw_scores[0].medicinal_uses, /digestion/);
});

test("provides known plant reference information for a user hint", () => {
  const result = getKnownPlantInfo("lemongrass");

  assert.equal(result.plant_name, "Lemongrass");
  assert.equal(result.scientific_name, "Cymbopogon citratus");
  assert.match(result.medicinal_uses, /digestion/);
});

test("omits the browser datetime from Plant.id requests", () => {
  const body = createPlantIdRequestBody(["encoded-image"], {
    latitude: "12.34",
    longitude: "56.78",
    datetime: "2026-11-29T07:29:31.236Z",
  });

  assert.deepEqual(body, {
    images: ["encoded-image"],
    similar_images: true,
    latitude: 12.34,
    longitude: 56.78,
  });
});

test("omits invalid or out-of-range coordinates from Plant.id requests", () => {
  const body = createPlantIdRequestBody(["encoded-image"], {
    latitude: "16.702997",
    longitude: "not-a-number",
  });

  assert.deepEqual(body, {
    images: ["encoded-image"],
    similar_images: true,
  });
});
