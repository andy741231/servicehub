import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';
import { DesktopMenu, MobileMenu } from './SiteMenu.jsx';
import { ChromeDataContext, NavBlock } from './ChromeBlocks.jsx';

const inactive = () => false;
/** Hover opens after a short delay. */
const hover = (el) => { fireEvent.mouseEnter(el); act(() => vi.advanceTimersByTime(160)); };
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('DesktopMenu legacy parity', () => {
  it('renders legacy links and dropdowns with the established classes', () => {
    const nav = [
      { label: 'Home', href: '/', children: [] },
      { label: 'About', href: '/about', children: [{ label: 'Team', href: '/team' }] },
    ];
    const { container } = render(<DesktopMenu nav={nav} isActive={inactive} />);
    expect(screen.getByRole('link', { name: 'Home' })).toHaveClass('public-nav-link');
    expect(screen.getByRole('button', { name: /About/ })).toHaveClass('public-nav-link');
    expect(container.querySelector('nav .group')).toBeTruthy();
    expect(container.querySelector('.hf-dd-panel')).toBeTruthy();
    expect(container.querySelector('.hf-dd-link')).toHaveTextContent('Team');
  });


  it('pins a hovered panel on first click, closes on second, and Escape wins while hovered', () => {
    const nav = [{ id: 'about', label: 'About', href: '/about', display: 'flyout', children: [{ id: 'team', label: 'Team', href: '/team' }] }];
    const { container } = render(<DesktopMenu nav={nav} isActive={inactive} />);
    const item = container.querySelector('[data-menu-item]');
    const button = screen.getByRole('button', { name: /About/ });

    hover(item);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(button, { key: 'Escape' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    hover(item);
    expect(button).toHaveAttribute('aria-expanded', 'false');

    fireEvent.mouseLeave(item);
    hover(item);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(button);
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'false');
  });

  it('adds a linked parent landing link only for stored custom panels', () => {
    const nav = [{ id: 'about', label: 'About', href: '/about', display: 'flyout', children: [{ id: 'team', label: 'Team', href: '/team' }] }];
    render(<DesktopMenu nav={nav} isActive={inactive} />);
    fireEvent.click(screen.getByRole('button', { name: /About/ }));
    expect(screen.getByRole('link', { name: 'View About' })).toHaveAttribute('href', '/about');
  });

  it('opens with ArrowDown and closes with Escape using data-menu-open', () => {
    const nav = [{ label: 'About', href: '/about', children: [{ label: 'Team', href: '/team' }] }];
    const { container } = render(<DesktopMenu nav={nav} isActive={inactive} />);
    const button = screen.getByRole('button', { name: /About/ });
    fireEvent.keyDown(button, { key: 'ArrowDown' });
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(container.querySelector('[data-menu-open]')).toBeTruthy();
    fireEvent.keyDown(button, { key: 'Escape' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(container.querySelector('[data-menu-open]')).toBeNull();
  });
});

describe('DesktopMenu hover and focus', () => {
  const nav = ['About', 'Explore'].map((label) => ({ id: label, label, href: `/${label}`, display: 'flyout', children: [{ id: `${label}-1`, label: `${label} page`, href: `/${label}/1` }] }));
  const setup = () => {
    const { container } = render(<DesktopMenu nav={nav} isActive={inactive} />);
    const [about, explore] = container.querySelectorAll('[data-menu-item]');
    return { about, explore, aboutButton: screen.getByRole('button', { name: /About/ }), exploreButton: screen.getByRole('button', { name: /Explore/ }) };
  };

  it('opens on hover again after tabbing out of the menu', () => {
    const { about, aboutButton } = setup();
    aboutButton.focus();
    fireEvent.keyDown(aboutButton, { key: 'Enter' });
    expect(aboutButton).toHaveAttribute('aria-expanded', 'true');
    fireEvent.blur(aboutButton, { relatedTarget: document.body });
    expect(aboutButton).toHaveAttribute('aria-expanded', 'false');
    hover(about);
    expect(aboutButton).toHaveAttribute('aria-expanded', 'true');
  });

  it('closes a hovered panel when the pointer leaves, even with focus on another item', () => {
    const { explore, aboutButton, exploreButton } = setup();
    aboutButton.focus();
    hover(explore);
    expect(exploreButton).toHaveAttribute('aria-expanded', 'true');
    fireEvent.mouseLeave(explore);
    act(() => vi.advanceTimersByTime(200));
    expect(exploreButton).toHaveAttribute('aria-expanded', 'false');
    // Focus inside the hovered panel still keeps it open.
    hover(explore);
    screen.getByRole('link', { name: 'Explore page' }).focus();
    fireEvent.mouseLeave(explore);
    act(() => vi.advanceTimersByTime(200));
    expect(exploreButton).toHaveAttribute('aria-expanded', 'true');
  });

  it('ignores a pointer that only crosses an item', () => {
    const { about, explore, aboutButton, exploreButton } = setup();
    fireEvent.mouseEnter(about);
    act(() => vi.advanceTimersByTime(60));
    fireEvent.mouseLeave(about);
    fireEvent.mouseEnter(explore);
    act(() => vi.advanceTimersByTime(60));
    fireEvent.mouseLeave(explore);
    act(() => vi.advanceTimersByTime(500));
    expect(aboutButton).toHaveAttribute('aria-expanded', 'false');
    expect(exploreButton).toHaveAttribute('aria-expanded', 'false');
  });

  it('Enter opens and closes, and hovering afterwards still opens', () => {
    const { about, aboutButton } = setup();
    aboutButton.focus();
    fireEvent.keyDown(aboutButton, { key: 'Enter' });
    expect(aboutButton).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(aboutButton, { key: 'Enter' });
    expect(aboutButton).toHaveAttribute('aria-expanded', 'false');
    hover(about);
    expect(aboutButton).toHaveAttribute('aria-expanded', 'true');
  });

  it('arrow keys move along the bar, into the panel and back, and closing follows focus', () => {
    const { aboutButton, exploreButton } = setup();
    aboutButton.focus();
    fireEvent.keyDown(aboutButton, { key: 'ArrowDown' });
    const view = screen.getByRole('link', { name: 'View About' });
    expect(view).toHaveFocus();
    fireEvent.keyDown(view, { key: 'ArrowDown' });
    expect(screen.getByRole('link', { name: 'About page' })).toHaveFocus();
    fireEvent.keyDown(document.activeElement, { key: 'ArrowUp' });
    fireEvent.keyDown(document.activeElement, { key: 'ArrowUp' });
    expect(aboutButton).toHaveFocus();
    fireEvent.keyDown(aboutButton, { key: 'ArrowRight' });
    expect(exploreButton).toHaveFocus();
    expect(aboutButton).toHaveAttribute('aria-expanded', 'false');
  });

  it('stays open when a press lands on blank panel space, and Escape still closes it', () => {
    const { about, aboutButton } = setup();
    aboutButton.focus();
    fireEvent.click(aboutButton);
    fireEvent.pointerDown(about.querySelector('.hf-dd-panel'));
    fireEvent.blur(aboutButton, { relatedTarget: null });
    expect(aboutButton).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(aboutButton).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('icons', () => {
  const nav = [{ id: 'give', label: 'Give', href: '/give', icon: 'gift', display: 'link', children: [] }];
  it('sit on the same line as the label in the bar and the drawer', () => {
    const bar = render(<DesktopMenu nav={nav} isActive={inactive} />);
    expect(screen.getByRole('link', { name: 'Give' })).toHaveClass('flex', 'items-center');
    bar.unmount();
    render(<MobileMenu nav={nav} isActive={inactive} />);
    expect(screen.getByRole('link', { name: 'Give' })).toHaveClass('flex', 'items-center');
  });
});

describe('NavBlock', () => {
  const nav = [{ id: 'give', label: 'Give', href: '/give', display: 'link', children: [] }];
  const block = (c) => render(<ChromeDataContext.Provider value={{ nav, currentPath: '/' }}><NavBlock c={c} /></ChromeDataContext.Provider>);
  it('Escape closes the drawer and returns focus to the menu button', () => {
    const { container } = block({});
    const toggle = screen.getByRole('button', { name: 'Toggle menu' });
    fireEvent.click(toggle);
    const link = container.querySelector('[data-mobile-menu] a');
    link.focus();
    fireEvent.keyDown(link, { key: 'Escape' });
    expect(container.querySelector('[data-mobile-menu]')).toBeNull();
    expect(toggle).toHaveFocus();
  });
  it('derives panel colours from a dark dropdown and keeps chosen states', () => {
    vi.stubGlobal('CSS', { supports: () => true }); // not in jsdom
    const { container } = block({ dropdown: { background: '#0f1c2e', text: '#eadfc9', hover: '#b08a4a' } });
    const { style } = container.querySelector('.hf-nav');
    expect(style.getPropertyValue('--hf-dd-heading')).toBe('#eadfc9');
    expect(style.getPropertyValue('--hf-dd-active')).toBe('#eadfc9');
    expect(style.getPropertyValue('--hf-dd-hover')).toBe('#b08a4a');
    expect(style.getPropertyValue('--hf-dd-tint')).toContain('#eadfc9');
    vi.unstubAllGlobals();
  });
});

describe('DesktopMenu rich displays', () => {
  it('renders mega columns, badges and promo content', () => {
    const nav = [{
      id: 'explore', label: 'Explore', display: 'mega', children: [{ label: 'Team', href: '/team' }],
      mega: { width: 'container', columns: [
        { id: 'c', span: 1, type: 'links', heading: { id: 'h', label: 'About', href: '/about' }, links: [{ id: 'l', label: 'Team', href: '/team', badge: { text: 'New', tone: 'accent' }, icon: 'users' }] },
        { id: 'p', span: 1, type: 'promo', promo: { imageUrl: '/x.jpg', eyebrow: 'Visit', title: 'Sunday', text: 'Join us', buttonText: 'Plan a visit', href: '/visit' } },
      ] },
    }];
    const { container } = render(<DesktopMenu nav={nav} isActive={inactive} />);
    expect(container.querySelector('[data-menu-display="mega"]')).toBeTruthy();
    expect(container.querySelector('.hf-mega-panel')).toBeTruthy();
    expect(screen.getByText('New')).toHaveClass('hf-badge');
    expect(screen.getByText('Plan a visit')).toBeTruthy();
  });

  it('renders a tab rail and the active tab columns', () => {
    const nav = [{
      id: 'tabs', label: 'Ministries', display: 'tabs', children: [],
      tabs: [
        { id: 'one', label: 'Serve', columns: [{ id: 'c1', span: 1, type: 'links', links: [{ id: 'a', label: 'Volunteer', href: '/serve' }] }] },
        { id: 'two', label: 'Groups', columns: [{ id: 'c2', span: 1, type: 'links', links: [{ id: 'b', label: 'Small groups', href: '/groups' }] }] },
      ],
    }];
    const { container } = render(<DesktopMenu nav={nav} isActive={inactive} />);
    fireEvent.click(screen.getByRole('button', { name: /Ministries/ }));
    expect(container.querySelectorAll('[role="tab"]')).toHaveLength(2);
    const firstTab = screen.getByRole('tab', { name: /Serve/ });
    expect(firstTab).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('tab', { name: /Groups/ })).toHaveAttribute('tabindex', '-1');
    expect(container.querySelector('[role="tabpanel"]')).toHaveAttribute('aria-labelledby', firstTab.id);
    expect(screen.getByText('Volunteer')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: /Groups/ }));
    expect(screen.getByText('Small groups')).toBeTruthy();
  });
  
  it('openOn click keeps hover closed but click opens', () => {
    const nav = [{ id: 'about', label: 'About', href: '/about', display: 'flyout', children: [{ id: 'team', label: 'Team', href: '/team' }] }];
    const { container } = render(<DesktopMenu nav={nav} isActive={inactive} navSettings={{ openOn: 'click', panelWidth: 'container', showViewAll: true }} />);
    const button = screen.getByRole('button', { name: /About/ });
    hover(container.querySelector('[data-menu-item]'));
    expect(button).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
  });

  it('showViewAll false omits the parent destination link', () => {
    const nav = [{ id: 'about', label: 'About', href: '/about', display: 'flyout', children: [{ id: 'team', label: 'Team', href: '/team' }] }];
    render(<DesktopMenu nav={nav} isActive={inactive} navSettings={{ openOn: 'hover', panelWidth: 'container', showViewAll: false }} />);
    fireEvent.click(screen.getByRole('button', { name: /About/ }));
    expect(screen.queryByRole('link', { name: 'View About' })).toBeNull();
  });

});

describe('DesktopMenu options', () => {
  const tabs = (extra = {}) => [{ id: 'm', label: 'Ministries', href: '/ministries', display: 'tabs', children: [], tabs: [
    { id: 'kids', label: 'Kids', href: '/kids', description: 'Birth to grade 5', badge: { text: 'New', tone: 'accent' }, columns: [{ id: 'c', span: 1, type: 'links', links: [{ id: 'n', label: 'Nursery', href: '/nursery' }] }] },
    { id: 'care', label: 'Care', href: '/care', columns: [] },
  ], ...extra }];
  const openTabs = (settings) => {
    const view = render(<DesktopMenu nav={tabs()} isActive={inactive} navSettings={{ openOn: 'hover', panelWidth: 'container', showViewAll: true, ...settings }} />);
    fireEvent.click(screen.getByRole('button', { name: /Ministries/ }));
    return view;
  };

  it('shows a tab’s badge and description, and Home and End reach the ends', () => {
    openTabs();
    expect(screen.getByRole('tab', { name: /Kids/ })).toHaveTextContent('New');
    expect(screen.getByText('Birth to grade 5')).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('tab', { name: /Kids/ }), { key: 'End' });
    expect(screen.getByRole('tab', { name: /Care/ })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('tab', { name: /Care/ }), { key: 'Home' });
    expect(screen.getByRole('tab', { name: /Kids/ })).toHaveFocus();
  });
  it('applies full width and "View all" to tabs, but never leaves a tab empty', () => {
    const { container } = openTabs({ panelWidth: 'full', showViewAll: false });
    expect(container.querySelector('.hf-mega-full')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'View Kids' })).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: /Care/ }));
    expect(screen.getByRole('link', { name: 'View Care' })).toHaveAttribute('href', '/care');
  });
  it('shows descriptions in a simple list and says when a link opens a new tab', () => {
    const nav = [{ id: 'a', label: 'About', display: 'flyout', children: [{ id: 't', label: 'Team', href: '/team', description: 'Who we are', newTab: true }] }];
    render(<DesktopMenu nav={nav} isActive={inactive} />);
    fireEvent.click(screen.getByRole('button', { name: /About/ }));
    expect(screen.getByRole('link', { name: /Team.*Who we are.*opens in a new tab/ })).toHaveAttribute('target', '_blank');
  });
  it('marks the current page and the menu it sits in', () => {
    const nav = tabs();
    render(<ChromeDataContext.Provider value={{ nav, currentPath: '/nursery' }}><NavBlock c={{}} /></ChromeDataContext.Provider>);
    const trigger = screen.getByRole('button', { name: /Ministries/ });
    expect(trigger).toHaveClass('hf-active');
    fireEvent.click(trigger);
    expect(screen.getByRole('link', { name: 'Nursery' })).toHaveAttribute('aria-current', 'page');
  });
  it('gives the phone and desktop copies different ids', () => {
    const { container } = render(<><DesktopMenu nav={tabs()} isActive={inactive} /><DesktopMenu nav={tabs()} isActive={inactive} /></>);
    const all = [...container.querySelectorAll('[id]')].map((el) => el.id);
    expect(new Set(all).size).toBe(all.length);
  });
});

describe('MobileMenu', () => {
  it('opens a heading by tapping its label, and shows descriptions', () => {
    const nav = [{ id: 'a', label: 'About', display: 'flyout', children: [{ id: 't', label: 'Team', href: '/team', description: 'Who we are' }] }];
    render(<MobileMenu nav={nav} isActive={inactive} />);
    fireEvent.click(screen.getByRole('button', { name: 'About' }));
    expect(screen.getByRole('link', { name: /Team/ })).toHaveTextContent('Who we are');
  });
  it('lists a tab’s links right under it', () => {
    const nav = [{ id: 'm', label: 'Ministries', display: 'tabs', children: [], tabs: [{ id: 'kids', label: 'Kids', columns: [
      { id: 'c1', span: 1, type: 'links', links: [{ id: 'n', label: 'Nursery', href: '/nursery' }] },
      { id: 'c2', span: 1, type: 'links', links: [{ id: 'e', label: 'Elementary', href: '/elementary' }] },
      { id: 'p', span: 1, type: 'promo', promo: { title: 'Plan your visit' } },
    ] }] }];
    render(<MobileMenu nav={nav} isActive={inactive} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ministries' }));
    fireEvent.click(screen.getByRole('button', { name: 'Kids' }));
    expect(screen.getByRole('link', { name: 'Nursery' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Elementary' })).toBeTruthy();
    expect(screen.getAllByText('Plan your visit')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /Links/ })).toBeNull();
  });
  it('ends with the header buttons', () => {
    const nav = [{ id: 'g', label: 'Give', href: '/give', display: 'link', children: [] }];
    const { container } = render(<ChromeDataContext.Provider value={{ nav, currentPath: '/' }}><NavBlock c={{ ctas: [{ text: 'Plan a visit', href: '/visit' }, { text: '' }] }} /></ChromeDataContext.Provider>);
    fireEvent.click(screen.getByRole('button', { name: 'Toggle menu' }));
    const buttons = container.querySelectorAll('[data-mobile-menu] .hf-cta');
    expect(buttons).toHaveLength(1);
    expect(buttons[0]).toHaveAttribute('href', '/visit');
  });

  it('shows an image-only mega promo as a direct mobile card', () => {
    const nav = [{
      id: 'home', label: 'Home Page', href: '/', display: 'mega',
      mega: { width: 'container', columns: [{ id: 'promo', span: 1, type: 'promo', promo: { imageUrl: '/uploads/promo.jpg', link: { type: 'none' } } }] },
    }];
    const { container } = render(<MobileMenu nav={nav} isActive={inactive} />);
    fireEvent.click(screen.getByRole('button', { name: 'Toggle Home Page menu' }));
    const image = container.querySelector('[data-mobile-menu] img');
    expect(image).toHaveAttribute('src', '/uploads/promo.jpg');
    expect(screen.queryByRole('button', { name: /Links/ })).toBeNull();
  });

  it('omits the top-level toggle when a branch has no mobile content', () => {
    const nav = [{
      id: 'empty', label: 'Empty', href: '/empty', display: 'mega',
      mega: { width: 'container', columns: [{ id: 'empty-col', span: 1, type: 'links', links: [] }] },
    }];
    render(<MobileMenu nav={nav} isActive={inactive} />);
    expect(screen.getByRole('link', { name: 'Empty' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Toggle Empty menu' })).toBeNull();
  });

  it('uses an accordion for child navigation', () => {
    const nav = [{ label: 'About', href: '/about', children: [{ label: 'Team', href: '/team' }] }];
    render(<MobileMenu nav={nav} isActive={inactive} />);
    expect(screen.queryByRole('link', { name: 'Team' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Toggle About menu' }));
    expect(screen.getByRole('link', { name: 'Team' })).toBeTruthy();
  });
});
