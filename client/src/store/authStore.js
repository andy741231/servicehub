import { create } from 'zustand';
import api from '../utils/api';
import whoIsSignedIn from '../utils/whoIsSignedIn';
import useThemeStore from './themeStore';
import useDirectoryStore from '../pages/directory/store/directoryStore';

// Load persisted state from localStorage
const loadPersistedState = () => {
  try {
    const saved = localStorage.getItem('auth-storage');
    if (saved) {
      return JSON.parse(saved);
    }
  } catch (e) {
    console.error('Failed to load auth state:', e);
  }
  return { wasLoggedIn: false, showLoggedOutMessage: false };
};

// Save state to localStorage
const savePersistedState = (state) => {
  try {
    const toSave = { wasLoggedIn: state.wasLoggedIn, showLoggedOutMessage: state.showLoggedOutMessage };
    localStorage.setItem('auth-storage', JSON.stringify(toSave));
  } catch (e) {
    console.error('Failed to save auth state:', e);
  }
};

const persistedState = loadPersistedState();

const useAuthStore = create((set, get) => ({
  user: null,
  isAuthenticated: false,
  isLoading: true, // until the server has said who is signed in
  unreachable: false, // it couldn't be asked: the loading screen says so
  wasLoggedIn: persistedState.wasLoggedIn || false,
  showLoggedOutMessage: persistedState.showLoggedOutMessage || false,

  // Only the server's own word signs someone out, not a server that is away.
  checkAuth: async () => {
    set({ unreachable: false });
    const answer = await whoIsSignedIn('/auth/me', 'user');
    if (answer === undefined) {
      set({ unreachable: true });
    } else if (answer) {
      set({ user: answer.user, isAuthenticated: true, isLoading: false, wasLoggedIn: true, showLoggedOutMessage: false });
      savePersistedState(get());
      // Apply the user's saved theme preference (per-user, from DB).
      useThemeStore.getState().applyUserTheme(answer.user.preferences);
    } else {
      set({ user: null, isAuthenticated: false, isLoading: false, showLoggedOutMessage: get().wasLoggedIn || get().showLoggedOutMessage });
      savePersistedState(get());
    }
  },
  
  login: async (username, password, rememberMe = false) => {
    const res = await api.post('/auth/login', { username, password, rememberMe });
    set({ user: res.data.user, isAuthenticated: true, wasLoggedIn: true, showLoggedOutMessage: false });
    savePersistedState(get());
    // Apply the user's saved theme preference (per-user, from DB).
    useThemeStore.getState().applyUserTheme(res.data.user.preferences);
  },

  logout: async () => {
    try {
      await api.post('/auth/logout');
    } catch (error) {
      // Server may reject an expired access token; still clear local state.
    }
    // A Hub user may also hold a directory session — clear both so stale
    // role/district data never leaks into the next sign-in.
    useDirectoryStore.getState().logout();
    // wasLoggedIn: false, so that opening the Hub again doesn't renew the sign-in
    // (utils/api.js), also when the server couldn't be told.
    set({ user: null, isAuthenticated: false, wasLoggedIn: false, showLoggedOutMessage: true });
    savePersistedState(get());
  },

  
  dismissLoggedOutMessage: () => {
    set({ showLoggedOutMessage: false, wasLoggedIn: false });
    savePersistedState(get());
  },
  
  // Helper method to set state from outside (used by API interceptor)
  setState: (newState) => {
    set(newState);
    savePersistedState(get());
  },
}));

// Listen for storage events to sync state across tabs
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === 'auth-storage' && e.newValue) {
      try {
        const newState = JSON.parse(e.newValue);
        useAuthStore.setState({
          wasLoggedIn: newState.wasLoggedIn,
          showLoggedOutMessage: newState.showLoggedOutMessage
        });
      } catch (err) {
        console.error('Failed to parse auth state from storage event:', err);
      }
    }
  });
}

export default useAuthStore;
