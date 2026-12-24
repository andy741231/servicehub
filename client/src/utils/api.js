import axios from 'axios';
import useAuthStore from '../store/authStore';

const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
});

/**
 * Does the server itself say that nobody is signed in? A 401 is clear. A 400, 403
 * or 404 needs the server's own reason with it: the host has pages with these
 * numbers too, for a site that is stopped or just being replaced.
 */
export const saysNobody = ({ status, data } = {}) => status === 401 || ([400, 403, 404].includes(status) && Boolean(data?.error));

let refreshPromise = null;

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const isLoginRequest = originalRequest.url?.includes('/auth/login');
    // Only attempt a Hub token refresh when a Hub session is believed active —
    // a directory-only saint's 401s must not churn the Hub refresh endpoint.
    // When the Hub opens it doesn't know yet, and asks /auth/me: there may be one
    // if someone signed in here and didn't sign out.
    const { isAuthenticated, wasLoggedIn } = useAuthStore.getState();
    const mayBeActive = isAuthenticated || (wasLoggedIn && originalRequest.url === '/auth/me');
    if (error.response?.status === 401 && !originalRequest._retry && !isLoginRequest && mayBeActive) {
      originalRequest._retry = true;

      // Share a single in-flight refresh so simultaneous 401s don't race and
      // invalidate each other's rotated refresh tokens.
      if (!refreshPromise) {
        refreshPromise = axios.post('/api/auth/refresh', {}, { withCredentials: true, timeout: 5000 })
          .finally(() => {
            refreshPromise = null;
          });
      }

      try {
        await refreshPromise;
        return api(originalRequest);
      } catch (refreshError) {
        // A server that is away says nothing about the person: this request fails
        // like any other, and the next one asks for the refresh again.
        if (isAuthenticated && saysNobody(refreshError.response)) {
          useAuthStore.getState().setState({
            wasLoggedIn: true,
            showLoggedOutMessage: true,
            isAuthenticated: false,
            user: null,
          });
        }
        return Promise.reject(refreshError);
      }
    }
    return Promise.reject(error);
  }
);

export default api;
