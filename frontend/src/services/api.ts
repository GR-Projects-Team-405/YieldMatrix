import axios from 'axios';
export const TOKEN_KEY = 'yieldmatrix_token';
const api = axios.create({
  // In development, keep auth and all feature requests on the same Vite proxy as the backend.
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
