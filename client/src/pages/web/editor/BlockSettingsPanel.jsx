/**
 * The settings of a block: what can't be changed on the page itself — links,
 * styles, on/off, the order of a list. Which ones each block has, and how a
 * choice is shown, is in blockSettingsData.js.
 *
 * Text, pictures and button labels are edited on the block (siteEditBridge.jsx).
 */
import { useEffect, useState } from 'react';
import { ChevronDown, Link2, MousePointerClick } from 'lucide-react';
import api from '../../../utils/api';
import { SOCIAL_NETWORKS } from '../../../site/NewBlocks';
import { BLOCK_SETTINGS, change, chosen } from './blockSettingsData';
import { ChoiceField, ColorField, CommitInput, Group, SliderField, Switch, inputCls, labelCls, useLookColor } from './inspectorControls';
import { ButtonStyleField, DarkenField, HoverEffectField, TableThemeField } from './previewFields';
import EditorMenu from './EditorMenu';
import IconPicker from './IconPicker';
import ImageField from './ImageField';
import ItemRows from './ItemRows';
import { LinkInput } from './LinkPicker';

/** Raw code (embed block): kept exactly as typed — committed on blur. */
function CodeInput({ value, onCommit, placeholder, label }) {
  const [text, setText] = useState(value || '');
  useEffect(() => { setText(value || ''); }, [value]);
  return (
    <textarea
      className="mt-1 w-full resize-y rounded-md border border-border bg-surface px-2.5 py-2 font-mono text-xs leading-relaxed text-text-base focus:outline-none focus:ring-2 focus:ring-primary"
      rows={8}
      spellCheck={false}
      value={text}
      placeholder={placeholder}
      aria-label={label}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => { if (text !== (value || '')) onCommit(text); }}
    />
  );
}

/** An address on this site or elsewhere; the site's pages are listed under it. */
function LinkField({ label, value, placeholder, onChange, hideLabel = false }) {
  return (
    <label className={labelCls}>{!hideLabel && label}
      <span className={`relative block ${hideLabel ? '' : 'mt-1'}`}>
        <Link2 className="pointer-events-none absolute left-2.5 top-[18px] z-10 h-3.5 w-3.5 -translate-y-1/2 text-subtle" aria-hidden="true" />
        <LinkInput className={`${inputCls} !pl-8`} value={value} placeholder={placeholder} aria-label={hideLabel ? label : undefined} onChange={onChange} />
      </span>
    </label>
  );
}

/** One of the block's own colours. Left at "default" it shows the one in use. */
function LookColorField({ field, value, blockId, content, onCommit }) {
  const inUse = useLookColor(blockId, field.look, JSON.stringify([value, content.theme, content.accentColor, content.iconColor, content[field.key]]));
  return <ColorField label={field.label} value={value} inherited={inUse} onCommit={onCommit} />;
}

/** Links to the church's pages elsewhere: pick the network by its sign. */
function SocialField({ field, links, onChange }) {
  const sign = (key) => ({ className }) => <svg viewBox="0 0 24 24" className={className} aria-hidden="true">{SOCIAL_NETWORKS[key].path}</svg>;
  return (
    <ItemRows
      label={field.label}
      one="link"
      items={links}
      onChange={onChange}
      make={() => ({ network: 'website', url: '' })}
      nameOf={(l) => SOCIAL_NETWORKS[l.network]?.name}
      picture={(l, i) => {
        const now = SOCIAL_NETWORKS[l.network] || SOCIAL_NETWORKS.website;
        return (
          <EditorMenu
            key="network"
            align="left"
            label={`Link ${i + 1} goes to: ${now.name}`}
            title={now.name}
            className="flex h-9 shrink-0 items-center gap-0.5 rounded-full bg-primary pl-2 pr-1 text-primary-foreground hover:bg-primary-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            items={Object.entries(SOCIAL_NETWORKS).map(([key, { name }]) => ({ label: name, Icon: sign(key), onSelect: () => onChange(links.map((it, j) => (j === i ? { ...it, network: key } : it))) }))}
          >
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" aria-hidden="true">{now.path}</svg>
            <ChevronDown className="h-3 w-3" aria-hidden="true" />
          </EditorMenu>
        );
      }}
      line={(l, i, update) => (
        <input
          className={inputCls}
          value={l.url || ''}
          placeholder={l.network === 'email' ? 'name@example.org' : 'https://…'}
          aria-label={`Address of ${SOCIAL_NETWORKS[l.network]?.name || 'the link'}`}
          onChange={(e) => update({ url: e.target.value })}
        />
      )}
    />
  );
}

/**
 * Pick a form from the Hub's Forms app (GET /api/forms). Stores its id (the
 * stable key; slugs live inside each form) and title for display.
 */
function HubFormField({ label, value, onPick }) {
  const [forms, setForms] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    api.get('/forms')
      .then(({ data }) => { if (alive) setForms((data?.forms || data || []).map((f) => ({ id: f.id, title: f.title || 'Untitled form' }))); })
      .catch(() => { if (alive) { setForms([]); setError('Could not load forms.'); } });
    return () => { alive = false; };
  }, []);
  const missing = value && forms && !forms.some((f) => f.id === value);
  return (
    <div>
      <label className={labelCls}>{label}
        <select
          className={`${inputCls} mt-1`}
          value={value || ''}
          disabled={!forms}
          onChange={(e) => { const f = forms.find((x) => x.id === e.target.value); onPick(f ? { formId: f.id, formTitle: f.title } : { formId: undefined, formTitle: undefined }); }}
        >
          <option value="">{forms ? 'No form' : 'Loading forms…'}</option>
          {(forms || []).map((f) => <option key={f.id} value={f.id}>{f.title}</option>)}
        </select>
      </label>
      {missing && <p className="mt-1 text-xs text-danger" role="alert">The chosen form was deleted — pick another.</p>}
      {error && <p className="mt-1 text-xs text-danger" role="alert">{error}</p>}
      <p className="mt-1.5 text-xs text-subtle">
        What people send is under Forms → Submissions. <a href="/hub-admin/forms" target="_blank" rel="noreferrer" className="text-primary hover:underline">Make or change a form</a>
      </p>
    </div>
  );
}

const PREVIEWS = { button: ButtonStyleField, table: TableThemeField, effect: HoverEffectField };

/** A list in the block, with the settings of each item (`itemFields`). */
function ListField({ field: f, items, onChange, content, blockId }) {
  const line = f.line && f.itemFields.find((x) => x.key === f.line);
  return (
    <ItemRows
      label={f.label}
      hint={f.hint}
      one={f.one}
      make={f.make}
      items={items}
      onChange={onChange}
      nameOf={f.summary}
      picture={f.picture && ((item, i) => f.picture(item, i, content))}
      line={line && ((item, i, update) => (
        <input className={inputCls} value={item[line.key] || ''} placeholder={line.placeholder} aria-label={`${line.label} of ${f.one} ${i + 1}`} onChange={(e) => update({ [line.key]: e.target.value })} />
      ))}
      details={f.itemFields && !line ? (item, i, update) => <Fields key={i} fields={f.itemFields} of={item} content={content} blockId={blockId} update={update} /> : undefined}
    />
  );
}

/**
 * One setting. `of` holds its value: the block's content, or an item of a list
 * in it (`content` is always the block's). `update(patch)` changes it.
 */
function Field({ field: f, of, content, blockId, update }) {
  const value = f.read ? f.read(of) : of[f.key];
  const set = (v) => update(change(f, v, of));
  switch (f.type) {
    case 'image':
    case 'media': {
      const cropped = f.focus && (f.focus.when ? f.focus.when(of) : true);
      return <ImageField kind={f.kind} label={f.label} value={value} standIn={f.standIn && of[f.standIn]} onChange={set} focus={cropped ? f.focus.read(of) : undefined} onFocus={cropped ? (p) => update(f.focus.write(p)) : undefined} />;
    }
    case 'select': {
      const Shown = PREVIEWS[f.preview] || ChoiceField;
      return <Shown label={f.label} options={f.options} value={chosen(f, of)} onChange={set} photo={f.photo?.(content)} />;
    }
    case 'darken':
      return <DarkenField label={f.label} value={f.read(of)} photo={f.photo?.(content)} onChange={set} />;
    case 'checkbox':
      return <Switch label={f.label} checked={chosen(f, of)} onChange={set} />;
    case 'range':
      return <SliderField label={f.label} value={value} inherited={chosen(f, {})} min={f.min} max={f.max} step={f.step} unit={f.unit} ends={f.ends} resettable={false} onCommit={set} />;
    case 'color':
      return <LookColorField field={f} value={value} blockId={blockId} content={content} onCommit={set} />;
    case 'icon':
      return <div><div className={labelCls}>{f.label}</div><IconPicker value={value} fallback={f.default} onChange={set} label={f.label} /></div>;
    case 'list':
      return <ListField field={f} items={value || []} onChange={set} content={content} blockId={blockId} />;
    case 'social':
      return <SocialField field={f} links={value || []} onChange={set} />;
    case 'hubForm':
      return <HubFormField label={f.label} value={of.formId} onPick={update} />;
    case 'code':
      return <label className={labelCls}>{f.label}<CodeInput value={value} placeholder={f.placeholder} label={f.label} onCommit={set} /></label>;
    case 'number':
      return <label className={labelCls}>{f.label}<CommitInput type="number" min={f.min} max={f.max} value={value ?? f.default} placeholder={f.placeholder} onCommit={set} /></label>;
    case 'link':
      return <LinkField label={f.label} value={value} placeholder={f.placeholder} onChange={set} />;
    default:
      return (
        <label className={labelCls}>{f.label}
          <input className={`${inputCls} mt-1`} value={value || ''} placeholder={f.placeholder} onChange={(e) => set(e.target.value)} />
          {f.hint && <span className="mt-1 block text-[11.5px] font-normal text-subtle">{f.hint}</span>}
        </label>
      );
  }
}

/**
 * Settings in order: loose ones first, then a collapsible group per `group`
 * name (the first one open if there is nothing before it). `middle` goes
 * between the two, `groups` follows the groups.
 */
function Fields({ fields, of, content = of, blockId, update, middle = null, groups = null }) {
  const shown = fields.filter((f) => !f.showWhen || f.showWhen(of, content));
  const loose = shown.filter((f) => !f.group);
  const names = [...new Set(shown.filter((f) => f.group).map((f) => f.group))];
  const draw = (f) => <Field key={f.key} field={f} of={of} content={content} blockId={blockId} update={update} />;
  return (
    <>
      {loose.map(draw)}
      {middle}
      {(names.length > 0 || groups) && (
        <div>
          {names.map((name, i) => (
            <Group key={name} remember title={name} defaultOpen={i === 0 && !loose.length && !middle?.length}>
              {shown.filter((f) => f.group === name).map(draw)}
            </Group>
          ))}
          {groups}
        </div>
      )}
    </>
  );
}

// Blocks without words of their own on the page.
const NO_PAGE_TEXT = new Set(['image', 'map', 'embed', 'embed-url', 'audio', 'form', 'social', 'search']);

/**
 * One tab's settings for a block. `middle` (Design tab) goes between the
 * loose fields and the collapsible groups; `groups` follows those.
 */
export function BlockSettingsFields({ block, tab = 'content', onUpdateContent, middle = null, groups = null }) {
  const fields = (BLOCK_SETTINGS[block.type] || []).filter((f) => (f.tab || 'content') === tab);
  if (!fields.length && !middle?.length && !groups) return null;
  return (
    <div className="space-y-4">
      {tab === 'content' && !NO_PAGE_TEXT.has(block.type) && (
        <p className="flex items-center gap-1.5 text-xs text-subtle"><MousePointerClick className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> Click text on the page to change it.</p>
      )}
      <Fields fields={fields} of={block.content || {}} blockId={block.id} update={onUpdateContent} middle={middle} groups={groups} />
    </div>
  );
}
