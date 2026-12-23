/**
 * The Templates screen: pages to use again, saved from the editor, and the two
 * system templates, which visitors see when there is no page to show. Every card
 * is a real picture of the page; pressing it opens its window.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link } from 'react-router-dom';
import { LayoutTemplate, Trash2 } from 'lucide-react';
import api from '../../utils/api';
import { useConfirm } from '../../components/Dialog';
import { useToast } from '../../components/Toast';
import { resolveSiteTokens, useSiteFonts } from '../../site/siteTheme';
import SystemPage from '../../site/SystemPage';
import PagePicture, { TemplatePicture } from './PagePicture.jsx';
import SystemPageWindow from './SystemPageWindow.jsx';
import TemplateWindow from './TemplateWindow.jsx';

const SYSTEM = [
  { which: 'homeDraft', name: 'Home page offline', when: 'Shown while your home page isn’t published.' },
  { which: 'pageDraft', name: 'Page not found', when: 'Shown for a wrong address, or a page that isn’t published.' },
];
const RATIO = 0.6; // height / width of the pictures
const GRID = 'grid gap-5 sm:grid-cols-2 xl:grid-cols-3';

/** What is at an address of the API: { data, failed, load, setData }. */
function useLoaded(address) {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    setFailed(false);
    return api.get(address).then((answer) => setData(answer.data)).catch(() => setFailed(true));
  }, [address]);
  useEffect(() => { load(); }, [load]);
  return { data, failed, load, setData };
}

/** A picture with a name and what to do with it. All of it can be pressed. */
function Card({ id, name, line, sign, action, onOpen, picture, children }) {
  return (
    <li data-template={id} className="group/card relative min-w-0 flex flex-col overflow-hidden rounded-card border border-border bg-surface shadow-sm transition-[border-color,box-shadow] hover:border-primary hover:shadow-md focus-within:border-primary">
      <div className="border-b border-border">{picture}</div>
      <div className="flex items-center gap-1 pl-4 pr-2 py-3">
        <div className="flex-1 min-w-0">
          <h3 className="line-clamp-2 text-[15px] leading-snug font-semibold text-text-base">{name}</h3>
          <p className="mt-0.5 text-[13px] text-muted">{line}</p>
        </div>
        <button type="button" data-open="" aria-label={`${action} ${name}`} onClick={onOpen} className="shrink-0 h-10 px-3 rounded-base text-sm font-semibold text-primary-strong transition-colors group-hover/card:bg-surface-tertiary focus:outline-none after:absolute after:inset-0 after:rounded-card focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-primary">{action}</button>
        {children}
      </div>
      {sign && <p className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-surface px-2.5 py-1 text-xs font-semibold text-text-base shadow"><span className="w-2 h-2 rounded-full bg-warning" aria-hidden="true" />{sign}</p>}
    </li>
  );
}

const Waiting = ({ cards }) => (
  <ul className={`${GRID} animate-pulse`} aria-hidden="true">
    {Array.from({ length: cards }, (_, i) => <li key={i} className="h-[300px] rounded-card bg-surface-raised" />)}
  </ul>
);

const Failed = ({ children, onRetry }) => (
  <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card border border-border bg-surface p-5 text-sm text-text-base">
    {children}<button type="button" onClick={onRetry} className="btn-secondary">Try again</button>
  </div>
);

export default function Templates() {
  const saved = useLoaded('/web/page-templates');
  const system = useLoaded('/web/draft-templates');
  const pages = useLoaded('/web/pages');
  const styles = useLoaded('/web/styles');
  const [open, setOpen] = useState(null); // { which } or { template }
  const headingRef = useRef(null);
  const { confirmDialog, ConfirmDialogMount } = useConfirm();
  const { toast, ToastMount } = useToast();

  // The site's colors and fonts, for the pictures. Without them, the standard ones.
  const siteTokens = useMemo(() => resolveSiteTokens(styles.data), [styles.data]);
  useSiteFonts(siteTokens, !!styles.data);

  const templates = saved.data?.templates;
  const homeOffline = Array.isArray(pages.data) && pages.data.some((page) => page.slug === 'home' && !page.isPublished);
  const about = ({ snapshot, createdByName, updatedAt }) => {
    const count = snapshot.sections.length;
    const day = new Date(updatedAt).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
    return { short: `${count} section${count === 1 ? '' : 's'} · ${day}`, long: `${count} section${count === 1 ? '' : 's'}, saved${createdByName ? ` by ${createdByName}` : ''} on ${day}` };
  };

  const remove = async (template) => {
    const sure = await confirmDialog({ title: `Delete “${template.name}”?`, message: 'Pages made with it stay as they are.', confirmLabel: 'Delete', variant: 'danger' });
    if (!sure) return;
    try {
      await api.delete(`/web/page-templates/${template.id}`);
    } catch {
      toast(`Couldn’t delete “${template.name}”. Please try again.`, 'error');
      return;
    }
    const next = templates[templates.indexOf(template) + 1] || templates[templates.indexOf(template) - 1];
    flushSync(() => saved.setData((data) => ({ ...data, templates: data.templates.filter((other) => other.id !== template.id) })));
    // The keyboard goes to the next card instead of back to the top of the page.
    (next ? document.querySelector(`[data-template="${next.id}"] [data-open]`) : headingRef.current)?.focus();
    toast(`“${template.name}” is deleted.`);
  };

  const saveSystem = async (which, look) => {
    const { data } = await api.put('/web/draft-templates', { [which]: look });
    system.setData((now) => ({ ...now, [which]: data?.[which] || look }));
    toast(`“${SYSTEM.find((page) => page.which === which).name}” is saved.`);
  };

  const editing = open?.which && SYSTEM.find((page) => page.which === open.which);
  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
      <section aria-labelledby="page-templates">
        <h2 id="page-templates" ref={headingRef} tabIndex={-1} className="text-base font-semibold text-text-base outline-none">Page templates</h2>
        <p className="mt-0.5 mb-4 text-sm text-muted">Pages you saved to use again.</p>
        {saved.failed ? <Failed onRetry={saved.load}>Couldn’t load your page templates.</Failed> : !templates ? <Waiting cards={3} /> : templates.length ? (
          <ul className={GRID}>
            {templates.map((template) => (
              <Card
                key={template.id}
                id={template.id}
                name={template.name}
                line={about(template).short}
                action="Use"
                onOpen={() => setOpen({ template })}
                picture={<TemplatePicture template={template} siteTokens={siteTokens} ratio={RATIO} />}
              >
                <button type="button" onClick={() => remove(template)} aria-label={`Delete ${template.name}`} title="Delete" className="relative z-10 shrink-0 w-10 h-10 flex items-center justify-center rounded-base text-muted transition-colors hover:bg-danger-light hover:text-danger"><Trash2 className="w-4 h-4" /></button>
              </Card>
            ))}
          </ul>
        ) : (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-card border border-dashed border-border-strong px-5 py-4">
            <LayoutTemplate className="w-6 h-6 shrink-0 text-muted" aria-hidden="true" />
            <p className="flex-1 min-w-[220px] text-sm text-muted">None yet. Open a page in the editor, and choose <strong className="font-semibold text-text-base">Save as template</strong> in its ⋯ menu.</p>
            <Link to="/hub-admin/web/pages" className="btn-secondary">Go to Pages</Link>
          </div>
        )}
      </section>

      <section aria-labelledby="system-templates" className="mt-10">
        <h2 id="system-templates" className="text-base font-semibold text-text-base">System templates</h2>
        <p className="mt-0.5 mb-4 text-sm text-muted">What visitors see when there is no page to show.</p>
        {system.failed ? <Failed onRetry={system.load}>Couldn’t load the system templates.</Failed> : !system.data ? <Waiting cards={2} /> : (
          <ul className={GRID}>
            {SYSTEM.map(({ which, name, when }) => (
              <Card
                key={which}
                id={which}
                name={name}
                line={when}
                sign={which === 'homeDraft' && homeOffline && 'Visitors see this now'}
                action="Edit"
                onOpen={() => setOpen({ which })}
                picture={<PagePicture ratio={RATIO} pageWidth={1000}><SystemPage which={which} look={system.data[which]} className="h-full" /></PagePicture>}
              />
            ))}
          </ul>
        )}
      </section>

      {editing && (
        <SystemPageWindow
          key={open.which}
          {...editing}
          saved={system.data[open.which]}
          onSave={(look) => saveSystem(open.which, look)}
          onClose={() => setOpen(null)}
          confirmDiscard={() => confirmDialog({ title: 'Discard your changes?', message: 'This page has changes that aren’t saved yet.', confirmLabel: 'Discard', cancelLabel: 'Keep editing', variant: 'warning' })}
        />
      )}
      {open?.template && (
        <TemplateWindow
          key={open.template.id}
          template={open.template}
          about={about(open.template).long}
          pages={Array.isArray(pages.data) ? pages.data : []}
          siteTokens={siteTokens}
          onClose={() => setOpen(null)}
        />
      )}

      {ConfirmDialogMount}
      {ToastMount}
    </div>
  );
}
