import { create } from 'zustand';
import api from '../../../utils/api';
import whoIsSignedIn from '../../../utils/whoIsSignedIn';

// Directory session state is separate from the Hub authStore: saints sign in
// with their own cookie and never get a Hub session. `session` is
// `undefined` while unknown, `null` when signed out, or the session object.
const useDirectoryStore = create((set, get) => ({
  // ── Saint-facing session ──
  session: undefined,
  unreachable: false, // the server couldn't be asked: the loading screen says so

  // Only the server's own word signs someone out, as in the Hub authStore.
  checkSession: async () => {
    set({ unreachable: false });
    const session = await whoIsSignedIn('/directory/auth/me', 'member');
    // Asking can take a while: who signed in meanwhile stays signed in.
    if (get().session === undefined) set({ session, unreachable: session === undefined });
    return get().session;
  },

  setSession: (session) => set({ session }),

  logout: async () => {
    try {
      await api.post('/directory/auth/logout');
    } catch { /* cookie clearing is best-effort */ }
    set({ session: null, meta: null });
  },

  // ── Metadata cache ──
  // Caches /directory/meta (districts, statuses, roles + the requester's
  // directory role/district/memberId) so every page doesn't refetch it.
  meta: null,
  metaLoading: false,
  metaError: null,

  loadMeta: async (force = false) => {
    const { meta, metaLoading } = get();
    if (metaLoading || (meta && !force)) return;
    set({ metaLoading: true, metaError: null });
    try {
      const res = await api.get('/directory/meta');
      set({ meta: res.data, metaLoading: false });
    } catch (error) {
      set({ metaLoading: false, metaError: error.response?.data?.error || 'Failed to load directory metadata' });
    }
  },
}));

export default useDirectoryStore;
