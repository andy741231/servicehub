/** How a menu can look when it opens: a small picture of each, with its name. */
import Drawing, { box } from './Drawing';

export const MENU_STYLES = [['flyout', 'Simple list'], ['mega', 'Mega menu'], ['tabs', 'Tabs']];

const BAR = 'M8 11h12M54 11h12M75 11h12'; // a menu bar; its open item is a mark
const PICTURES = {
  flyout: { panel: box(26, 19, 36, 38, 3), lines: BAR, marks: 'M28 11h17M33 29h21M33 38h15M33 47h19' },
  mega: { panel: box(5, 19, 86, 38, 3), lines: `${BAR}M13 39h15M13 48h11M40 39h15M40 48h13M67 39h15M67 48h10`, marks: 'M28 11h17M13 29h13M40 29h13M67 29h13' },
  tabs: { panel: box(5, 19, 86, 38, 3), lines: `${BAR}M14 41h16M14 49h13`, marks: 'M28 11h17M47 30h34M47 39h26M47 48h30', solid: box(10, 24, 26, 10, 3) },
};

export default function MenuStyleChoice({ label, value, onChange }) {
  return (
    <div role="group" aria-label={label} className="flex gap-2">
      {MENU_STYLES.map(([id, name]) => {
        const on = value === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(id)}
            className={`flex-1 min-w-0 flex flex-col items-center gap-1.5 px-2 pt-2.5 pb-2 rounded-base border text-[13px] leading-tight transition-colors ${on
              ? 'border-primary ring-1 ring-primary bg-primary-light font-semibold text-primary-strong'
              : 'border-border bg-surface text-text-base hover:border-border-strong hover:bg-surface-raised'}`}
          >
            <Drawing layers={PICTURES[id]} className="w-full max-w-[84px] aspect-[3/2]" />
            {name}
          </button>
        );
      })}
    </div>
  );
}
