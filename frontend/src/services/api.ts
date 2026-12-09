import axios from 'axios';
export const TOKEN_KEY = 'yieldmatrix_token';
// In development, route API calls through Vite's /api proxy so the frontend
// never bypasses the configured backend port (5000 by default).
const api = axios.create({
  baseURL: import.meta.env.DEV ? '/api' : (import.meta.env.VITE_API_URL || '/api'),
  timeout: 15000,
});
api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const requestUrl = error.config?.url ?? '';

    const isPublicAuthenticationRequest =
      /\/ym0[23]\/(?:login|approval-status|forgot-password|reset-password)(?:\?|$)/.test(requestUrl) ||
      /\/auth\/demo-login(?:\?|$)/.test(requestUrl);

    if (
      error.response?.status === 401 &&
      !isPublicAuthenticationRequest
    ) {
      window.dispatchEvent(
        new Event('yieldmatrix:unauthorized')
      );
    }

    return Promise.reject(error);
  }
);
export default api;
