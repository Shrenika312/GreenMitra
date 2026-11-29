const BASE_URL = "/api";

export const API = {
  login: `${BASE_URL}/auth/login`,
  register: `${BASE_URL}/auth/register`,
  plants: `${BASE_URL}/plants`,
  orders: `${BASE_URL}/orders`,
  trace: `${BASE_URL}/trace`,
  aiVerify: `${BASE_URL}/ai/verify`,
};

export { BASE_URL };