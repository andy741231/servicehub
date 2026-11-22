/**
 * ChromeEditor — the Fluid Engine editing surface for the site header and
 * footer. It reuses the page editor's real machinery so chrome behaves like
 * a page: FluidSection/FluidBlock chrome (select/hover/drag/resize/inline
 * edit), SectionGap add-section pills, the block picker (with the chrome
 * catalog), the in-app block clipboard, and column-mode section layouts.
 *
 * Sections live inside `header.sections` / `footer.sections`; every change
 * goes through `onChange(nextSections)` so the page's dirty tracking and
 * Save/Publish flow are untouched. Unlike the page editor there is no
 * autosave or undo — the page saves explicitly.
 *
 * Props:
 *   chrome      'header' | 'footer' — the wrapper element rendered around
 *               the sections inside the canvas (same element SiteChrome
 *               uses, for parity)
 *   sections    fluid sections from header/footer
 *   onChange    (sections) => void
 *   pageData    { title, nav, siteStyle } — feeds ChromeDataContext + theme
 *   breakpoint  'desktop' | 'tablet' | 'mobile'
 *   styles      header.styles / footer.styles (chrome-element colors)
 *   toast       optional (msg, opts) => void for clipboard feedback
 */
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { Columns3, Paintbrush } from 'lucide-react';
import CanvasFrame from './editor/CanvasFrame.jsx';
import FluidSection from './editor/fluid/FluidSection.jsx';
import SectionGap from './editor/fluid/SectionGap.jsx';
import BlockPicker from './editor/BlockPicker.jsx';
import { ChromeDataContext } from '../../site/ChromeBlocks.jsx';
import { resolveSiteTokens, siteThemeStyle, useSiteFonts } from '../../site/siteTheme';
import {
  BLOCK_TYPES, createBlock, createSection, duplicateSection as duplicateSectionEntity,
  autoStackFluid, isTypingTarget,
} from './editor/editorUtils.js';
import { copyBlocks as copyBlocksToItems, copyStyle, pasteBlocks, BlockClipboardContext } from './editor/blockClipboard.js';
import { applyColumns, restackSection, sectionColumns, columnSpan, shortestColumn, COLUMN_OPTIONS } from './editor/fluid/columnLayout.js';
import ColorPicker from '../../components/ColorPicker.jsx';
import useSiteColorPresets from './useSiteColorPresets.js';

const blockLabel = (type) => BLOCK_TYPES.find((b) => b.id === type)?.name || type;

export default function ChromeEditor({ chrome, sections, onChange, pageData, breakpoint = 'desktop', styles, toast }) {
  const [selectedBlockIds, setSelectedBlockIds] = useState(() => new Set());
  const [selectedSection, setSelectedSection] = useState(null);
  const [hoveredSection, setHoveredSection] = useState(null);
  const [hoveredGap, setHoveredGap] = useState(null);
  const [pickerAt, setPickerAt] = useState(null);
  const [lastAdded, setLastAdded] = useState(null);
  const [blockClip, setBlockClip] = useState(null);
  const [styleClip, setStyleClip] = useState(null);
  const [canvasDoc, setCanvasDoc] = useState(null);

  const siteTokens = useMemo(() => resolveSiteTokens(pageData.siteStyle), [pageData.siteStyle]);
  useSiteFonts(siteTokens, !!pageData.siteStyle);
  const presets = useSiteColorPresets();

  // —— Sections mutations (everything funnels through onChange) ————————————————
  const apply = useCallback((fn) => onChange(fn(sections)), [onChange, sections]);
  const locate = useCallback((id) => {
    for (let s = 0; s < sections.length; s++) {
      const b = (sections[s].blocks || []).findIndex((x) => x.id === id);
      if (b >= 0) return { sIdx: s, bIdx: b, block: sections[s].blocks[b] };
    }
    return null;
  }, [sections]);

  const updateSection = useCallback((sIdx, patch) =>
    apply((ss) => ss.map((s, i) => (i === sIdx ? { ...s, ...patch } : s))), [apply]);

  const updateBlock = useCallback((sIdx, bIdx, patch) =>
    apply((ss) => ss.map((s, i) => (i !== sIdx ? s : {
      ...s,
      blocks: s.blocks.map((b, j) => (j === bIdx ? { ...b, ...patch } : b)),
    }))), [apply]);

  const updateBlockContent = useCallback((sIdx, bIdx, contentUpdates) =>
    apply((ss) => ss.map((s, i) => (i !== sIdx ? s : {
      ...s,
      blocks: s.blocks.map((b, j) => (j === bIdx ? { ...b, content: { ...(b.content || {}), ...contentUpdates } } : b)),
    }))), [apply]);

  const deleteBlocks = useCallback((ids) => {
    const idSet = new Set(ids);
    apply((ss) => ss.map((s) => {
      if (!(s.blocks || []).some((b) => idSet.has(b.id))) return s;
      const next = { ...s, blocks: s.blocks.filter((b) => !idSet.has(b.id)) };
      return { ...next, blocks: restackSection(next) };
    }));
    setSelectedBlockIds(new Set());
  }, [apply]);

  const duplicateBlock = useCallback((sIdx, bIdx) => {
    apply((ss) => ss.map((s, i) => {
      if (i !== sIdx) return s;
      const src = s.blocks[bIdx];
      const copy = { ...src, id: `block-${crypto.randomUUID()}`, content: JSON.parse(JSON.stringify(src.content || {})) };
      const f = src.fluid || { rowStart: 1, rowEnd: 3 };
      copy.fluid = { ...f, rowStart: f.rowEnd, rowEnd: f.rowEnd + (f.rowEnd - f.rowStart) };
      const next = { ...s, blocks: [...s.blocks, copy] };
      return { ...next, blocks: restackSection(next) };
    }));
  }, [apply]);

  const addBlock = useCallback((sIdx, type, row = null, col = null) => {
    const block = createBlock(type);
    let fluid;
    if (row != null && col != null) {
      const grid = sections[sIdx]?.fluidConfig?.gridColumns || 24;
      const n = sectionColumns(sections[sIdx]);
      const w = n ? columnSpan(n, grid) : 1;
      const spanCells = Math.min(grid, (block.fluid?.colEnd ?? grid + 1) - (block.fluid?.colStart ?? 1));
      const colStart = Math.min(Math.max(1, col), grid + 1 - Math.min(spanCells, w * n));
      fluid = { colStart: n ? colStart - ((colStart - 1) % w) : colStart, colEnd: 0, rowStart: row, rowEnd: row + Math.max(1, (block.fluid?.rowEnd ?? 3) - (block.fluid?.rowStart ?? 1)), zIndex: 0 };
      fluid.colEnd = Math.min(grid + 1, fluid.colStart + (n ? w : spanCells));
    } else if (sectionColumns(sections[sIdx])) {
      const n = sectionColumns(sections[sIdx]);
      const grid = sections[sIdx].fluidConfig?.gridColumns || 24;
      const w = columnSpan(n, grid);
      const placed = (sections[sIdx].blocks || []).map((b) => b.fluid || { colStart: 1, colEnd: grid + 1, rowStart: 1, rowEnd: 3 });
      const spot = shortestColumn(placed, n, grid);
      fluid = { colStart: spot.col * w + 1, colEnd: (spot.col + 1) * w + 1, rowStart: spot.row, rowEnd: spot.row + 2, zIndex: 0 };
    } else {
      fluid = autoStackFluid(sections[sIdx]?.blocks || [], sections[sIdx]?.fluidConfig?.gridColumns || 24,
        Math.max(1, (block.fluid?.rowEnd ?? 3) - (block.fluid?.rowStart ?? 1)));
    }
    const next = { ...sections[sIdx], blocks: [...(sections[sIdx].blocks || []), { ...block, fluid }] };
    const restacked = sectionColumns(next) ? restackSection(next) : next.blocks;
    apply((ss) => ss.map((s, i) => (i === sIdx ? { ...s, blocks: restacked } : s)));
    setSelectedBlockIds(new Set([block.id]));
    setSelectedSection(null);
    setLastAdded(blockLabel(type));
  }, [apply, sections]);

  const addSection = useCallback((gap) => {
    const fresh = createSection();
    fresh.fluidConfig = { ...fresh.fluidConfig, columns: 3 };
    apply((ss) => [...ss.slice(0, gap + 1), fresh, ...ss.slice(gap + 1)]);
    setSelectedSection(gap + 1);
    setSelectedBlockIds(new Set());
  }, [apply]);

  const deleteSection = useCallback((sIdx) => {
    apply((ss) => ss.filter((_, i) => i !== sIdx));
    setSelectedSection(null);
    setSelectedBlockIds(new Set());
  }, [apply]);

  const duplicateSection = useCallback((sIdx) => {
    apply((ss) => [...ss.slice(0, sIdx + 1), duplicateSectionEntity(ss[sIdx]), ...ss.slice(sIdx + 1)]);
  }, [apply]);

  const moveSection = useCallback((sIdx, dir) => {
    const target = sIdx + dir;
    if (target < 0 || target >= sections.length) return;
    apply((ss) => { const next = [...ss]; [next[sIdx], next[target]] = [next[target], next[sIdx]]; return next; });
    setSelectedSection(target);
  }, [apply, sections.length]);

  const moveBlockToSection = useCallback((fromS, bIdx, targetS) => {
    if (fromS === targetS) return;
    apply((ss) => ss.map((s, i) => {
      if (i === fromS) {
        const next = { ...s, blocks: s.blocks.filter((_, j) => j !== bIdx) };
        return { ...next, blocks: restackSection(next) };
      }
      if (i === targetS) {
        const block = ss[fromS].blocks[bIdx];
        const n = sectionColumns(s);
        const grid = s.fluidConfig?.gridColumns || 24;
        let fluid;
        if (n) {
          const w = columnSpan(n, grid);
          const spot = shortestColumn((s.blocks || []).map((b) => b.fluid || {}), n, grid);
          fluid = { colStart: spot.col * w + 1, colEnd: (spot.col + 1) * w + 1, rowStart: spot.row, rowEnd: spot.row + 2, zIndex: 0 };
        } else {
          fluid = autoStackFluid(s.blocks || [], grid, Math.max(1, (block.fluid?.rowEnd ?? 3) - (block.fluid?.rowStart ?? 1)));
        }
        const next = { ...s, blocks: [...(s.blocks || []), { ...block, fluid }] };
        return { ...next, blocks: restackSection(next) };
      }
      return s;
    }));
  }, [apply]);

  // —— Selection ———————————————————————————————————————————————————————————————
  const selectBlock = useCallback((id, { additive = false } = {}) => {
    setSelectedSection(null);
    setSelectedBlockIds((cur) => {
      if (!additive) return new Set([id]);
      const next = new Set(cur);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }, []);
  const selectSection = useCallback((i) => { setSelectedSection(i); setSelectedBlockIds(new Set()); }, []);
  const clearSelection = useCallback(() => { setSelectedSection(null); setSelectedBlockIds(new Set()); }, []);
  const onSectionHover = useCallback((i, on) => setHoveredSection((cur) => (on ? i : cur === i ? null : cur)), []);
  const onGapHover = useCallback((g, on) => setHoveredGap((cur) => (on ? g : cur === g ? null : cur)), []);

  // —— Clipboard (in-app; same helpers WebEditor uses) —————————————————————————
  const selectedBlocksInOrder = useCallback((ids) => {
    const idSet = new Set(ids);
    return sections.flatMap((s) => (s.blocks || []).filter((b) => idSet.has(b.id)));
  }, [sections]);
  const withSelection = useCallback((id) => (selectedBlockIds.has(id) ? [...selectedBlockIds] : [id]), [selectedBlockIds]);

  const copyBlocksAction = useCallback((ids) => {
    const blocks = selectedBlocksInOrder(ids);
    if (!blocks.length) return;
    setBlockClip(copyBlocksToItems(blocks));
    toast?.(`${blocks.length === 1 ? blockLabel(blocks[0].type) : `${blocks.length} blocks`} copied`, { type: 'info', duration: 2000 });
  }, [selectedBlocksInOrder, toast]);

  const cutBlocksAction = useCallback((ids) => {
    copyBlocksAction(ids);
    deleteBlocks(ids);
  }, [copyBlocksAction, deleteBlocks]);

  const pasteFromClipboard = useCallback(({ afterBlockId = null, sectionIndex = null } = {}) => {
    if (!blockClip?.length) return;
    let sIdx = sectionIndex;
    let afterIndex = null;
    if (afterBlockId) {
      const at = locate(afterBlockId);
      if (!at) return;
      sIdx = at.sIdx; afterIndex = at.bIdx;
    }
    if (sIdx == null) sIdx = selectedSection ?? hoveredSection ?? sections.length - 1;
    if (sIdx == null || sIdx < 0) return;
    const { blocks, ids } = pasteBlocks(sections[sIdx], blockClip, { afterIndex });
    apply((ss) => ss.map((s, i) => (i === sIdx ? { ...s, blocks } : s)));
    setSelectedSection(null);
    setSelectedBlockIds(new Set(ids));
    toast?.(`${ids.length === 1 ? `${blockLabel(blockClip[0].type)} pasted` : `${ids.length} blocks pasted`} into section ${sIdx + 1}`, { type: 'success', duration: 2000 });
  }, [blockClip, sections, selectedSection, hoveredSection, locate, apply, toast]);

  const copyStyleFrom = useCallback((id) => {
    const at = locate(id);
    if (!at) return;
    setStyleClip(copyStyle(at.block));
    toast?.('Style copied — paste it on another block', { type: 'info', duration: 2000 });
  }, [locate, toast]);

  const pasteStyleTo = useCallback((ids) => {
    if (!styleClip) return;
    const idSet = new Set(ids);
    apply((ss) => ss.map((s) => ((s.blocks || []).some((b) => idSet.has(b.id))
      ? { ...s, blocks: s.blocks.map((b) => (idSet.has(b.id) ? { ...b, style: JSON.parse(JSON.stringify(styleClip)) } : b)) }
      : s)));
    toast?.(idSet.size === 1 ? 'Style pasted' : `Style pasted on ${idSet.size} blocks`, { type: 'success', duration: 2000 });
  }, [styleClip, apply, toast]);

  const clipboardActions = useMemo(() => ({
    canPasteBlock: !!blockClip?.length,
    canPasteStyle: !!styleClip,
    cutBlock: (id) => cutBlocksAction(withSelection(id)),
    copyBlock: (id) => copyBlocksAction(withSelection(id)),
    pasteAfter: (id) => pasteFromClipboard({ afterBlockId: id }),
    pasteIntoSection: (sIdx) => pasteFromClipboard({ sectionIndex: sIdx }),
    copyStyle: copyStyleFrom,
    pasteStyle: (id) => pasteStyleTo(withSelection(id)),
  }), [blockClip, styleClip, cutBlocksAction, copyBlocksAction, pasteFromClipboard, pasteStyleTo, copyStyleFrom, withSelection]);

  // —— "Add Section" gap activation (same rules as WebEditor) ——————————————————
  const sectionHasSelectedBlock = (i) => (sections[i]?.blocks || []).some((b) => selectedBlockIds.has(b.id));
  const sectionWantsGaps = (i) => i >= 0 && i < sections.length
    && (hoveredSection === i || selectedSection === i) && !sectionHasSelectedBlock(i);
  const gapActive = (g) => !sectionHasSelectedBlock(g) && !sectionHasSelectedBlock(g + 1)
    && (hoveredGap === g || sectionWantsGaps(g) || sectionWantsGaps(g + 1));

  // —— Keyboard shortcuts (parent + iframe doc) ————————————————————————————————
  useEffect(() => {
    const onKey = (e) => {
      if (isTypingTarget(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (e.key === 'Escape') {
        if (selectedBlockIds.size) {
          const at = locate([...selectedBlockIds][0]);
          setSelectedBlockIds(new Set());
          if (at) setSelectedSection(at.sIdx);
        } else if (selectedSection != null) setSelectedSection(null);
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedBlockIds.size) {
        e.preventDefault();
        deleteBlocks([...selectedBlockIds]);
        return;
      }
      if (!mod) return;
      if (e.altKey) {
        if (e.code === 'KeyC' && selectedBlockIds.size) { e.preventDefault(); copyStyleFrom([...selectedBlockIds][0]); }
        if (e.code === 'KeyV' && selectedBlockIds.size && styleClip) { e.preventDefault(); pasteStyleTo([...selectedBlockIds]); }
        return;
      }
      switch (e.code) {
        case 'KeyX': if (selectedBlockIds.size) { e.preventDefault(); cutBlocksAction([...selectedBlockIds]); } break;
        case 'KeyC': if (selectedBlockIds.size) { e.preventDefault(); copyBlocksAction([...selectedBlockIds]); } break;
        case 'KeyV': if (blockClip?.length) { e.preventDefault(); pasteFromClipboard({}); } break;
        default: break;
      }
    };
    const docs = [document, canvasDoc].filter(Boolean);
    docs.forEach((d) => d.addEventListener('keydown', onKey));
    return () => docs.forEach((d) => d.removeEventListener('keydown', onKey));
  }, [canvasDoc, selectedBlockIds, selectedSection, blockClip, styleClip, locate, deleteBlocks, cutBlocksAction, copyBlocksAction, pasteFromClipboard, copyStyleFrom, pasteStyleTo]);

  // —— Derived selection for the inspector —————————————————————————————————————
  const selectedAt = selectedBlockIds.size === 1 ? locate([...selectedBlockIds][0]) : null;
  const selSectionObj = selectedSection != null ? sections[selectedSection] : null;

  const chromeStyle = styles?.backgroundColor ? { backgroundColor: styles.backgroundColor, color: styles.textColor } : {};
  const Wrapper = chrome === 'header' ? 'header' : 'footer';
  const wrapperClass = chrome === 'header'
    ? 'relative bg-surface/80 backdrop-blur-sm border-b border-border-soft/60'
    : 'public-footer border-t';
  const isMobile = breakpoint === 'mobile';

  const updateSelectedBlockStyle = (patch) => {
    if (!selectedAt) return;
    updateBlock(selectedAt.sIdx, selectedAt.bIdx, { style: { ...(selectedAt.block.style || {}), ...patch } });
  };
  const logoObj = selectedAt && (selectedAt.block.type === 'nav' ? selectedAt.block.content?.logo : selectedAt.block.type === 'logo' ? selectedAt.block.content : null);
  const updateLogo = (patch) => {
    if (!selectedAt || !logoObj) return;
    if (selectedAt.block.type === 'nav') updateBlockContent(selectedAt.sIdx, selectedAt.bIdx, { logo: { ...(selectedAt.block.content?.logo || {}), ...patch } });
    else updateBlockContent(selectedAt.sIdx, selectedAt.bIdx, patch);
  };
  const numInput = (value, onNum, placeholder = 'auto') => (
    <input
      type="number" min="0" value={value ?? ''} placeholder={placeholder}
      onChange={(e) => onNum(e.target.value === '' ? '' : Number(e.target.value))}
      className="input-field w-full h-8 px-2 text-xs"
    />
  );

  return (
    <div className="flex min-h-[520px] -mx-1">
      {pickerAt != null && (
        <div className="relative z-20">
          <BlockPicker
            chrome
            targetSectionIndex={pickerAt}
            sectionCount={sections.length}
            lastAdded={lastAdded}
            onAdd={(type) => addBlock(pickerAt, type)}
            onClose={() => { setPickerAt(null); setLastAdded(null); }}
          />
        </div>
      )}

      <div className="flex-1 min-w-0 px-1">
        <CanvasFrame
          width={isMobile ? 375 : breakpoint === 'tablet' ? 768 : '100%'}
          minHeight="420px"
          onDocument={setCanvasDoc}
          title={`${chrome === 'header' ? 'Header' : 'Footer'} canvas`}
          className={isMobile || breakpoint === 'tablet' ? 'rounded-xl shadow-dropdown bg-surface' : 'bg-surface'}
        >
          <ChromeDataContext.Provider value={{ nav: pageData.nav || [], title: pageData.title || '', currentPath: '/' }}>
            <BlockClipboardContext.Provider value={clipboardActions}>
              <div className="public-site site-editor bg-surface text-text-base" style={siteThemeStyle(siteTokens)}>
                <Wrapper className={wrapperClass} style={chromeStyle}>
                  <SectionGap index={-1} active={gapActive(-1)} onAdd={addSection} onHoverChange={onGapHover} />
                  {sections.map((section, sIdx) => (
                    <Fragment key={section.id || sIdx}>
                      <FluidSection
                        section={section}
                        sectionIndex={sIdx}
                        selected={selectedSection === sIdx}
                        selectedBlockIds={selectedBlockIds}
                        onSelectSection={selectSection}
                        onSelectBlock={selectBlock}
                        onClearSelection={clearSelection}
                        onUpdateBlock={updateBlock}
                        onUpdateSection={updateSection}
                        onDeleteBlock={(i, bIdx) => { const id = sections[i]?.blocks?.[bIdx]?.id; if (id) deleteBlocks([id]); }}
                        onDuplicateBlock={duplicateBlock}
                        onAddBlock={(i) => setPickerAt(i)}
                        onDeleteSection={deleteSection}
                        onDuplicateSection={duplicateSection}
                        onMoveSectionUp={(i) => moveSection(i, -1)}
                        onMoveSectionDown={(i) => moveSection(i, 1)}
                        hovered={hoveredSection === sIdx}
                        onHoverChange={onSectionHover}
                        onUpdateBlockContent={updateBlockContent}
                        onDropBlock={(i, type, row, col) => addBlock(i, type, row, col)}
                        onMoveBlockToSection={moveBlockToSection}
                        onOpenInspector={() => {}}
                        isLastSection={sIdx === sections.length - 1}
                        viewport={isMobile ? 'mobile' : 'desktop'}
                      />
                      <SectionGap index={sIdx} active={gapActive(sIdx)} onAdd={addSection} onHoverChange={onGapHover} />
                    </Fragment>
                  ))}
                  {sections.length === 0 && (
                    <div className="site-editor-chrome flex flex-col items-center justify-center min-h-[180px] gap-3">
                      <p className="text-muted text-sm">This area is empty — add a section to start building.</p>
                      <button
                        onClick={() => addSection(-1)}
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground rounded-lg hover:bg-primary-hover transition font-medium text-sm"
                      >
                        Add a section
                      </button>
                    </div>
                  )}
                </Wrapper>
              </div>
            </BlockClipboardContext.Provider>
          </ChromeDataContext.Provider>
        </CanvasFrame>
      </div>

      {/* Slim inspector — section layout + block design + logo sizing */}
      <aside className="w-[248px] shrink-0 border-l border-border pl-4 ml-2 site-editor-chrome" aria-label="Inspector">
        {!selectedAt && !selSectionObj && (
          <p className="text-xs text-subtle pt-1">Select a block or a section on the canvas to edit its design. Click empty canvas to select a section.</p>
        )}

        {selSectionObj && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-text-base">
              <Columns3 className="w-4 h-4 text-muted" /> Section {selectedSection + 1}
            </div>
            <label className="block">
              <span className="field-label">Columns</span>
              <select
                className="input-field w-full h-9 text-sm"
                value={sectionColumns(selSectionObj) ?? 'free'}
                onChange={(e) => {
                  const v = e.target.value === 'free' ? null : Number(e.target.value);
                  updateSection(selectedSection, applyColumns(selSectionObj, v));
                }}
              >
                {COLUMN_OPTIONS.map((n) => <option key={n} value={n}>{n} column{n > 1 ? 's' : ''}</option>)}
                <option value="free">Free layout</option>
              </select>
            </label>
            <ColorPicker
              label="Background"
              value={selSectionObj.backgroundColor || ''}
              presets={presets}
              onChange={(v) => updateSection(selectedSection, { backgroundColor: v })}
            />
            <div className="grid grid-cols-2 gap-2">
              <label className="block"><span className="field-label">Padding top</span>
                {numInput(selSectionObj.paddingTop, (v) => updateSection(selectedSection, { paddingTop: v }), '0')}</label>
              <label className="block"><span className="field-label">Padding bottom</span>
                {numInput(selSectionObj.paddingBottom, (v) => updateSection(selectedSection, { paddingBottom: v }), '0')}</label>
            </div>
          </div>
        )}

        {selectedAt && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-text-base">
              <Paintbrush className="w-4 h-4 text-muted" /> {blockLabel(selectedAt.block.type)}
            </div>
            <ColorPicker
              label="Background"
              value={selectedAt.block.style?.backgroundColor || ''}
              presets={presets}
              onChange={(v) => updateSelectedBlockStyle({ backgroundColor: v })}
            />
            <ColorPicker
              label="Text color"
              value={selectedAt.block.style?.color || ''}
              presets={presets}
              onChange={(v) => updateSelectedBlockStyle({ color: v })}
            />
            <label className="block"><span className="field-label">Padding top</span>
              {numInput(selectedAt.block.style?.paddingTop, (v) => updateSelectedBlockStyle({ paddingTop: v }), '0')}</label>

            {logoObj && (
              <div className="space-y-2 pt-2 border-t border-border">
                <span className="field-label">Logo size &amp; spacing</span>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block"><span className="text-[11px] text-subtle">Width</span>{numInput(logoObj.width, (v) => updateLogo({ width: v }))}</label>
                  <label className="block"><span className="text-[11px] text-subtle">Height</span>{numInput(logoObj.height, (v) => updateLogo({ height: v }), '32')}</label>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {['top', 'right', 'bottom', 'left'].map((side) => (
                    <label key={`p-${side}`} className="block"><span className="text-[11px] text-subtle">Pad {side}</span>
                      {numInput(logoObj.padding?.[side], (v) => updateLogo({ padding: { ...(logoObj.padding || {}), [side]: v } }), '0')}</label>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {['top', 'right', 'bottom', 'left'].map((side) => (
                    <label key={`m-${side}`} className="block"><span className="text-[11px] text-subtle">Margin {side}</span>
                      {numInput(logoObj.margin?.[side], (v) => updateLogo({ margin: { ...(logoObj.margin || {}), [side]: v } }), '0')}</label>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
