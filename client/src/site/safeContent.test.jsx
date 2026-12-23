/**
 * Page content is typed by editors and stored as it was typed. Whatever it
 * says, it must never run code for the visitor or for another editor.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { BLOCK_TYPES, makeDefaultBlockContent } from '../pages/web/editor/editorUtils';
import { ChromeDataContext, NavBlock } from './ChromeBlocks.jsx';
import { DesktopMenu, MobileMenu } from './SiteMenu.jsx';
import SiteBlock from './SiteBlock.jsx';
import { SiteFooter, SiteHeader } from './SiteChrome.jsx';
import TableCellModal from './TableCellModal.jsx';
import { isSafeUrl } from './siteRichText';

window.ResizeObserver ??= class { observe() {} disconnect() {} unobserve() {} };
window.IntersectionObserver ??= class { observe() {} disconnect() {} unobserve() {} };
window.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
afterEach(cleanup);

const BAD = ['javascript:alert(1)', ' JavaScript:alert(1)', 'java\nscript:alert(1)', '\u0001javascript:alert(1)', 'data:text/html,<script>alert(1)</script>', 'vbscript:x'];
const RUNS = /^[\u0000-\u0020]*(j\s*a\s*v\s*a\s*s\s*c\s*r\s*i\s*p\s*t|v\s*b\s*s\s*c\s*r\s*i\s*p\s*t|data)\s*:/i;
/** Every link or frame in the page whose address would run code. */
const dangerous = (root) => [...root.querySelectorAll('*')].flatMap((el) => [...el.attributes]
  .filter((a) => (/^(href|xlink:href|action|formaction)$/i.test(a.name) || (a.name === 'src' && el.matches('iframe, embed, script'))) && RUNS.test(a.value))
  .concat([...el.attributes].filter((a) => /^on/i.test(a.name)))
  .map((a) => `<${el.localName} ${a.name}="${a.value}">`));

/** A block with a bad address in every place an address can be. */
const LINKS = (bad) => ({
  link: bad, url: bad, href: bad, buttonText: 'Go', buttonLink: bad, button2Text: 'Go', button2Link: bad,
  embedUrl: bad, videoUrl: bad, videoFile: bad, allowDownload: true,
});
const LISTS = ['items', 'links', 'slides', 'cards', 'ctas', 'images', 'layers'];
const withBadLinks = (content, bad) => {
  const out = { ...content, ...LINKS(bad) };
  LISTS.forEach((key) => {
    const list = Array.isArray(content[key]) && content[key].length ? content[key] : [{ label: 'Link', text: 'Link', title: 'Link' }];
    out[key] = list.map((item) => (item && typeof item === 'object' ? { text: 'Link', ...item, ...LINKS(bad), linkMode: 'whole' } : bad));
  });
  return out;
};

describe('addresses typed into a page', () => {
  it('never become a link or frame that runs code, in any block', () => {
    const found = [];
    for (const { id: type } of BLOCK_TYPES) {
      for (const bad of BAD) {
        const content = withBadLinks(makeDefaultBlockContent(type), bad);
        if (type === 'embed') content.code = `<iframe src="${bad}"></iframe>`;
        const { container, unmount } = render(<SiteBlock block={{ id: 'b', type, content, style: {} }} />);
        dangerous(container).forEach((hit) => found.push(`${type}: ${hit}`));
        unmount();
      }
    }
    expect([...new Set(found)]).toEqual([]);
  });

  it('are kept as they are when they are ordinary', () => {
    for (const good of ['/about', 'about', '#top', '/events?time=10:30#list', 'events?time=10:30', 'https://example.org/a?b=c', 'http://example.org', 'mailto:a@b.org', 'tel:+12815550100', 'sms:+12815550100', 'webcal://example.org/a.ics']) {
      expect(isSafeUrl(good)).toBe(good);
      const { container, unmount } = render(<SiteBlock block={{ id: 'b', type: 'button', content: { buttonText: 'Go', buttonLink: good }, style: {} }} />);
      expect(container.querySelector('a').getAttribute('href')).toBe(good);
      unmount();
    }
    BAD.forEach((bad) => expect(isSafeUrl(bad)).toBe(''));
  });

  it('leave a map of the address when the pasted map link is not a web address', () => {
    const src = (content) => {
      const { container, unmount } = render(<SiteBlock block={{ id: 'b', type: 'map', content, style: {} }} />);
      const value = container.querySelector('iframe')?.getAttribute('src');
      unmount();
      return value;
    };
    expect(src({ address: '1 Main St', embedUrl: 'javascript:alert(1)' })).toMatch(/^https:\/\/www\.google\.com\/maps\?q=1%20Main%20St/);
    expect(src({ address: '1 Main St', embedUrl: ' https://www.google.com/maps/embed?pb=1 ' })).toBe('https://www.google.com/maps/embed?pb=1');
  });
});

describe('the header, menu and footer', () => {
  const bad = 'javascript:alert(1)';
  const link = { id: 'l', label: 'Link', href: bad };
  const promo = { title: 'Promo', buttonText: 'Go', href: bad };
  const nav = [
    { id: 'a', label: 'Plain', href: bad },
    { id: 'b', label: 'Drop', href: bad, display: 'flyout', children: [{ ...link, children: [link] }] },
    { id: 'c', label: 'Mega', href: bad, display: 'mega', mega: { columns: [{ heading: link, links: [link] }, { type: 'promo', promo }] } },
    { id: 'd', label: 'Tabs', href: bad, display: 'tabs', tabs: [{ ...link, id: 't', columns: [{ heading: link, links: [link] }] }] },
  ];
  const styles = { backgroundColor: '#ffffff', textColor: '#000000' };

  it('have no link that runs code', () => {
    const legacy = { title: 'Site', nav, header: { styles, logo: { text: 'Site' }, cta: { text: 'Go', href: bad } }, footer: { styles, sections: [] } };
    const footers = [legacy, { ...legacy, footer: { styles, sections: [{ type: 'links', links: [link] }] } }];
    const { container } = render(<><SiteHeader pageData={legacy} />{footers.map((data, i) => <SiteFooter key={i} pageData={data} />)}</>);
    container.querySelectorAll('button').forEach((button) => button.click());
    expect(dangerous(container.ownerDocument.body)).toEqual([]);
  });

  it('keep every ordinary menu link', () => {
    const swap = (value) => JSON.parse(JSON.stringify(value).replaceAll(bad, '/visit'));
    const { container } = render(
      <ChromeDataContext.Provider value={{ nav: swap(nav), title: 'Site', currentPath: '/' }}>
        <NavBlock c={{ logo: { text: 'Site' }, ctas: [{ text: 'Go', href: '/give' }] }} />
      </ChromeDataContext.Provider>,
    );
    expect(container.querySelectorAll('a[href="/visit"]').length).toBeGreaterThan(5);
    expect(container.querySelector('a.hf-cta').getAttribute('href')).toBe('/give');
  });

  it('shows the copyright line with its formatting, without the code', () => {
    const copyright = '&copy; 2026 <strong>Our church</strong> <a href="/privacy">Privacy</a> <a href="javascript:alert(1)">x</a><img src="x" onerror="alert(1)"><script>alert(1)</script>';
    const { container } = render(<SiteFooter pageData={{ title: 'Site', footer: { copyright } }} />);
    const line = container.querySelector('.public-footer-bottom');
    expect(line.textContent).toContain('© 2026 Our church Privacy');
    expect(line.querySelector('strong')).toBeTruthy();
    expect(line.querySelector('a[href="/privacy"]')).toBeTruthy();
    expect(line.querySelector('script')).toBeNull();
    expect(dangerous(line)).toEqual([]);
  });
});

describe('the table cell editor', () => {
  it('opens a stored cell without running what is in it', () => {
    const cell = '<p onclick="alert(1)">Hello <b>there</b></p><img src="x" onerror="alert(1)"><table><tbody><tr><td>In</td></tr></tbody></table>';
    render(<TableCellModal initialHtml={cell} row={0} col={0} onApply={vi.fn()} onCancel={vi.fn()} />);
    const editor = document.querySelector('.rcmi-cell-draft');
    expect(dangerous(editor)).toEqual([]);
    expect(editor.textContent).toContain('Hello there');
    expect(editor.querySelector('b')).toBeTruthy();
    expect(editor.querySelector('table td').textContent).toBe('In');
  });
});

// The menu can also be drawn on its own (the editor's previews).
describe('menus drawn directly', () => {
  it('open and close with safe links', () => {
    const nav = [{ id: 'a', label: 'About', href: '/about' }];
    const { container } = render(<><DesktopMenu nav={nav} isActive={() => false} /><MobileMenu nav={nav} isActive={() => false} /></>);
    expect(container.querySelectorAll('a[href="/about"]').length).toBe(2);
  });
});
