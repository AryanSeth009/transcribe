import { useEffect, useRef, useState } from 'react';
import { copy, download, timestamp, toSrt, toText } from '../lib/format';
import { LANGUAGES, model as modelInfo } from '../lib/models';
import type { Job } from '../lib/runner';

const base = (n: string) => n.replace(/\.[^.]+$/, '');

function header(job: Job) {
  const s = job.settings;
  const english = modelInfo(s.model).english;
  const lang = english ? 'English' : LANGUAGES.find(([v]) => v === s.language)?.[1];
  return `Transcript of ${job.file.name} (${modelInfo(s.model).name} in the browser${(english || s.language) && lang ? `, language: ${lang}` : ''}${!english && s.task === 'translate' ? ', translated to English' : ''})`;
}

export function JobCard({ job, onCancel }: { job: Job; onCancel: () => void }) {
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
