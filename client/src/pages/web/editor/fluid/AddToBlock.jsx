/**
 * AddToBlock — "+ Add …" in a block's bar: what the block can still get
 * (blockAdds.js). One thing has a button with its name, several share a menu.
 *
 * `extras`: more to offer, { label, Icon, onSelect }.
 * `onAdd(offer)`: put one more in a list.
 */
import { useSyncExternalStore } from 'react';
import { CaseUpper, Heading, Image as ImageIcon, Mic, Plus, RectangleHorizontal, SquarePlus, Subtitles, Text } from 'lucide-react';
import EditorMenu from '../EditorMenu.jsx';
import { TEXT_BUTTON } from './pageControls.js';

const ICONS = { image: ImageIcon, eyebrow: CaseUpper, title: Heading, artist: Mic, caption: Subtitles, buttonText: RectangleHorizontal, button2Text: RectangleHorizontal };
const bare = (label) => { const word = label.replace(/^Add /, ''); return word.charAt(0).toUpperCase() + word.slice(1); };

export default function AddToBlock({ adds, extras = [], onAdd, compact = false }) {
  const offered = useSyncExternalStore(adds.subscribe, adds.list);
  const items = [
    ...offered.filter((o) => o.add).map((o) => ({ label: bare(o.label), Icon: SquarePlus, onSelect: () => onAdd(o) })),
    ...extras,
    ...offered.filter((o) => !o.add).map((o) => ({ label: bare(o.label), Icon: ICONS[o.kind.split('.').pop()] || Text, onSelect: () => adds.open(o.kind) })),
  ];
  if (!items.length) return null;
  const plus = <Plus className="h-4 w-4" aria-hidden="true" />;
  if (items.length === 1) {
    const [{ label, onSelect }] = items;
    const name = `Add ${label.charAt(0).toLowerCase()}${label.slice(1)}`;
    return (
      <button type="button" onClick={onSelect} aria-label={name} title={compact ? name : undefined} className={TEXT_BUTTON} data-add-to-block="">
        {plus} {compact ? 'Add' : name}
      </button>
    );
  }
  return (
    <EditorMenu label="Add to this block" title="Add something to this block" items={items} align="left" className={TEXT_BUTTON}>
      {plus} Add
    </EditorMenu>
  );
}
