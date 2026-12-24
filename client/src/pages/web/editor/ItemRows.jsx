/**
 * The items of a list setting (slides, cards, questions, links): each row has a
 * picture of its item, the name or one field, and ⋯ for the rest. Drag a row by
 * its grip to another place.
 */
import { Fragment, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, GripVertical, Image as ImageIcon, MoreHorizontal, Plus, Trash2 } from 'lucide-react';
import { ICON_MAP } from '../../../site/iconRegistry';
import EditorMenu from './EditorMenu';
import { labelCls } from './inspectorControls';
import { changeItem, whereIs } from './pageChanges';
import useRowDrag from './useRowDrag';

const frame = 'flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[8px]';
/** { image } its photo (or the place for one) · { icon } · { text } a number, a date */
function ItemPicture({ image, icon, text }) {
  const Icon = ICON_MAP[icon];
  if (Icon) return <span className={`${frame} bg-surface-tertiary text-primary`} aria-hidden="true"><Icon className="h-[18px] w-[18px]" /></span>;
  if (text) return <span className={`${frame} bg-surface-tertiary px-0.5 text-center font-bold text-primary ${String(text).length > 3 ? 'text-[9.5px] leading-[11px]' : 'text-[13px]'}`} aria-hidden="true">{text}</span>;
  if (image) return <img src={image} alt="" className={`${frame} border border-border object-cover`} />;
  return <span className={`${frame} border border-dashed border-border-strong text-subtle`} aria-hidden="true"><ImageIcon className="h-4 w-4" /></span>;
}

/**
 *  onChange gets a function: the list as it is now → the new list
 *  one      what one item is called: "slide"
 *  make     → a new item, for the Add button under the list
 *  nameOf   (item, i) → its name
 *  picture  (item, i) → an ItemPicture, an element, or null for none
 *  line     (item, i, update) → a field in the row instead of the name
 *  details  (item, i, update) → what opens under the row
 *  note     (item, i) → a word after the name
 *  fixed    always these, in this order: nothing to drag, add or remove
 */
export default function ItemRows({ label, hint, items, onChange, one = 'item', make, nameOf, picture, line, details, note, fixed = false }) {
  const [open, setOpen] = useState(-1); // one at a time
  const move = (from, to) => {
    onChange((now = []) => {
      const next = [...now];
      next.splice(to, 0, ...next.splice(from, 1));
      return next;
    });
    if (open === from) setOpen(to); else setOpen(-1);
  };
  const drag = useRowDrag(move);
  const dropLine = <li className="h-0.5 rounded-full bg-primary" data-drop-line="" aria-hidden="true" />;
  return (
    <div role="group" aria-label={label}>
      <div className={`${labelCls} mb-1.5`}>{label}</div>
      {hint && items.length > 0 && <p className="-mt-1 mb-2 text-[11.5px] text-subtle">{hint}</p>}
      {items.length > 0 && (
        <ul className="space-y-1.5" {...(fixed ? {} : drag.list)}>
          {items.map((item, i) => {
            const name = nameOf(item, i) || `${one[0].toUpperCase()}${one.slice(1)} ${i + 1}`;
            const update = (patch) => onChange(changeItem(items, i, patch));
            const art = picture?.(item, i);
            const isOpen = !!details && open === i;
            return (
              <Fragment key={i}>
                {drag.gap === i && dropLine}
                <li {...(fixed ? {} : { 'data-drag-row': '', ...drag.row(i) })} className={`rounded-[10px] border ${isOpen ? 'border-border-strong' : 'border-border'} ${drag.from === i ? 'opacity-40' : ''}`}>
                  <div className={`flex min-h-[46px] items-center gap-1.5 pr-1 ${fixed ? 'pl-1.5' : ''}`}>
                    {!fixed && <span {...drag.grip(i)} className="flex h-9 w-5 shrink-0 cursor-grab items-center justify-center text-subtle" title="Drag to another place" aria-hidden="true"><GripVertical className="h-3.5 w-3.5" /></span>}
                    {art && (art.type ? art : <ItemPicture {...art} />)}
                    {line && <div className="min-w-0 flex-1">{line(item, i, update)}</div>}
                    {!line && details && (
                      <button type="button" onClick={() => setOpen(isOpen ? -1 : i)} aria-expanded={isOpen} className="flex min-w-0 flex-1 items-center gap-1 self-stretch rounded px-1 text-left text-[13px] text-text-base focus:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                        <span className="min-w-0 flex-1 truncate" title={name}>{name}</span>
                        {note?.(item, i) && <span className="shrink-0 text-xs font-medium text-primary">{note(item, i)}</span>}
                        <ChevronDown className={`h-4 w-4 shrink-0 text-muted transition-transform ${isOpen ? '' : '-rotate-90'}`} aria-hidden="true" />
                      </button>
                    )}
                    {!line && !details && <span className="min-w-0 flex-1 truncate px-1 text-[13px] text-text-base" title={name}>{name}</span>}
                    {!fixed && <EditorMenu
                      label={`More for ${name}`}
                      title="More"
                      className="flex h-8 w-7 items-center justify-center rounded-md text-muted hover:bg-surface-raised hover:text-text-base focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      items={[
                        { label: 'Move up', Icon: ArrowUp, disabled: i === 0, onSelect: () => move(i, i - 1) },
                        { label: 'Move down', Icon: ArrowDown, disabled: i === items.length - 1, onSelect: () => move(i, i + 1) },
                        { separator: true },
                        { label: `Remove ${one}`, Icon: Trash2, danger: true, onSelect: () => { onChange((now = []) => now.filter((_, j) => j !== whereIs(items, now, i))); setOpen(-1); } },
                      ]}
                    >
                      <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                    </EditorMenu>}
                  </div>
                  {isOpen && <div className="space-y-4 border-t border-border p-3">{details(item, i, update)}</div>}
                </li>
              </Fragment>
            );
          })}
          {drag.gap === items.length && dropLine}
        </ul>
      )}
      {!items.length && !make && <p className="text-xs text-subtle">None yet. Add one on the page.</p>}
      {make && (
        <button type="button" onClick={() => { onChange((now) => [...(now || []), make()]); if (details) setOpen(items.length); }} className={`flex h-10 w-full items-center justify-center gap-1.5 rounded-[10px] border border-dashed border-border-strong text-[13px] font-medium text-primary hover:bg-surface-raised focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${items.length ? 'mt-1.5' : ''}`}>
          <Plus className="h-4 w-4" aria-hidden="true" /> Add {/^[aeiou]/.test(one) ? 'an' : 'a'} {one}
        </button>
      )}
    </div>
  );
}
