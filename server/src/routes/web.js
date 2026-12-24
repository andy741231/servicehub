import { Router } from 'express';
import multer from 'multer';
import { getPageBySlug, updatePage, publishPage, unpublishPage, getAdminPage, publishHeaderFooter, searchSite } from '../controllers/web.js';
import { listPages, createPage, updatePageMeta, deletePage, reorderPages } from '../controllers/webPages.js';
import { getSiteStyles, updateSiteStyles } from '../controllers/webStyles.js';
import { getDraftTemplates, updateDraftTemplates } from '../controllers/webDraftTemplates.js';
import { listWebTemplates, createWebTemplate, deleteWebTemplate, applyWebTemplate, listWebPageVersions, restoreWebPageVersion, keepWebPageCopy } from '../controllers/webTemplates.js';
import { listAssets, uploadAsset, getAssetUse, renameAsset, deleteAsset } from '../controllers/webAssets.js';
import { getNavSettings, updateNavSettings } from '../controllers/webNavSettings.js';
import { verifyToken } from '../middleware/auth.js';
import { pageBody } from '../middleware/jsonBody.js';
import { requireAppAccess } from '../middleware/permissions.js';
import { ALL_FILE_TYPES, MAX_FILE_BYTES } from 'shared/webFiles.js';

const upload = multer({
  storage: multer.memoryStorage(),
  defParamCharset: 'utf8', // names of files, as browsers send them: “Año nuevo.jpg”
  limits: { fileSize: MAX_FILE_BYTES },
  fileFilter: (req, file, cb) => cb(null, ALL_FILE_TYPES.includes(file.mimetype)),
});

const router = Router();
// The body is read after the check, so only someone signed in can send a big one.
const protect = [verifyToken, requireAppAccess('web'), ...pageBody];

// ── Named routes FIRST (must come before /:slug catch-all) ──

// Pages CRUD
router.get('/pages', ...protect, listPages);
router.post('/pages', ...protect, createPage);
router.patch('/pages/:id', ...protect, updatePageMeta);
router.delete('/pages/:id', ...protect, deletePage);
router.put('/pages/reorder', ...protect, reorderPages);

// Site navigation behavior settings
router.get('/nav-settings', ...protect, getNavSettings);
router.put('/nav-settings', ...protect, updateNavSettings);

// Site styles
router.get('/styles', ...protect, getSiteStyles);
router.put('/styles', ...protect, updateSiteStyles);

// Draft page templates (GET is public so the 404/draft page can fetch it without auth)
router.get('/draft-templates', getDraftTemplates);
router.put('/draft-templates', ...protect, updateDraftTemplates);

// Reusable Web Builder page templates (intentionally separate from email/form templates)
router.get('/page-templates', ...protect, listWebTemplates);
router.post('/page-templates', ...protect, createWebTemplate);
router.delete('/page-templates/:id', ...protect, deleteWebTemplate);
router.post('/page-templates/:id/apply/:slug', ...protect, applyWebTemplate);

// Saved Web Builder page versions
router.get('/page/:slug/versions', ...protect, listWebPageVersions);
router.post('/page/:slug/versions', ...protect, keepWebPageCopy);
router.post('/page/:slug/versions/:versionId/restore', ...protect, restoreWebPageVersion);

// Assets
router.get('/assets', ...protect, listAssets);
router.post('/assets', ...protect, upload.single('file'), uploadAsset);
router.get('/assets/:id/use', ...protect, getAssetUse);
router.patch('/assets/:id', ...protect, renameAsset);
router.delete('/assets/:id', ...protect, deleteAsset);

// ── Admin page fetch (always returns live draft, bypasses publishedSnapshot) ──
router.get('/admin/:slug([a-z0-9-]+)', ...protect, getAdminPage);

// ── Publish / unpublish ──
router.post('/:slug([a-z0-9-]+)/publish', ...protect, publishPage);
router.post('/:slug([a-z0-9-]+)/unpublish', ...protect, unpublishPage);
router.post('/:slug([a-z0-9-]+)/publish-header-footer', ...protect, publishHeaderFooter);

// ── Page-by-slug (catch-all — must be LAST) ──
// Public site search (Search block) — read-only, published content only.
router.get('/search', searchSite);
router.get('/page/:slug', getPageBySlug);
router.put('/page/:slug', ...protect, updatePage);
router.get('/:slug([a-z0-9-]+)', getPageBySlug);
router.put('/:slug([a-z0-9-]+)', ...protect, updatePage);

export default router;
