import { useMemo, useSyncExternalStore } from 'react';

/** Whether a media query is true now; follows the window. */
export function useMedia(query) {
  const media = useMemo(() => window.matchMedia(query), [query]);
  return useSyncExternalStore((onChange) => {
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, () => media.matches);
}
