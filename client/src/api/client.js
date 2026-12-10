import axios from 'axios';

const baseURL = import.meta.env.VITE_API_URL || '/api';

// The access token lives in memory only (not localStorage) to limit XSS exposure.
// The refresh token is an httpOnly cookie the browser sends to /api/auth/* automatically.
let accessToken = null;
let sessionExpiredHandler = () => {};

export function setAccessToken(token) {
  accessToken = token;
}

export function onSessionExpired(handler) {
  sessionExpiredHandler = handler;
}

const api = axios.create({ baseURL, withCredentials: true });

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

// Concurrent 401s share one refresh request.
let refreshPromise = null;
export function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = axios
      .post(`${baseURL}/auth/refresh`, null, { withCredentials: true })
      .then((res) => {
        setAccessToken(res.data.data.accessToken);
        return res.data.data;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    const isAuthCall = original?.url?.startsWith('/auth/');
    if (error.response?.status === 401 && original && !original._retry && !isAuthCall) {
      original._retry = true;
      try {
        await refreshSession();
        return api(original);
      } catch {
        setAccessToken(null);
        sessionExpiredHandler();
      }
    }
    return Promise.reject(error);
  },
);

export function getErrorMessage(err) {
  return err?.response?.data?.error?.message || err?.message || 'Something went wrong';
}

export function getFieldErrors(err) {
  const details = err?.response?.data?.error?.details;
  if (!Array.isArray(details)) return {};
  return Object.fromEntries(details.filter((d) => d.path).map((d) => [d.path, d.message]));
}

export default api;
