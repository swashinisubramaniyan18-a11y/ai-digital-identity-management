import axios from "axios";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

const api = axios.create({
  baseURL: API_URL,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("accessToken");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let isRefreshing = false;

const noRefreshPaths = [
  "/auth/login",
  "/auth/refresh",
  "/auth/register",
  "/auth/verify-registration",
  "/auth/verify-pin",
  "/auth/verify-otp",
  "/auth/verify-totp",
  "/auth/verify-biometric",
  "/auth/check-status",
];

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;
    const url = original?.url || "";
    const skipRefresh = noRefreshPaths.some((p) => url.startsWith(p));

    if (!original || status !== 401 || skipRefresh || original._retry || isRefreshing) {
      return Promise.reject(error);
    }

    const refreshToken = localStorage.getItem("refreshToken");
    if (!refreshToken) {
      return Promise.reject(error);
    }

    original._retry = true;
    isRefreshing = true;

    try {
      const { data } = await axios.post(`${API_URL}/auth/refresh`, { refreshToken });
      const session = data.data;
      localStorage.setItem("accessToken", session.accessToken);
      localStorage.setItem("refreshToken", session.refreshToken);
      if (session.user) {
        localStorage.setItem("user", JSON.stringify(session.user));
      }
      original.headers.Authorization = `Bearer ${session.accessToken}`;
      return api(original);
    } catch (refreshErr) {
      localStorage.removeItem("accessToken");
      localStorage.removeItem("refreshToken");
      localStorage.removeItem("user");
      window.location.href = "/login";
      return Promise.reject(refreshErr);
    } finally {
      isRefreshing = false;
    }
  }
);

export default api;
