import { useEffect, useState } from 'react';
import { copy, duration, timestamp, toText, transcriptHeader } from '../lib/format';
import { getShared, type SharedTranscript } from '../lib/history';
import { ExportMenu } from './ExportMenu';
import { Brand } from './Sidebar';

/** What someone sees when they open a read-only share link. */
export function SharedView({ shareId }: { shareId: string }) {
  const [t, setT] = useState<SharedTranscript | null | undefined>(undefined);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    getShared(shareId).then(setT, (e: Error) => setErr(e.message));
  }, [shareId]);

  const header = t ? transcriptHeader(t.file_name, t.model, t.language, t.task) : '';
  return (
    <div className="shared">
      <div className="ambient" aria-hidden="true" style={{ display: 'block' }} />
      <header className="shared-top">
        <Brand />
        <a className="ghost small" href="/">
          Make your own transcript
        </a>
      </header>
      <section className="shared-card glass">
        {err && <p className="err">{err}</p>}
        {t === undefined && !err && <p className="empty">Loading…</p>}
        {t === null && <p className="empty">This link was turned off or never existed.</p>}
        {t && (
          <>
            <span className="badge">Read-only</span>
            <h1>{t.title}</h1>
            <p className="meta">
              {new Date(t.created_at).toLocaleDateString(undefined, { dateStyle: 'medium' })} · {duration(t.duration_s)} · {t.segments.length} lines
            </p>
            <div className="tools">
              <button
                className="primary"
                onClick={async () => {
                  setMsg((await copy(toText(header, t.segments))) ? 'Copied!' : 'Copy failed');
                  setTimeout(() => setMsg(null), 2000);
                }}
              >
                {msg ?? 'Copy whole transcript'}
              </button>
              <ExportMenu doc={{ title: t.title, header, segments: t.segments }} />
            </div>
            <div className="text">
              {t.segments.map((s, i) => (
                <div className="seg" key={i}>
                  <b>{timestamp(s.start)}</b>
                  <span>{s.text}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
