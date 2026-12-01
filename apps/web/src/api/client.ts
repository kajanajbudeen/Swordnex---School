import axios from 'axios';

export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api/v1';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('swordnex_token');
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error),
);

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && !original?._retry && !original?.url?.includes('/auth/login')) {
      const refreshToken = localStorage.getItem('swordnex_refresh_token');
      if (refreshToken) {
        original._retry = true;
        try {
          const res = await axios.post(`${API_BASE_URL}/auth/refresh`, { refreshToken });
          const nextAccess = res.data?.data?.accessToken;
          const nextRefresh = res.data?.data?.refreshToken;
          if (nextAccess) {
            localStorage.setItem('swordnex_token', nextAccess);
            if (nextRefresh) localStorage.setItem('swordnex_refresh_token', nextRefresh);
            original.headers.Authorization = `Bearer ${nextAccess}`;
            return apiClient(original);
          }
        } catch {
          localStorage.removeItem('swordnex_token');
          localStorage.removeItem('swordnex_refresh_token');
          localStorage.removeItem('swordnex_user');
        }
      }
    }
    return Promise.reject(error);
  },
);
