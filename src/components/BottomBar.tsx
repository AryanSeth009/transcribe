import { useState } from 'react';
import { copy, duration, toText } from '../lib/format';
import { baseName, jobHeader } from '../lib/jobText';
import { visibleSegments, type Job } from '../lib/runner';
import { TARGET_NAME } from '../lib/translate';
import { ExportMenu } from './ExportMenu';
import { Icon } from './Icon';

/** Floating bar for the selected file: progress and the main actions. */
export function BottomBar({ job, onCancel }: { job: Job | null; onCancel: (id: string) => void }) {
  const [copied, setCopied] = useState<string | null>(null);
  if (!job) return null;
  const done = job.state === 'done';
  const has = job.segments.length > 0;
  const working = job.state === 'running' || job.state === 'queued';
  const segs = visibleSegments(job);
  const lang = job.viewLang && job.viewLang !== 'original' ? ` (${TARGET_NAME[job.viewLang]})` : '';
  const header = jobHeader(job) + (lang ? ` — translated to${lang.replace(/[()]/g, '')}` : '');
  const text = () => toText(header, segs);

  return (
    <div className="dock glass" role="region" aria-label="Selected file">
      <div className="dock-file">
        <span className="cover">
          <Icon name={done ? 'text' : 'wave'} size={18} />
        </span>
        <span className="title">
          <strong>{job.file.name}</strong>
          <small>{job.status}</small>
        </span>
      </div>
      <div className="dock-progress">
        <div className="track" aria-hidden="true">
          <i style={{ width: `${Math.round(job.progress * 100)}%` }} />
        </div>
        <span className="time">{job.length ? `${Math.round(job.progress * 100)}% · ${duration(job.length)}` : ''}</span>
      </div>
      <div className="dock-actions">
        <button
          className="primary"
          disabled={!has || job.state === 'failed'}
          data-a="copy"
          aria-label="Copy whole transcript"
          onClick={async () => {
            setCopied((await copy(text())) ? 'Copied!' : 'Copy failed');
            setTimeout(() => setCopied(null), 2000);
          }}
        >
          <Icon name={copied === 'Copied!' ? 'check' : 'copy'} size={18} />
          <span>{copied ?? 'Copy whole transcript'}</span>
        </button>
        {done && has && <ExportMenu compact doc={{ title: baseName(job.file.name) + lang, header, segments: segs }} />}
        {working && (
          <button className="round" data-a="cancel" title="Cancel" aria-label="Cancel" onClick={() => onCancel(job.id)}>
            <Icon name="x" size={18} />
          </button>
        )}
      </div>
    </div>
  );
}
