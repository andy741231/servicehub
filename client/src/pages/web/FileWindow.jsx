/**
 * The window of one file: all of it to look at (or to play), its name, where the
 * website shows it, and what can be done with it.
 */
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Check, ChevronRight, Copy, ExternalLink, FileText, ImageOff, LayoutTemplate, Mail, Menu, Pencil, Trash2, X } from 'lucide-react';
import api from '../../utils/api';
import { AccessibleModal } from '../../components/Dialog';
import { LABEL } from './Choice.jsx';
import HeaderFooterIcon from './HeaderFooterIcon.jsx';
import { KINDS, elsewhere, formatOf, isUsed, kindOf, nameParts, placeName, placeNote, placePath, sizeText } from './files.js';

const PLACE_ICONS = { page: FileText, headerFooter: HeaderFooterIcon, menu: Menu, template: LayoutTemplate };
const capital = (words) => words[0].toUpperCase() + words.slice(1);

/** All of it: a picture whole, a video or sound to play, a document by its kind. */
function Whole({ file, onSize }) {
  const [broken, setBroken] = useState(false);
  const kind = kindOf(file);
  const fit = 'max-h-full max-w-full rounded-md';
  const lost = () => setBroken(true);
  if (kind === 'image' && !broken) return <img src={file.preview || file.url} alt={file.originalName} onError={lost} onLoad={(e) => onSize(`${e.target.naturalWidth} × ${e.target.naturalHeight}`)} className={`${fit} ${file.mimeType === 'image/jpeg' ? '' : 'see-through'}`} />;
  if (kind === 'video' && !broken) return <video src={file.preview || file.url} controls playsInline preload="metadata" onError={lost} onLoadedMetadata={(e) => onSize(`${e.target.videoWidth} × ${e.target.videoHeight}`)} className={fit} />;
  const Icon = broken ? ImageOff : KINDS[kind].Icon;
  return (
    <div className="flex w-full flex-col items-center gap-4 text-muted">
      <Icon className="h-16 w-16" strokeWidth={1.2} aria-hidden="true" />
      {kind === 'audio' && !broken
        ? <audio src={file.url} controls preload="metadata" onError={lost} className="w-full max-w-sm" />
        : <span className="text-sm font-bold tracking-wide">{broken ? 'This file can’t be shown' : formatOf(file)}</span>}
    </div>
  );
}

/** The name is the title of the window: click it to change it. Its ending stays. */
function Name({ file, onRename }) {
  const [base, ending] = nameParts(file.originalName);
  const [text, setText] = useState(base);
  const saving = useRef(null);
  const save = async () => {
    let name = text.trim();
    if (ending && name.toLowerCase().endsWith(ending.toLowerCase())) name = name.slice(0, -ending.length).trim(); // typed or pasted with it
    if (saving.current === name) return;
    if (!name || name === base) { setText(base); return; }
    saving.current = name;
    if (!await onRename(name + ending)) setText(base);
    saving.current = null;
  };
  // Also when the window is shut with the cursor still in it.
  const latest = useRef(save);
  latest.current = save;
  useEffect(() => () => { latest.current(); }, []);
  return (
    <label className="group/name flex min-w-0 flex-1 cursor-text items-baseline text-lg font-bold text-text-base">
      <span className="relative min-w-[2ch]">
        <span className="invisible block overflow-hidden whitespace-pre border border-transparent py-1 pl-1.5 pr-[3px]" aria-hidden="true">{text || ' '}</span>
        <input
          type="text"
          value={text}
          aria-label="Name"
          maxLength={180}
          spellCheck={false}
          onChange={(e) => setText(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === 'Enter') save();
            if (e.key === 'Escape' && text !== base) { e.stopPropagation(); setText(base); } // the name, not the window
          }}
          className="absolute inset-0 w-full rounded-md border border-transparent bg-transparent py-1 pl-1.5 pr-px group-hover/name:border-border-strong focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
        />
      </span>
      <span className="shrink-0 font-medium text-muted">{ending}</span>
      <Pencil className="ml-2 h-3.5 w-3.5 shrink-0 self-center text-muted" aria-hidden="true" />
    </label>
  );
}

export default function FileWindow({ file, onRename, onDelete, onClose }) {
  const [size, setSize] = useState(''); // 1600 × 900
  const [use, setUse] = useState({ usedOn: file.usedOn });
  const [copied, setCopied] = useState(false);
  const [problem, setProblem] = useState('');
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  // The pages are known already; this adds the emails and forms it was pasted into.
  useEffect(() => {
    let open = true;
    api.get(`/web/assets/${file.id}/use`).then(({ data }) => { if (open) setUse(data); }).catch(() => {});
    return () => { open = false; };
  }, [file.id]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(new URL(file.url, window.location.origin).href);
      setProblem('');
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2500);
    } catch { setProblem('Your browser didn’t let us copy the link. Press Open, and copy it from the address bar.'); }
  };

  const row = 'flex min-h-[42px] items-center gap-3 rounded-base px-2.5 text-sm';
  const action = 'btn-secondary min-h-[42px] flex-1';
  return (
    <AccessibleModal onClose={onClose} label={file.originalName} maxWidth="max-w-[1080px]">
      <div className="flex max-h-[94vh] flex-col">
        <div className="flex shrink-0 items-center gap-2 border-b border-border py-2 pl-3 pr-2 sm:pl-5">
          <Name file={file} onRename={onRename} />
          <button type="button" data-autofocus="" onClick={onClose} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-base text-muted hover:bg-surface-raised" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        <div className="flex min-h-0 flex-col overflow-y-auto lg:flex-row lg:overflow-visible">
          <div className="flex h-[38vh] shrink-0 items-center justify-center bg-[hsl(var(--editor-desk))] p-4 sm:p-6 lg:h-[min(600px,72vh)] lg:min-w-0 lg:flex-1 lg:shrink">
            <Whole file={file} onSize={setSize} />
          </div>
          <div className="flex flex-col gap-5 border-border p-4 sm:p-6 lg:w-[340px] lg:shrink-0 lg:overflow-y-auto lg:border-l">
            <p className="text-sm leading-6 text-muted">
              {[formatOf(file), size, sizeText(file.size)].filter(Boolean).join(' · ')}
              <br />Added {new Date(file.createdAt).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}
            </p>
            <div>
              <h3 className={LABEL}>Used on</h3>
              {isUsed(use) ? (
                <ul className="-mx-2.5">
                  {use.usedOn.map((place) => {
                    const Icon = PLACE_ICONS[place.kind];
                    return (
                      <li key={`${place.kind} ${place.slug || place.title}`}>
                        <Link to={placePath(place)} className={`${row} text-text-base hover:bg-surface-raised focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary`}>
                          <Icon className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                          <span className="min-w-0 flex-1 truncate font-medium">{capital(placeName(place))}</span>
                          <span className="shrink-0 text-[13px] text-muted">{placeNote(place)}</span>
                          <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                        </Link>
                      </li>
                    );
                  })}
                  {elsewhere(use).map((words) => <li key={words} className={`${row} text-text-base`}><Mail className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />{words}</li>)}
                </ul>
              ) : <p className="text-sm text-muted">Nothing yet.</p>}
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={copy} className={action}>{copied ? <><Check className="h-4 w-4 text-success" />Copied</> : <><Copy className="h-4 w-4" />Copy link</>}</button>
              <span role="status" className="sr-only">{copied ? 'Copied' : ''}</span>
              <a href={file.url} target="_blank" rel="noreferrer" className={action}><ExternalLink className="h-4 w-4" />Open</a>
            </div>
            {problem && <p role="alert" className="flex items-start gap-2 rounded-base bg-danger-light p-3 text-[13px] text-danger-strong"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{problem}</p>}
            <button type="button" onClick={() => onDelete(use)} className="btn-ghost -ml-3 min-h-[42px] self-start text-danger lg:mt-auto"><Trash2 className="h-4 w-4" />Delete</button>
          </div>
        </div>
      </div>
    </AccessibleModal>
  );
}
