import { describe, expect, it } from 'vitest';
import { pageState } from './pageState';

const LIVE = { saveStatus: 'clean', isPublished: true, hasPublishedSnapshot: true, hasUnpublishedChanges: false };
const text = (over) => pageState({ ...LIVE, ...over }).text;

describe('pageState: are your edits safe, and do visitors see them?', () => {
  it('a page visitors see as it is here has nothing to publish', () => {
    expect(pageState(LIVE)).toMatchObject({ text: 'Live', tone: 'live', canPublish: false });
    expect(pageState({ ...LIVE, saveStatus: 'saved' })).toMatchObject({ text: 'Live', canPublish: false });
  });
  it('from the first change on it is being saved, and then it says that visitors don’t see it yet', () => {
    expect(['dirty', 'saving'].map((saveStatus) => text({ saveStatus, hasUnpublishedChanges: true }))).toEqual(['Saving…', 'Saving…']);
    const saved = pageState({ ...LIVE, saveStatus: 'saved', hasUnpublishedChanges: true, lastSavedAt: new Date(2026, 11, 24, 10, 42) });
    expect(saved).toMatchObject({ text: 'Saved · not live yet', tone: 'saved', canPublish: true });
    expect(saved.hint).toMatch(/save by themselves, last at .*42.*\. Visitors see them once you publish\./);
  });
  it('a page that isn’t published, or no longer, is a draft', () => {
    expect(pageState({ ...LIVE, isPublished: false, hasPublishedSnapshot: false })).toMatchObject({ text: 'Saved as draft', canPublish: true });
    expect(pageState({ ...LIVE, isPublished: false })).toMatchObject({ text: 'Saved as draft', canPublish: true });
  });
  it('what couldn’t be saved goes before everything else', () => {
    expect(pageState({ ...LIVE, saveStatus: 'error', hasUnpublishedChanges: true })).toMatchObject({ text: 'Not saved', tone: 'error', canPublish: true });
  });
  it('the demo is live once you published there', () => {
    expect(text({ demo: true, isPublished: false, hasPublishedSnapshot: false })).toBe('Saved as draft');
    expect(text({ demo: true, isPublished: false })).toBe('Live in demo');
  });
});
