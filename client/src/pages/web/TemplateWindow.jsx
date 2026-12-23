/**
 * The window of a page template: all of it to look through, and the page to use
 * it on. A new page unless another one is chosen, so nothing is lost by accident.
 * Then the page opens in the editor.
 */
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import api from '../../utils/api';
import { LABEL } from './Choice.jsx';
import { slugify } from './menuLinks';
import { menuRows } from './menuPlaces';
import { TemplatePicture } from './PagePicture.jsx';
import { addressOf, isMenuOnly, nameOf } from './pageQuestions';
import PreviewWindow from './PreviewWindow.jsx';

const NEW = '';

export default function TemplateWindow({ template, about, pages, siteTokens, onClose }) {
  const navigate = useNavigate();
  const [target, setTarget] = useState(NEW); // the address of a page
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [startInName] = useState(() => window.matchMedia('(hover: hover)').matches);
  const made = useRef(null); // the new page, if only filling it failed
  const choices = menuRows(pages).filter((row) => row.page && !isMenuOnly(row.page)).map((row) => row.page);
  const chosen = choices.find((page) => page.slug === target);

  const submit = async () => {
    setError('');
    if (!chosen && !name.trim()) {
      setError('Give the new page a name.');
      document.getElementById('template-page-name')?.focus();
      return;
    }
    setBusy(true);
    try {
      let slug = target;
      if (!chosen) {
        const title = name.trim();
        slug = made.current || slugify(title) || `page-${Date.now().toString(36)}`;
        if (!made.current) await api.post('/web/pages', { slug, title, navLabel: title, isPublished: false });
        made.current = slug;
      }
      await api.post(`/web/page-templates/${template.id}/apply/${slug}`);
      navigate(`/hub-admin/web/editor/${slug}`);
    } catch (e) {
      setBusy(false);
      setError(e?.response?.data?.error || (chosen ? 'Couldn’t use the template. The page is still as it was.' : 'Couldn’t make the page. Please try again.'));
    }
  };

  return (
    <PreviewWindow
      title={template.name}
      error={error}
      busy={busy}
      action={busy ? 'One moment…' : chosen ? 'Replace and open' : 'Make the page'}
      onSubmit={submit}
      onClose={onClose}
      pictureLabel="The whole template"
      picture={<TemplatePicture template={template} siteTokens={siteTokens} />}
    >
      <p className="text-sm text-muted">{about}</p>
      <label className="block">
        <span className={LABEL}>Use it for</span>
        <select value={target} onChange={(event) => { setTarget(event.target.value); setError(''); }} className="input-field h-[46px]">
          <option value={NEW}>A new page</option>
          {choices.length > 0 && (
            <optgroup label="In place of what is on">
              {choices.map((page) => <option key={page.id} value={page.slug}>{`${nameOf(page)} (${addressOf(page)}${page.isPublished ? '' : ', draft'})`}</option>)}
            </optgroup>
          )}
        </select>
      </label>
      {chosen ? (
        <p role="status" className="flex items-start gap-2 rounded-base p-3 text-[13px] bg-warning-light text-warning-strong">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>What is on “{nameOf(chosen)}” now goes to its version history.{chosen.isPublished && ' Visitors keep seeing it until you publish the page.'}</span>
        </p>
      ) : (
        <label className="block">
          <span className={LABEL}>Name of the new page</span>
          <input id="template-page-name" type="text" value={name} onChange={(event) => setName(event.target.value)} data-autofocus={startInName || undefined} maxLength={120} className="input-field h-[46px] !text-base font-semibold" />
        </label>
      )}
    </PreviewWindow>
  );
}
