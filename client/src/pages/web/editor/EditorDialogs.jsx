/**
 * EditorDialogs.jsx — All modal dialogs for the Web Editor.
 *
 * Keyboard Shortcuts help modal. (Adding blocks/sections now uses
 * BlockPicker and SectionPicker.)
 *
 * All dialogs use AccessibleModal for focus trap, Escape handling,
 * focus restoration, and scroll locking.
 */

import { X } from 'lucide-react';
import { AccessibleModal } from '../../../components/Dialog';

const SHORTCUTS = [
  { action: 'Save now (also autosaves)', shortcut: 'Ctrl/Cmd + S' },
  { action: 'Undo', shortcut: 'Ctrl/Cmd + Z' },
  { action: 'Redo', shortcut: 'Ctrl/Cmd + Shift + Z' },
  { action: 'Preview / back to Edit', shortcut: 'Ctrl/Cmd + P' },
  { action: 'Edit the selected block’s text', shortcut: 'Enter' },
  { action: 'Add Section', shortcut: '+', onPages: true },
  { action: 'Select parent / close', shortcut: 'Esc' },
  { action: 'Nudge block', shortcut: 'Arrow keys' },
  { action: 'Delete block', shortcut: 'Delete' },
  { action: 'Cut block', shortcut: 'Ctrl/Cmd + X' },
  { action: 'Copy block', shortcut: 'Ctrl/Cmd + C' },
  { action: 'Paste block (below selection)', shortcut: 'Ctrl/Cmd + V' },
  { action: 'Copy block style', shortcut: 'Ctrl/Cmd + Alt + C' },
  { action: 'Paste block style', shortcut: 'Ctrl/Cmd + Alt + V' },
  { action: 'Show layout grid', shortcut: 'G' },
  { action: 'Show Help', shortcut: '?' },
];
const PHONES = 'Switch to Mobile to check (or customize) the phone layout';
const SAVING = 'Changes save automatically — Publish makes them live';
const TIPS = {
  page: [
    'Click a block to select it; click its text again to type',
    'Point at a section for its buttons: add a block, its settings, layouts and background, or its menu for more',
    'Settings on a block or a section has what you can’t change on the page itself. Those of the page are at its name in the top bar',
    'Cut a block and paste it into another section to move it — the block’s ⋯ menu has Cut, Copy, Paste and Copy/Paste style too',
    PHONES,
    SAVING,
  ],
  headerFooter: [
    'Click the logo, the menu or a button in the header to change it right there',
    'Click a block in the footer to select it; click its text again to type',
    'Point at the footer for its buttons: add a block, its settings and its background',
    PHONES,
    SAVING,
  ],
};

/** `headerFooter`: the help is for the header and footer, which have no sections to add. */
export default function EditorDialogs({ showKeyboardHelp, onCloseKeyboardHelp, headerFooter = false }) {
  return (
    <>
      {/* Keyboard shortcuts help modal */}
      {showKeyboardHelp && (
        <AccessibleModal onClose={onCloseKeyboardHelp} labelledById="keyboard-help-title" maxWidth="max-w-2xl" className="max-h-[85vh] flex flex-col">
          <div className="p-6 border-b border-border bg-surface-raised">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div>
                  <h3 id="keyboard-help-title" className="text-xl font-semibold text-text-base">Keyboard Shortcuts</h3>
                  <p className="text-sm text-muted">Speed up your editing workflow</p>
                </div>
              </div>
              <button
                onClick={onCloseKeyboardHelp}
                className="p-2 hover:bg-surface-tertiary rounded-lg transition-colors"
                aria-label="Close" title="Close (Esc)"
              >
                <X className="w-5 h-5 text-muted" />
              </button>
            </div>
          </div>
          <div className="p-6 overflow-y-auto flex-1">
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {SHORTCUTS.filter((s) => !(headerFooter && s.onPages)).map(({ action, shortcut }) => (
                  <div key={action} className="flex justify-between items-center p-3 bg-surface-raised rounded-lg">
                    <span className="text-text-base font-medium">{action}</span>
                    <kbd className="px-3 py-1.5 bg-surface border border-border-strong rounded-lg text-sm font-mono shadow-sm">{shortcut}</kbd>
                  </div>
                ))}
              </div>

              <div className="pt-5 border-t border-border">
                <h4 className="font-semibold text-text-base mb-3">Tips</h4>
                <ul className="text-sm text-muted space-y-2">
                  {TIPS[headerFooter ? 'headerFooter' : 'page'].map((tip) => (
                    <li key={tip} className="flex items-start gap-2">
                      <span className="text-subtle mt-0.5" aria-hidden="true">–</span>
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </AccessibleModal>
      )}
    </>
  );
}
