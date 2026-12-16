import { useEffect, useRef } from 'react';
import { timestamp } from '../lib/format';
import { visibleSegments, type Job } from '../lib/runner';
import { TranslateControl } from './TranslateControl';

export interface Account {
  signedIn: boolean;
  onSave: () => void;
  onSignIn: () => void;
  onOpenHistory: () => void;
}

export function SaveState({ job, account }: { job: Job; account?: Account }) {
  if (!account || job.state !== 'done' || !job.segments.length) return null;
  if (job.saved === 'saved')
    return (
      <p className="save ok">
        Saved to{' '}
        <button className="link" onClick={account.onOpenHistory}>
          My transcripts
        </button>
      </p>
    );
  if (job.saved === 'saving') return <p className="save">Saving to your account…</p>;
  if (!account.signedIn)
    return (
      <p className="save">
        <button className="link" onClick={account.onSignIn}>
          Sign in
        </button>{' '}
        to keep this transcript in your account.
      </p>
    );
  return (
    <p className="save">
      {job.saved === 'failed' && 'Saving failed. '}
      <button className="link" onClick={account.onSave}>
        {job.saved === 'failed' ? 'Try again' : 'Save to My transcripts'}
      </button>
    </p>
  );
}

/** The selected file's transcript, filling in live while it is worked on. */
export function TranscriptView({ job, account, onPatch }: { job: Job; account?: Account; onPatch: (p: Partial<Job>) => void }) {
  const segs = visibleSegments(job);
  const box = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);
  const count = job.segments.length;
  useEffect(() => {
    const el = box.current;
    if (el && atEnd.current) el.scrollTop = el.scrollHeight;
  }, [count]);

  return (
    <section className="block transcript glass">
      <div className="transcript-head">
        <div>
          <h2>{job.file.name}</h2>
          <p className="meta">{job.status}</p>
          <SaveState job={job} account={account} />
        </div>
        {job.state === 'done' && job.segments.length > 0 && (
          <TranslateControl
            segments={job.segments}
            translations={job.translations ?? {}}
            view={job.viewLang ?? 'original'}
            onTranslated={(t, s) => onPatch({ translations: { ...job.translations, [t]: s } })}
            onView={(v) => onPatch({ viewLang: v })}
          />
        )}
      </div>
      <div
        className="text"
        ref={box}
        onScroll={(e) => {
          const el = e.currentTarget;
          atEnd.current = el.scrollTop + el.clientHeight >= el.scrollHeight - 30;
        }}
      >
        {job.error ? (
          <p className="err">{job.error}</p>
        ) : count ? (
          segs.map((s, i) => (
            <div className="seg" key={i}>
              <b>{timestamp(s.start)}</b>
              <span>{s.text}</span>
            </div>
          ))
        ) : (
          <p className="empty">{job.state === 'done' ? 'No speech was found in this file.' : 'Text will appear here as it is recognised.'}</p>
        )}
      </div>
    </section>
  );
}
