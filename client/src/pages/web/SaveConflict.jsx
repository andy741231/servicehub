/**
 * Two versions of the same page: this tab's, and one saved in the meantime by
 * somebody else or in another tab. Both as they look, and which one to go on
 * with. The other one goes to the version history, so neither is lost.
 *
 * useSaveConflict: `choose(conflict)` asks, and answers 'mine', 'theirs' or null
 * (decide later). `keep(which)` does what was chosen; when that fails the
 * window stays open and says so.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, X } from 'lucide-react';
import { AccessibleModal } from '../../components/Dialog';
import { otherPerson, timeOf } from './saving';

/** `picture`: { look, different, first }: the page, in words what is different, and the first such section to scroll to. */
function Version({ title, note, picture, action, main, busy, disabled, onPick }) {
  const boxRef = useRef(null);
  useEffect(() => {
    if (!picture.first) return undefined;
    const t = setTimeout(() => { // once it is drawn
      const box = boxRef.current;
      const section = box?.querySelectorAll('.public-site [data-text-tone]')[picture.first];
      if (section) box.scrollTop += section.getBoundingClientRect().top - box.getBoundingClientRect().top - 24;
    }, 250);
    return () => clearTimeout(t);
  }, [picture.first]);
  return (
    <section className="flex min-w-0 flex-1 flex-col" aria-label={title}>
      <h4 className="text-sm font-semibold text-text-base">{title}</h4>
      <p className="mb-2 text-[13px] text-muted">{[note, picture.different].filter(Boolean).join(' · ')}</p>
      <div ref={boxRef} className="h-[24vh] md:h-[min(420px,46vh)] overflow-y-auto rounded-xl border border-border bg-[hsl(var(--editor-desk))]" role="region" aria-label={`Picture: ${title}`} tabIndex={0}>
        {picture.look}
      </div>
      <button type="button" onClick={onPick} disabled={disabled} className={`${main ? 'btn-primary' : 'btn-secondary'} mt-3 min-h-[44px] w-full justify-center`}>
        <Check className="h-4 w-4" aria-hidden="true" /> {busy ? 'One moment…' : action}
      </button>
    </section>
  );
}

function SaveConflict({ words, changed, mine, theirs, since, keep, onDone }) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  const other = otherPerson(changed);
  const at = timeOf(changed?.at);
  const pick = async (which) => {
    setBusy(which);
    setError('');
    try {
      await keep(which);
      onDone(which);
    } catch (e) {
      setBusy(null);
      setError(e?.response?.data?.code === 'CHANGED'
        ? 'It was changed once more. Close this window and save again to see the newest version.'
        : 'That didn’t work, and nothing was changed. Please try again.');
    }
  };
  return (
    <AccessibleModal onClose={busy ? () => {} : () => onDone(null)} labelledById="save-conflict-title" maxWidth="max-w-[980px]">
      <div className="flex max-h-[94vh] flex-col">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border py-2 pl-4 pr-2 sm:pl-6">
          <h3 id="save-conflict-title" className="text-lg font-bold text-text-base">Which version do you want?</h3>
          <button type="button" onClick={() => onDone(null)} disabled={!!busy} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-base text-muted hover:bg-surface-raised" aria-label="Decide later"><X className="h-5 w-5" /></button>
        </div>
        <div className="min-h-0 space-y-4 overflow-y-auto p-4 sm:p-6">
          <p className="text-sm text-text-base">
            {other.who} changed {words.either} {changed?.you ? 'in another tab ' : ''}{at && `at ${at} `}while you were working on {words.them} here. The version you don’t choose goes to the version history.
          </p>
          <div className="flex flex-col gap-5 md:flex-row">
            <Version title="Your version" note={since ? `Not saved since ${since}` : 'Not saved yet'} picture={mine} action="Keep my version" main busy={busy === 'mine'} disabled={!!busy} onPick={() => pick('mine')} />
            <Version title={other.title} note={at ? `Saved at ${at}` : 'Saved'} picture={theirs} action={`Use ${other.whose} version`} busy={busy === 'theirs'} disabled={!!busy} onPick={() => pick('theirs')} />
          </div>
        </div>
        {error && (
          <p role="alert" className="flex shrink-0 items-start gap-2 border-t border-border bg-danger-light px-4 py-3 text-sm text-danger-strong sm:px-6">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{error}
          </p>
        )}
      </div>
    </AccessibleModal>
  );
}

export function useSaveConflict() {
  const [asked, setAsked] = useState(null);
  const answerRef = useRef(null);
  const choose = useCallback((question) => new Promise((resolve) => {
    answerRef.current?.(null); // one window at a time
    answerRef.current = resolve;
    setAsked(question);
  }), []);
  const done = (which) => { answerRef.current?.(which); answerRef.current = null; setAsked(null); };
  return { choose, SaveConflictMount: asked && <SaveConflict {...asked} onDone={done} /> };
}
