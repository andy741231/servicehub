/**
 * What the editor works on: a page, or the header and footer of the site. They
 * are edited, saved and published in the same way (WebEditor). Where the two
 * differ is here:
 *
 *   slug          the page it is kept with: the header and footer are with the home page
 *   sectionsOf    what is edited of a page as the server sends it
 *   toSave        those sections as they are sent back
 *   textOf        … and as text, to see whether two are the same
 *   revisionOf    which version of it a page from the server has
 *   startedFrom   that, as the server is told with a save
 *   stateOf       do visitors see it as it is saved?
 *   publishTo     where Publish goes
 *   words         what it is called (saving.js)
 *   differences   which sections of one version the other doesn't have like this
 *   Look, width   a version of it as a picture, and how wide that is laid out
 */
import { pageText } from 'shared/webPage.js';
import SiteSections from '../../../site/SiteSections';
import { SiteFooter, SiteHeader } from '../../../site/SiteChrome';
import { chromeOf, partsOf } from '../chromeSections';
import { PAGE_WORDS, contentToSend, differentSections } from '../saving';
import { DEFAULT_SECTION } from './editorUtils';

export const pageSubject = (slug) => ({
  slug,
  sectionsOf: ({ sections, blocks }) => {
    if (sections?.length) return sections;
    // Older pages have their blocks without sections.
    return blocks?.length ? [{ ...DEFAULT_SECTION, id: 'legacy', order: 0, blocks }] : [];
  },
  toSave: (sections) => ({ sections: contentToSend(sections) }),
  textOf: pageText,
  revisionOf: (page) => page.revision || null,
  startedFrom: (revision) => ({ revision: revision || undefined }),
  stateOf: ({ isPublished, hasPublishedSnapshot, hasUnpublishedChanges }) => ({ isPublished, hasPublishedSnapshot, hasUnpublishedChanges }),
  publishTo: `/web/${slug}/publish`,
  words: PAGE_WORDS,
  differences: differentSections,
  width: 1200,
  Look: ({ sections }) => (sections.length
    ? <SiteSections pageData={{ sections }} />
    : <p className="py-32 text-center text-muted">This page has no content yet.</p>),
});

/** The header and the footer, as two sections (chromeSections.js). */
export const HEADER_FOOTER = {
  slug: 'home',
  sectionsOf: partsOf,
  toSave: chromeOf,
  textOf: (parts) => JSON.stringify(chromeOf(parts)),
  revisionOf: (page) => page.headerFooterRevision || null,
  startedFrom: (revision) => ({ headerFooterRevision: revision || undefined }),
  stateOf: ({ headerFooterLive: live }) => ({ isPublished: true, hasPublishedSnapshot: true, hasUnpublishedChanges: live === undefined ? undefined : !live }),
  publishTo: '/web/home/publish-header-footer',
  words: { this: 'the header and footer', either: 'the header or footer', the: 'the header and footer', it: 'they', them: 'them', is: 'are' },
  differences: (parts, other) => parts.map((part, i) => (JSON.stringify(part) === JSON.stringify(other[i]) ? -1 : i)).filter((i) => i >= 0),
  width: 900,
  Look: ({ sections, site }) => {
    const pageData = { ...site, ...chromeOf(sections) };
    return (
      <>
        <SiteHeader pageData={pageData} currentPath="/" sticky={false} />
        <div className="h-24 bg-[hsl(var(--editor-desk))]" />
        <SiteFooter pageData={pageData} />
      </>
    );
  },
};
