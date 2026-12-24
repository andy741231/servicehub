import { createLucideIcon } from 'lucide-react';

/** The header and the footer of the site: a page with its top and its bottom filled in. */
const HeaderFooterIcon = createLucideIcon('header-footer', [
  ['rect', { x: 4, y: 3, width: 16, height: 18, rx: 2, key: 'page' }],
  ['path', { d: 'M4 5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3H4zM4 16h16v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z', fill: 'currentColor', stroke: 'none', key: 'bars' }],
]);
export default HeaderFooterIcon;
