import { AlertCircle } from 'lucide-react';

/**
 * Full-screen loading state shown during the initial auth check.
 * Replaces the old bare `<div>Loading...</div>` that flashed in the
 * top-left corner. Centred, branded, and respects the active theme.
 *
 * @param {string} label - optional message under the spinner
 * @param {boolean} unreachable - the server doesn't answer: says so, in the same place
 * @param {Function} onRetry - what "Try again" does then
 */
export default function LoadingScreen({ label = 'Loading', unreachable = false, onRetry }) {
  if (unreachable) {
    return (
      <div role="status" aria-live="polite" className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-background px-4 text-center">
        <AlertCircle className="mb-3 h-12 w-12 text-danger" aria-hidden="true" />
        <h1 className="text-lg font-semibold text-text-base">Service Hub can’t be reached</h1>
        <p className="mt-1 text-sm text-muted">Check your connection and try again.</p>
        <button type="button" onClick={onRetry} className="btn-primary mt-4 min-h-[44px]">Try again</button>
      </div>
    );
  }
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-center gap-5 bg-background animate-page-in"
    >
      {/* Branded ring spinner */}
      <div className="relative h-12 w-12">
        <div className="absolute inset-0 rounded-full border-2 border-primary/15" />
        <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-primary animate-spin" />
      </div>

      {/* Wordmark + label */}
      <div className="flex flex-col items-center gap-1">
        <span className="text-lg font-bold text-primary">Service Hub</span>
        <span className="text-sm text-muted text-body loading-dots">{label}</span>
      </div>

      <span className="sr-only">{label}…</span>
    </div>
  );
}
