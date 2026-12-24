/**
 * How the page stands, said right beside Publish: are your edits safe, and do
 * visitors see them? Edits save by themselves (WebEditor); Publish is the only
 * step there is to take.
 *
 * → { text, tone: 'saving' | 'error' | 'live' | 'saved', hint, canPublish }
 */
import { PAGE_WORDS } from '../saving';

const timeOf = (date) => date?.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export function pageState({ demo = false, saveStatus, lastSavedAt, isPublished, hasPublishedSnapshot, hasUnpublishedChanges, words = PAGE_WORDS }) {
  const live = demo ? hasPublishedSnapshot : isPublished;
  const canPublish = !live || !!hasUnpublishedChanges;
  if (saveStatus === 'error') return { text: 'Not saved', tone: 'error', hint: 'Your latest edits aren’t saved. What to do is said at the bottom.', canPublish };
  // From the first change on, not only while it is under way: it can't be stopped or forgotten.
  if (saveStatus === 'dirty' || saveStatus === 'saving') return { text: 'Saving…', tone: 'saving', hint: 'Your edits save by themselves', canPublish };
  if (!canPublish) return { text: demo ? 'Live in demo' : 'Live', tone: 'live', hint: `Visitors see ${words.the} as ${words.it} ${words.is} here`, canPublish };
  const at = timeOf(lastSavedAt);
  return {
    text: live ? 'Saved · not live yet' : 'Saved as draft',
    tone: 'saved',
    hint: `Your edits save by themselves${at ? `, last at ${at}` : ''}. ${live ? 'Visitors see them once you publish.' : 'Visitors see the page once you publish it.'}`,
    canPublish,
  };
}
