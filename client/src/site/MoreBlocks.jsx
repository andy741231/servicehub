/**
 * Blocks added from the Squarespace comparison (§10 P2-13): Shape, Scrolling
 * text, Newsletter (placeholder), Embed by URL and Search. Same contract as
 * the other site blocks: ({ c, cc, sStyle, edit }) → markup, shared by the
 * public site and the editor canvas.
 */
import { useEffect, useRef, useState } from 'react';
import { Search as SearchIcon, Play } from 'lucide-react';
import { Text } from './fields';
import { buttonClass, resolveUrl } from './siteRichText';

const editorNote = 'site-editor-chrome flex items-center justify-center rounded-lg border-2 border-dashed border-border text-sm text-muted';

// ── Shape ──────────────────────────────────────────────────────────────────
const SHAPES = {
  rectangle: {},
  rounded: { borderRadius: 24 },
  circle: { borderRadius: '50%' },
  pill: { borderRadius: 9999 },
  triangle: { clipPath: 'polygon(50% 0, 100% 100%, 0 100%)' },
  diamond: { clipPath: 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)' },
  blob: { borderRadius: '42% 58% 63% 37% / 41% 44% 56% 59%' },
};
export function Shape({ c, cc, sStyle }) {
  const shape = SHAPES[c.shape] ? c.shape : 'rounded';
  return (
    <div className={`h-full ${cc}`} style={{ ...sStyle, minHeight: 40 }} aria-hidden="true">
      <div style={{ width: '100%', height: '100%', minHeight: 40, background: c.fill || 'hsl(var(--accent))', ...SHAPES[shape] }} />
    </div>
  );
}

// ── Scrolling text (marquee) ───────────────────────────────────────────────
const MARQUEE_SPEED = { slow: 40, medium: 24, fast: 12 }; // seconds per loop
const MARQUEE_SIZE = { small: 18, medium: 30, large: 48 };
export function Marquee({ c, cc, sStyle, edit }) {
  const text = c.text || 'All are welcome';
  const sep = c.separator ?? '✦';
  const size = MARQUEE_SIZE[c.size] || MARQUEE_SIZE.medium;
  const itemStyle = { fontSize: size, fontFamily: 'var(--font-heading)', fontWeight: 700, whiteSpace: 'nowrap', paddingRight: '1.5em' };
  if (edit) {
    // Editing: the text stands still (and is editable); it scrolls on the site.
    return (
      <section className={`flex items-center h-full overflow-hidden px-6 ${cc}`} style={sStyle}>
        <Text as="span" plain path="text" value={c.text} placeholder="Scrolling text" style={itemStyle} />
        <span aria-hidden="true" style={{ ...itemStyle, opacity: 0.6 }}>{sep}</span>
      </section>
    );
  }
  const unit = (
    <>
      {Array.from({ length: 6 }, (_, i) => (
        <span key={i} style={itemStyle}>{text}<span style={{ opacity: 0.6, paddingLeft: '1.5em' }}>{sep}</span></span>
      ))}
    </>
  );
  return (
    <section className={`rcmi-marquee flex items-center h-full overflow-hidden ${cc}`} style={sStyle} aria-label={text}>
      <div
        className={`rcmi-marquee-track ${c.direction === 'right' ? 'is-reverse' : ''}`}
        style={{ '--marquee-duration': `${MARQUEE_SPEED[c.speed] || MARQUEE_SPEED.medium}s` }}
        aria-hidden="true"
      >
        <div className="rcmi-marquee-run">{unit}</div>
        <div className="rcmi-marquee-run">{unit}</div>
      </div>
    </section>
  );
}

// ── Newsletter (placeholder) ───────────────────────────────────────────────
/**
 * A sign-up form that isn't connected yet: the layout is real, but nothing
 * is stored — the site says so honestly when submitted, and the editor marks
 * the block "Not connected".
 */
export function Newsletter({ c, cc, sStyle, edit }) {
  const [sent, setSent] = useState(false);
  return (
    <section className={`px-6 py-10 ${cc}`} style={sStyle}>
      <div className="max-w-xl mx-auto text-center">
        {edit && (
          <p className="site-editor-chrome mb-4 inline-flex items-center gap-1.5 rounded-full border border-dashed border-warning px-3 py-1 text-[11px] font-semibold text-warning" data-newsletter-note="">
            Not connected yet — sign-ups aren’t saved
          </p>
        )}
        <Text as="h2" className="text-3xl font-bold mb-2" path="title" value={c.title} placeholder="Stay in the loop" />
        <Text optional as="p" className="opacity-80 mb-6" path="description" value={c.description} placeholder="News and events, once a month." multiline />
        <form
          className="flex flex-col sm:flex-row gap-2 justify-center"
          onSubmit={(e) => { e.preventDefault(); if (!edit) setSent(true); }}
        >
          <label className="sr-only" htmlFor={`nl-${c.title || 'email'}`}>Email address</label>
          <input
            id={`nl-${c.title || 'email'}`}
            type="email"
            required={!edit}
            readOnly={edit}
            placeholder={c.inputPlaceholder || 'Email address'}
            className="flex-1 min-w-0 h-12 px-4 rounded-[4px] border border-border bg-surface text-text-base"
          />
          <button type="submit" className={buttonClass(c.buttonVariant || 'gold')} style={{ minHeight: 48 }}>{c.buttonText || 'Sign up'}</button>
        </form>
        {sent && <p className="mt-3 text-sm opacity-80" role="status">Newsletter sign-up isn’t open yet — please check back soon.</p>}
      </div>
    </section>
  );
}

// ── Embed by URL ───────────────────────────────────────────────────────────
/**
 * Paste a link, get the player: YouTube, Vimeo, Spotify, SoundCloud, Loom and
 * Google Calendar / Docs / Slides "embed" links. Anything else shows as a
 * link card (no arbitrary iframes — the Code block covers custom embeds).
 */
export function resolveEmbed(raw) {
  let u;
  try { u = new URL(String(raw || '').trim()); } catch { return null; }
  if (u.protocol !== 'https:') return null;
  const h = u.hostname.replace(/^www\./, '');
  const yt = h === 'youtu.be' ? u.pathname.slice(1) : (h.endsWith('youtube.com') && (u.searchParams.get('v') || (u.pathname.match(/^\/(?:shorts|embed)\/([\w-]+)/) || [])[1]));
  if (yt) return { src: `https://www.youtube.com/embed/${encodeURIComponent(yt)}`, provider: 'YouTube', ratio: 16 / 9 };
  const vm = h.endsWith('vimeo.com') && (u.pathname.match(/\/(\d+)/) || [])[1];
  if (vm) return { src: `https://player.vimeo.com/video/${vm}`, provider: 'Vimeo', ratio: 16 / 9 };
  const sp = h === 'open.spotify.com' && u.pathname.match(/^\/(track|album|playlist|episode|show|artist)\/([\w]+)/);
  if (sp) return { src: `https://open.spotify.com/embed/${sp[1]}/${sp[2]}`, provider: 'Spotify', height: sp[1] === 'track' || sp[1] === 'episode' ? 152 : 380 };
  if (h === 'soundcloud.com') return { src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(u.href)}`, provider: 'SoundCloud', height: 166 };
  const lm = h.endsWith('loom.com') && (u.pathname.match(/^\/share\/([\w]+)/) || [])[1];
  if (lm) return { src: `https://www.loom.com/embed/${lm}`, provider: 'Loom', ratio: 16 / 9 };
  if ((h === 'calendar.google.com' || h === 'docs.google.com') && /\/embed|\/pubhtml|\/preview/.test(u.pathname + u.search)) {
    return { src: u.href, provider: h === 'calendar.google.com' ? 'Google Calendar' : 'Google Docs', height: 600 };
  }
  return { link: u.href, provider: h };
}

export function EmbedUrl({ c, cc, sStyle, edit }) {
  const r = resolveEmbed(c.url);
  if (!r) {
    if (!edit) return null;
    return <section className={`px-6 ${cc}`} style={sStyle}><div className={editorNote} style={{ height: 160 }}>Paste a YouTube, Vimeo, Spotify, SoundCloud or Loom link in this block’s settings</div></section>;
  }
  if (r.link) {
    return (
      <section className={`px-6 ${cc}`} style={sStyle}>
        <a href={r.link} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-card border border-border bg-surface p-4 text-text-base no-underline hover:border-border-strong">
          <span className="text-sm font-semibold">{c.label || r.provider}</span>
          <span className="text-xs text-subtle truncate">{r.link}</span>
        </a>
      </section>
    );
  }
  const height = Number(c.height) || r.height;
  const frame = { width: '100%', border: 0, display: 'block', borderRadius: 8, pointerEvents: edit ? 'none' : undefined, ...(height ? { height } : { aspectRatio: String(r.ratio || 16 / 9) }) };
  return (
    <section className={`px-6 ${cc}`} style={sStyle} data-embed-provider={r.provider}>
      <iframe src={r.src} title={c.label || r.provider} loading="lazy" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" style={frame} />
    </section>
  );
}

// ── Search ─────────────────────────────────────────────────────────────────
/** Site search over published pages (GET /api/web/search). */
export function SiteSearch({ c, cc, sStyle, edit }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState(null);
  const timer = useRef(null);
  useEffect(() => {
    if (edit) return undefined;
    clearTimeout(timer.current);
    const term = q.trim();
    if (term.length < 2) { setResults(null); return undefined; }
    timer.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/web/search?q=${encodeURIComponent(term)}`);
        const data = res.ok ? await res.json() : { results: [] };
        setResults(data.results || []);
      } catch { setResults([]); }
    }, 250);
    return () => clearTimeout(timer.current);
  }, [q, edit]);
  return (
    <section className={`px-6 py-3 ${cc}`} style={sStyle}>
      <form role="search" onSubmit={(e) => e.preventDefault()} className="relative">
        <label className="sr-only" htmlFor="site-search">Search this site</label>
        <SearchIcon className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-60" aria-hidden="true" />
        <input
          id="site-search"
          type="search"
          value={q}
          readOnly={edit}
          onChange={(e) => setQ(e.target.value)}
          placeholder={c.placeholder || 'Search this site'}
          className="w-full h-12 pl-10 pr-4 rounded-[4px] border border-border bg-surface text-text-base"
          autoComplete="off"
        />
      </form>
      {results && (
        <ul className="mt-2 rounded-card border border-border bg-surface divide-y divide-border-soft text-left" aria-live="polite">
          {results.length === 0 && <li className="px-4 py-3 text-sm text-muted">No pages match “{q.trim()}”.</li>}
          {results.map((r) => (
            <li key={r.href}>
              <a href={r.href} className="block px-4 py-3 no-underline text-text-base hover:bg-surface-raised">
                <span className="block text-sm font-semibold">{r.title}</span>
                {r.snippet && <span className="block text-xs text-muted mt-0.5">{r.snippet}</span>}
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ── Video player (Squarespace comparison P2-14) ────────────────────────────
/**
 * An uploaded file (MP4 / WebM) plays in a native <video> with the custom
 * thumbnail as its poster. A YouTube / Vimeo link with a thumbnail shows the
 * image and a play button, and loads the player only when clicked (lighter
 * pages, and the thumbnail you chose instead of the provider's).
 */
export function VideoPlayer({ embedUrl, file, poster, title, edit }) {
  const [playing, setPlaying] = useState(false);
  const posterSrc = poster ? resolveUrl(poster) : undefined;
  const block = edit ? { pointerEvents: 'none' } : undefined;
  if (file) {
    return (
      <div className="aspect-video rounded-lg overflow-hidden shadow-lg bg-black">
        <video controls preload="metadata" poster={posterSrc} src={resolveUrl(file)} className="w-full h-full" style={block} data-video-source="file">
          Your browser can’t play this video. <a href={resolveUrl(file)}>Download it</a>.
        </video>
      </div>
    );
  }
  if (!embedUrl) return null;
  if (posterSrc && !playing) {
    return (
      <button type="button" onClick={() => !edit && setPlaying(true)} className="relative block w-full aspect-video rounded-lg overflow-hidden shadow-lg bg-black" aria-label={`Play ${title || 'video'}`} data-video-source="poster">
        <img src={posterSrc} alt="" className="w-full h-full object-cover" />
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="w-16 h-16 rounded-full bg-white/90 flex items-center justify-center shadow-lg"><Play className="w-7 h-7 text-black translate-x-0.5" aria-hidden="true" /></span>
        </span>
      </button>
    );
  }
  const src = playing ? `${embedUrl}${embedUrl.includes('?') ? '&' : '?'}autoplay=1` : embedUrl;
  return (
    <div className="aspect-video rounded-lg overflow-hidden shadow-lg">
      <iframe src={src} title={title || 'Video'} className="w-full h-full" frameBorder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen style={block} />
    </div>
  );
}
