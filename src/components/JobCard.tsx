import { useEffect, useRef, useState } from 'react';
import { copy, download, timestamp, toSrt, toText, transcriptHeader } from '../lib/format';
import { model as modelInfo } from '../lib/models';
import type { Job } from '../lib/runner';

const base = (n: string) => n.replace(/\.[^.]+$/, '');

function header(job: Job) {
  const s = job.settings;
  const m = modelInfo(s.model);
  return transcriptHeader(job.file.name, m.name, m.english ? 'english' : s.language || null, m.english ? 'transcribe' : s.task);
}

interface Props {
  job: Job;
  onCancel: () => void;
  /** Present when accounts are available on this site. */
  account?: { signedIn: boolean; onSave: () => void; onSignIn: () => void; onOpenHistory: () => void };
}

function SaveState({ job, account }: Pick<Props, 'job' | 'account'>) {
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

export function JobCard({ job, onCancel, account }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const count = job.segments.length;

  // Follow new lines while the reader is at the bottom.
  const atEnd = useRef(true);
  useEffect(() => {
    const el = box.current;
    if (el && atEnd.current) el.scrollTop = el.scrollHeight;
  }, [count]);

  const doCopy = async () => {
    setCopied((await copy(toText(header(job), job.segments))) ? 'Copied!' : 'Copy failed, use Download .txt');
    setTimeout(() => setCopied(null), 2000);
  };

  const done = job.state === 'done';
  return (
    <article className="job">
      <div className="top">
        <div>
          <h3>{job.file.name}</h3>
          <div className="meta">{job.status}</div>
          <SaveState job={job} account={account} />
        </div>
        <div className="tools">
          {count > 0 && job.state !== 'failed' && (
            <button className="go" data-a="copy" onClick={doCopy}>
              {copied ?? 'Copy whole transcript'}
            </button>
          )}
          {done && count > 0 && (
            <>
              <button data-a="txt" onClick={() => download(`${base(job.file.name)}_transcript.txt`, toText(header(job), job.segments))}>
                Download .txt
              </button>
              <button data-a="srt" onClick={() => download(`${base(job.file.name)}.srt`, toSrt(job.segments))}>
                Subtitles .srt
              </button>
            </>
          )}
          {!done && job.state !== 'failed' && (
            <button data-a="cancel" onClick={onCancel}>
              Cancel
            </button>
          )}
        </div>
      </div>
      <div className="bar">
        <i style={{ width: `${Math.max(0, Math.min(1, job.progress)) * 100}%` }} />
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
          job.segments.map((s, i) => (
            <div className="seg" key={i}>
              <b>{timestamp(s.start)}</b>
              <span>{s.text}</span>
            </div>
          ))
        ) : (
          <p className="empty">{done ? 'No speech was found in this file.' : 'Text will appear here as it is recognised.'}</p>
        )}
      </div>
    </article>
  );
}
