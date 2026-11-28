const isBlank = (value) => value === undefined || value === null || String(value).trim() === "";

const required = (body, fields) => {
  const missing = fields.filter((field) => isBlank(body[field]));
  return missing.length ? `${missing.join(", ")} required` : null;
};

const toPositiveNumber = (value, fallback = 0) => {
  if (value === undefined || value === null || value === "") return fallback;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : NaN;
};

const toNonNegativeInt = (value, fallback = 0) => {
  if (value === undefined || value === null || value === "") return fallback;
  const numeric = Number(value);
  return Number.isInteger(numeric) && numeric >= 0 ? numeric : NaN;
};

module.exports = {
  isBlank,
  required,
  toPositiveNumber,
  toNonNegativeInt,
};
