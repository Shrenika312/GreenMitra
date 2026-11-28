const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:5000/api";

const unwrapResponse = async (response) => {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.message || "Request failed");
  }
  return payload.data || payload;
};

export const identifyPlant = async (formData) => {
  const response = await fetch(`${API_BASE}/ai/verify`, {
    method: "POST",
    body: formData,
  });
  return unwrapResponse(response);
};
