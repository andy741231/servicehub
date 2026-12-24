import { matchPath } from 'react-router-dom';

/** Where the header and footer of the site are edited: they are on every page, so they go with those. */
export const HEADER_FOOTER_PATH = '/hub-admin/web/pages/header-footer';

/** Is the page editor open there? It covers the window: the sidebar and the top bar behind it rest. */
export const isEditorPath = (pathname) => ['/hub-admin/web/editor/:slug', HEADER_FOOTER_PATH].some((path) => matchPath(path, pathname));
