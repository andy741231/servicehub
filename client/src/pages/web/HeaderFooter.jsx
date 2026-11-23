/**
 * HeaderFooter.jsx
 * Edit the SHARED site header and footer (stored on the "home" page).
 *
 * Header — a fixed structure with a live preview + focused form (HeaderEditor):
 * logo image/title, menu & dropdown colors, and the CTA button. No block
 * chrome — the header is always the nav block.
 *
 * Footer — the same Fluid Engine surface the Web Editor uses (ChromeEditor):
 * click to edit text and links in place, add/remove blocks, and set the
 * section's column layout in the inspector.
 *
 * Data shape: header/footer keep their chrome-level `styles` (bar colors)
 * and `sections` + `fluid: true`. Older records are migrated on load by
 * ensureChromeSections() — the public renderer keeps a legacy fallback, so
 * nothing on the site changes until Save + Publish here.
 */
import { useState, useEffect, useMemo } from 'react';
import { useBlocker } from 'react-router-dom';
import { Save, Check, AlertCircle, Send, RefreshCw } from 'lucide-react';
import api from '../../utils/api';
import PageHeader from '../../components/PageHeader';
import { useToast } from '../../components/Toast';
import { useConfirm } from '../../components/Dialog';
import ColorPicker from '../../components/ColorPicker';
import useSiteColorPresets from './useSiteColorPresets';
import BuilderBreakpointSelector from '../../components/builder/BuilderBreakpointSelector';
import ChromeEditor from './ChromeEditor';
import HeaderEditor from './HeaderEditor';
import { ensureChromeSections } from './chromeSections';
import { resolveSiteTokens, normalizeHex } from '../../site/siteTheme';

const DEFAULT_HEADER = {
  styles: { backgroundColor: 'hsl(var(--surface))', textColor: 'hsl(var(--text-base))' },
};
const DEFAULT_FOOTER = {
  styles: { backgroundColor: 'hsl(var(--surface-raised))', textColor: 'hsl(var(--text-muted))' },
};

function ColorRow({ label, value, onChange, fallback }) {
  const presets = useSiteColorPresets(); // site theme + palette
  // A stored hsl(var(--x)) reference is the theme default too — show the
  // "default" placeholder and the resolved fallback swatch, not the raw ref.
  const shown = /var\(/.test(value || '') ? '' : value;
  return (
    <div className="flex items-center justify-between py-2">
      <span className="text-sm text-text-base">{label}</span>
      <div className="flex items-center gap-2">
        <ColorPicker value={shown} onChange={onChange} label={label} allowAlpha={false} presets={presets} empty={!shown} fallback={fallback} />
        <input
          type="text"
          value={shown}
          onChange={e => onChange(e.target.value)}
          aria-label={`${label} color value`}
          placeholder="default"
          className="w-24 px-2 py-1 text-xs font-mono border border-border rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
        />
      </div>
    </div>
  );
}

export default function HeaderFooter() {
  const [header,   setHeader]   = useState(null);
  const [footer,   setFooter]   = useState(null);
  const [original, setOriginal] = useState(null);
  const [loading,  setLoading]  = useState(true);
  const [saving,   setSaving]   = useState(false);
  const [publishing, setPublishing] = useState(false);
  // Do visitors see the saved header/footer? (They live on the home page and
  // go live with "Publish" here, or when the home page is published.)
  const [live, setLive] = useState(true);
  const [tab,      setTab]      = useState('header'); // 'header' | 'footer'
  // For the live stage: the same theme + nav + page title the public site uses.
  const [siteStyle, setSiteStyle] = useState(null);
  const [nav, setNav] = useState([]);
  const [title, setTitle] = useState('');
  const [breakpoint, setBreakpoint] = useState('desktop'); // 'desktop' | 'tablet' | 'mobile'

  const { toast, ToastMount } = useToast();
  const { confirmDialog, ConfirmDialogMount } = useConfirm();

  useEffect(() => {
    // The admin endpoint returns the draft, which is what Save writes to. (The
    // public endpoint returns the published copy, so saving could undo
    // unpublished header/footer edits.)
    api.get('/web/admin/home').then(({ data }) => {
      const h = { ...data.header, styles: { ...DEFAULT_HEADER.styles, ...(data.header?.styles || {}) } };
      const f = { ...data.footer, styles: { ...DEFAULT_FOOTER.styles, ...(data.footer?.styles || {}) } };
      // Migrate legacy { logo, cta } / typed-section data to fluid sections.
      // original = the migrated shape so merely opening the page isn't dirty.
      const { header: H, footer: F } = ensureChromeSections(h, f, { title: data.title, nav: data.nav });
      setHeader(H);
      setFooter(F);
      setOriginal({ header: H, footer: F });
      setLive(data.headerFooterLive !== false);
      setSiteStyle(data.siteStyle || null);
      setNav(data.nav || []);
      setTitle(data.title || '');
    }).catch(() => {
      setOriginal({ header: null, footer: null });
    }).finally(() => setLoading(false));
  }, []);

  const isDirty = original && JSON.stringify({ header, footer }) !== JSON.stringify(original);

  // ─── Dirty-exit protection (same pattern as the page editor) ───────────────
  // Tab close / refresh / external navigation → browser prompt.
  useEffect(() => {
    if (!isDirty) return;
    const handler = (e) => { e.preventDefault(); e.returnValue = ''; return ''; };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  // In-app navigation → try to save first, then ask before losing changes.
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    !!isDirty && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (blocker.state !== 'blocked') return undefined;
    let cancelled = false;
    (async () => {
      try {
        await saveDraft();
        if (!cancelled) blocker.proceed();
      } catch {
        const ok = await confirmDialog({
          title: "Couldn't save your latest changes",
          message: 'Your unsaved header and footer edits could not be saved. Leave anyway and lose them?',
          confirmLabel: 'Leave without saving',
          cancelLabel: 'Stay',
          variant: 'warning',
        });
        if (cancelled) return;
        if (ok) blocker.proceed(); else blocker.reset();
      }
    })();
    return () => { cancelled = true; };
  }, [blocker.state]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveDraft = async () => {
    await api.put('/web/home', { header, footer });
    setOriginal({ header, footer });
    const { data } = await api.get('/web/admin/home');
    setLive(data.headerFooterLive !== false);
    return data.headerFooterLive !== false;
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const isLive = await saveDraft();
      toast(isLive ? 'Header & footer saved.' : 'Saved. Publish to show these changes on the site.');
    } catch {
      toast('Failed to save. Please try again.', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Saves (if needed) and makes the header/footer live on every page, without
  // publishing the home page's content.
  const handlePublish = async () => {
    setPublishing(true);
    try {
      if (isDirty) await saveDraft();
      await api.post('/web/home/publish-header-footer');
      setLive(true);
      toast('Header & footer are live on the site.');
    } catch {
      toast('Failed to publish. Please try again.', 'error');
    } finally {
      setPublishing(false);
    }
  };

  const handleReset = () => {
    if (!original) return;
    setHeader(original.header);
    setFooter(original.footer);
  };

  // Footer-bar defaults mirror the public SiteFooter: background falls back to
  // --surface-raised (the site's background token), text to --text-muted.
  // (Must stay above the loading early-return — hook order.)
  const siteTokens = useMemo(() => resolveSiteTokens(siteStyle), [siteStyle]);
  const footerFb = {
    bg: normalizeHex(siteTokens.colors.background),
    text: normalizeHex(siteTokens.colors.muted),
  };

  if (loading || !header || !footer) {
    return (
      <div className="max-w-7xl mx-auto p-6 lg:p-8 space-y-4 animate-pulse">
        <div className="h-8 bg-surface-tertiary rounded w-40" />
        <div className="h-64 bg-surface-raised rounded-card" />
      </div>
    );
  }

  const chromeObj = tab === 'header' ? header : footer;
  const setChromeObj = tab === 'header' ? setHeader : setFooter;
  const stagePageData = { title, nav, siteStyle };

  return (
    <div className="max-w-7xl mx-auto p-6 lg:p-8">
      <PageHeader>
        <span className="text-xs text-muted flex items-center gap-1.5 mr-1" role="status">
          {isDirty
            ? 'Unsaved changes'
            : live
              ? <><Check className="w-3.5 h-3.5 text-success" /> Live on the site</>
              : <><span className="w-2 h-2 rounded-full bg-warning" aria-hidden="true" /> Saved, not live yet</>}
        </span>
        {isDirty && (
          <button onClick={handleReset} className="btn-ghost">
            <RefreshCw className="w-4 h-4" /> Reset
          </button>
        )}
        <button
          onClick={handleSave}
          disabled={!isDirty || saving}
          className="btn-secondary"
          title="Save without changing the live site"
        >
          {saving
            ? <AlertCircle className="w-4 h-4 animate-spin" />
            : <Save className="w-4 h-4" />}
          {saving ? 'Saving…' : 'Save'}
        </button>
        <button
          onClick={handlePublish}
          disabled={(!isDirty && live) || publishing || saving}
          className="btn-primary"
          title="Show this header and footer on every page of the live site"
        >
          {publishing ? <AlertCircle className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          {publishing ? 'Publishing…' : 'Publish'}
        </button>
      </PageHeader>

      {/* Tab switcher */}
      <div className="flex gap-1 bg-surface-raised p-1 rounded-full mb-4 w-fit" role="tablist" aria-label="Site chrome">
        {[{ id: 'header', label: 'Header' }, { id: 'footer', label: 'Footer' }].map(t => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`px-5 py-2 text-sm font-medium rounded-full transition-colors ${
              tab === t.id ? 'bg-surface text-text-base shadow-sm' : 'text-muted hover:text-text-base'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="rounded-card border border-border bg-surface-tertiary p-3 space-y-3">
        {/* Stage header: what you're looking at + the preview device */}
        <div className="flex items-center justify-between gap-4 px-1.5 pt-0.5">
          <div className="min-w-0">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-subtle">
              {tab === 'header' ? 'Live preview' : 'Live editor'}
            </span>
            <p className="text-xs text-muted truncate">
              {tab === 'header'
                ? 'Click the logo, title or button to edit in place — menu links come from your pages (Pages screen).'
                : 'Click text and links to edit in place, add blocks, set columns via the footer\'s empty space.'}
            </p>
          </div>
          <BuilderBreakpointSelector value={breakpoint} onChange={setBreakpoint} />
        </div>

        {tab === 'header' ? (
          <HeaderEditor
            header={chromeObj}
            onChange={(next) => setChromeObj(() => next)}
            pageData={stagePageData}
            breakpoint={breakpoint}
            styles={chromeObj.styles}
            onStyleChange={(patch) => setChromeObj((c) => ({ ...c, styles: { ...c.styles, ...patch } }))}
          />
        ) : (
          <>
            <ChromeEditor
              chrome="footer"
              sections={chromeObj.sections || []}
              onChange={(next) => setChromeObj((c) => ({ ...c, sections: next }))}
              pageData={stagePageData}
              breakpoint={breakpoint}
              styles={chromeObj.styles}
              toast={toast}
            />
            {/* Bar colors — they tint the footer itself; blocks can set their
                own. Kept inside the stage so they sit next to the canvas they
                affect. */}
            <div className="bg-surface border border-border rounded-card px-5 py-4">
              <div className="flex items-baseline justify-between pb-1">
                <h3 className="text-sm font-semibold text-text-base uppercase tracking-wide">Footer bar</h3>
                <span className="text-[11px] text-subtle">Tints the whole footer</span>
              </div>
              <div className="grid sm:grid-cols-2 sm:gap-x-8">
                <ColorRow
                  label="Background"
                  value={chromeObj.styles?.backgroundColor || ''}
                  onChange={v => setChromeObj(c => ({ ...c, styles: { ...c.styles, backgroundColor: v } }))}
                  fallback={footerFb.bg}
                />
                <ColorRow
                  label="Text"
                  value={chromeObj.styles?.textColor || ''}
                  onChange={v => setChromeObj(c => ({ ...c, styles: { ...c.styles, textColor: v } }))}
                  fallback={footerFb.text}
                />
              </div>
            </div>
          </>
        )}
      </div>

      {ToastMount}
      {ConfirmDialogMount}
    </div>
  );
}
