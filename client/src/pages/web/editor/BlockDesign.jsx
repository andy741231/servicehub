/**
 * Design tab of a block: its own look first (from blockSettingsData, tab
 * "design"), then the few shared controls that matter for this kind of block,
 * then the rest in collapsed groups. Which is which: blockPanelRules.js.
 */
import { BlockSettingsFields } from './BlockSettingsPanel';
import { designLayout, designChanged, AREA_BLOCKS } from './blockPanelRules';
import { paintsOwnPhoto } from './editorUtils';
import {
  AlignField, AnimationField, ColorField, ContrastCheck, Group, SliderField, Segmented, ShadowField,
  inputCls, labelCls, useBlockLook,
} from './inspectorControls';

const WEIGHTS = [['', 'Default'], ['400', 'Regular'], ['500', 'Medium'], ['600', 'Semibold'], ['700', 'Bold'], ['800', 'Extra bold']];
const FONTS = [['', 'Default'], ['heading', 'Site heading font'], ['body', 'Site body font'], ['serif', 'Site serif font']];
const APPEAR = [['', 'Fade up'], ['fade', 'Fade'], ['zoom', 'Zoom in'], ['slide', 'Slide in'], ['none', 'None']];
const HOVER = [['', 'None'], ['grow', 'Grow'], ['lift', 'Lift'], ['glow', 'Glow'], ['dim', 'Dim']];
const BORDER_STYLES = [['solid', 'Solid'], ['dashed', 'Dashed'], ['dotted', 'Dotted']];

function Select({ label, value, options, onChange }) {
  return (
    <label className={labelCls}>{label}
      <select className={`${inputCls} mt-1`} value={value || ''} onChange={(e) => onChange(e.target.value || undefined)}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}

export default function BlockDesign({ block, onUpdateContent, onStyle }) {
  const st = block.style || {};
  const id = block.id;
  const { top, more: rest } = designLayout(block);
  const look = useBlockLook(id, JSON.stringify([block.style, block.content]));
  const opacityOnTop = top.includes('opacity');
  // Nothing to style yet in a text without a heading.
  const more = rest.filter((c) => c !== 'heading' || look.headingSize || designChanged(block, c));

  const background = <ColorField key="bg" label="Background" value={st.backgroundColor} inherited={look.background} behind={look.behind} onCommit={(v) => onStyle({ backgroundColor: v })} />;
  const spacing = (
    <div key="spacing" className="space-y-3">
      {[['paddingTop', 'Space above'], ['paddingBottom', 'Space below']].map(([k, label]) => (
        <SliderField key={k} label={label} value={st[k]} inherited={look[k]} min={0} max={200} numberMax={400} step={4} blockId={id}
          preview={(el, v) => { el.style[k] = `${v}px`; }} onCommit={(v) => onStyle({ [k]: v })} />
      ))}
    </div>
  );
  const opacity = (
    <SliderField key="opacity" label="Opacity" value={st.opacity} inherited={100} min={10} max={100} step={5} unit="%" blockId={id}
      preview={(el, v) => { el.style.opacity = v / 100; }} onCommit={(v) => onStyle({ opacity: v })} />
  );
  const effects = (
    <div key="effects" role="group" aria-label="Effects" className="space-y-4">
      <SliderField label="Corners" value={st.borderRadius} inherited={look.radius} min={0} max={64} blockId={id}
        preview={(el, v) => { el.style.borderRadius = `${v}px`; el.style.overflow = v ? 'hidden' : ''; }} onCommit={(v) => onStyle({ borderRadius: v })} />
      <ShadowField value={st.shadow} onChange={(v) => onStyle({ shadow: v })} />
      <SliderField label="Border" value={st.borderWidth} inherited={0} min={0} max={12} blockId={id}
        preview={(el, v) => { el.style.borderStyle = st.borderStyle || 'solid'; el.style.borderWidth = `${v}px`; if (!st.borderColor) el.style.borderColor = 'hsl(var(--border-strong))'; }} onCommit={(v) => onStyle({ borderWidth: v })} />
      {st.borderWidth > 0 && (
        <>
          <Segmented label="Border style" value={st.borderStyle || 'solid'} options={BORDER_STYLES} onChange={(v) => onStyle({ borderStyle: v })} />
          <ColorField label="Border color" value={st.borderColor} inherited={look.borderColor} onCommit={(v) => onStyle({ borderColor: v })} />
        </>
      )}
      {!opacityOnTop && opacity}
    </div>
  );

  const controls = {
    background,
    spacing,
    opacity,
    effects,
    textColor: (
      <div key="color" className="space-y-2">
        <ColorField label="Text color" value={st.color} inherited={look.color} onCommit={(v) => onStyle({ color: v })} />
        {!paintsOwnPhoto(block) && <ContrastCheck blockId={id} deps={`${st.color}|${st.backgroundColor}`} />}
      </div>
    ),
    align: <AlignField key="align" value={st.textAlign} inherited={look.align} onChange={(v) => onStyle({ textAlign: v })} />,
    title: (
      <div key="title" role="group" aria-label="Title" className="space-y-3">
        <SliderField label="Title size" value={st.titleFontSize} inherited={look.titleSize} min={12} max={160} blockId={id}
          preview={(el, v) => { const h = el.querySelector('h1'); if (h) h.style.fontSize = `${v}px`; }} onCommit={(v) => onStyle({ titleFontSize: v })} />
        <Select label="Title weight" value={st.titleFontWeight} options={WEIGHTS} onChange={(v) => onStyle({ titleFontWeight: v })} />
        <AlignField label="Title alignment" value={st.titleTextAlign} inherited={look.titleAlign} onChange={(v) => onStyle({ titleTextAlign: v })} />
      </div>
    ),
    heading: (
      <div key="heading" className="space-y-3">
        <SliderField label="Size" value={st.headingFontSize} inherited={look.headingSize} min={12} max={120} blockId={id}
          preview={(el, v) => { el.classList.add('bh-size'); el.style.setProperty('--bh-size', `${v}px`); }} onCommit={(v) => onStyle({ headingFontSize: v })} />
        <div className="grid grid-cols-2 gap-3">
          <Select label="Weight" value={st.headingFontWeight} options={WEIGHTS} onChange={(v) => onStyle({ headingFontWeight: v })} />
          <Select label="Font" value={st.headingFont} options={FONTS} onChange={(v) => onStyle({ headingFont: v })} />
        </div>
      </div>
    ),
    animation: (
      <div key="animation" className="space-y-4">
        <AnimationField kind="appear" label="On appear" value={st.appear} options={APPEAR} onChange={(v) => onStyle({ appear: v })} />
        <AnimationField kind="hover" label="On hover" value={st.hover} options={HOVER} onChange={(v) => onStyle({ hover: v })} />
        <p className="text-[11px] text-subtle">Plays on the site and in Preview; blocks stay still while you edit.</p>
      </div>
    ),
    // The button itself (site/buttonStyle.js), not the area around it.
    button: (
      <div key="button" className="space-y-4">
        <div className="space-y-2">
          <ColorField label="Button color" value={st.buttonBg} inherited={look.buttonBg} onCommit={(v) => onStyle({ buttonBg: v })} />
          <ColorField label="Label color" value={st.buttonColor} inherited={look.buttonColor} onCommit={(v) => onStyle({ buttonColor: v })} />
          {(st.buttonBg || st.buttonColor) && <ContrastCheck blockId={id} target=".public-slider-button" deps={`${st.buttonBg}|${st.buttonColor}|${block.content?.buttonVariant}`} />}
        </div>
        <SliderField label="Corners" value={st.buttonRadius} inherited={look.buttonRadius} min={0} max={32} numberMax={64} blockId={id}
          preview={(el, v) => { const a = el.querySelector('.public-slider-button'); if (a) a.style.borderRadius = `${v}px`; }} onCommit={(v) => onStyle({ buttonRadius: v })} />
        <SliderField label="Outline" value={st.buttonBorderWidth} inherited={look.buttonBorderWidth} min={0} max={8} blockId={id}
          preview={(el, v) => { const a = el.querySelector('.public-slider-button'); if (a) { a.style.borderWidth = `${v}px`; if (!st.buttonBorderColor) a.style.borderColor = 'currentColor'; } }} onCommit={(v) => onStyle({ buttonBorderWidth: v })} />
        {(st.buttonBorderWidth > 0 || st.buttonBorderColor) && <ColorField label="Outline color" value={st.buttonBorderColor} inherited={look.buttonBorderColor || undefined} onCommit={(v) => onStyle({ buttonBorderColor: v })} />}
        <ShadowField value={st.buttonShadow} onChange={(v) => onStyle({ buttonShadow: v })} />
      </div>
    ),
    area: <div key="area" className="space-y-4">{background}{effects}{spacing}</div>,
  };

  const groups = {
    background: 'Background',
    textColor: 'Text color',
    align: 'Text alignment',
    title: 'Title',
    heading: 'Heading',
    effects: AREA_BLOCKS.has(block.type) ? 'Area behind the block' : 'Corners, border and shadow',
    spacing: 'Spacing',
    animation: 'Animation',
    area: block.type === 'button' ? 'Area behind the button' : 'Area behind the block',
  };

  return (
    <>
      {block.type === 'spacer' && (
        <p className="mb-4 text-xs text-subtle">A spacer is empty space. Drag its bottom edge on the page to make it taller or shorter.</p>
      )}
      <BlockSettingsFields
        block={block}
        tab="design"
        onUpdateContent={onUpdateContent}
        middle={top.map((c) => controls[c])}
        groups={more.length > 0 && more.map((c) => (
          <Group key={c} remember title={groups[c]} defaultOpen={false} changed={designChanged(block, c)}>{controls[c]}</Group>
        ))}
      />
    </>
  );
}
