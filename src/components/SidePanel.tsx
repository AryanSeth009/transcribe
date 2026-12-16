import type { ReactNode } from 'react';
import type { Job } from '../lib/runner';
import { Icon } from './Icon';

/** Right-hand column: settings, what's next in the queue, and the privacy note. */
export function SidePanel({ settings, jobs, onSelect }: { settings: ReactNode; jobs: Job[]; onSelect: (id: string) => void }) {
  const queued = jobs.filter((j) => j.state === 'queued').reverse();
  return (
    <aside className="side">
      {settings}
      <section className="card glass">
        <div className="card-head">
          <h3>Up next</h3>
          <span>{queued.length ? `${queued.length} waiting` : ''}</span>
        </div>
        {queued.length ? (
          queued.slice(0, 4).map((j) => (
            <button key={j.id} className="queue-item" onClick={() => onSelect(j.id)}>
              <span className="cover">
                <Icon name="wave" size={16} />
              </span>
              <span className="title">
                <strong>{j.file.name}</strong>
                <small>Waiting</small>
              </span>
            </button>
          ))
        ) : (
          <p className="hint">Add several files at once and they run one after another.</p>
        )}
      </section>
      <section className="card glass promo">
        <span className="badge">
          <Icon name="lock" size={14} /> Private by design
        </span>
        <p>Whisper runs inside your browser. Your audio never leaves this device; if you sign in, only the text is saved.</p>
      </section>
    </aside>
  );
}
