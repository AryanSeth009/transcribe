import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { copy, download, duration, timestamp, toSrt, toText, transcriptHeader } from '../lib/format';
import { deleteTranscript, listTranscripts, renameTranscript, type SavedTranscript } from '../lib/history';

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const textOf = (t: SavedTranscript) => toText(transcriptHeader(t.file_name, t.model, t.language, t.task), t.segments);

function Item({ t, onDeleted, onRenamed }: { t: SavedTranscript; onDeleted: () => void; onRenamed: (title: string) => void }) {
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(t.title);
  const flash = (m: string) => {
    setMsg(m);
    setTimeout(() => setMsg(null), 2000);
  };

  return (
    <article className="saved glass">
      <div className="top">
        <div>
          {editing ? (
            <form
              className="rename"
              onSubmit={async (e) => {
                e.preventDefault();
                const v = title.trim() || t.title;
                try {
                  await renameTranscript(t.id, v);
                  onRenamed(v);
                  setEditing(false);
                } catch (err) {
                  flash((err as Error).message);
                }
              }}
            >
              <input aria-label="Title" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
              <button type="submit" className="small">
                Save
              </button>
            </form>
          ) : (
            <h3>{t.title}</h3>
          )}
          <div className="meta">
            {when(t.created_at)} · {duration(t.duration_s)} · {t.segments.length} lines · {t.model}
          </div>
        </div>
        <div className="tools">
          <button className="primary" onClick={async () => flash((await copy(textOf(t))) ? 'Copied!' : 'Copy failed')}>
            {msg ?? 'Copy whole transcript'}
          </button>
          <button onClick={() => setOpen(!open)} aria-expanded={open}>
            {open ? 'Hide' : 'Read'}
          </button>
          <button onClick={() => download(`${t.title}_transcript.txt`, textOf(t))}>.txt</button>
          <button onClick={() => download(`${t.title}.srt`, toSrt(t.segments))}>.srt</button>
          <button onClick={() => setEditing(!editing)}>Rename</button>
          {confirm ? (
            <>
              <button
                className="danger"
                onClick={async () => {
                  try {
                    await deleteTranscript(t.id);
                    onDeleted();
                  } catch (err) {
                    flash((err as Error).message);
                  }
                }}
              >
                Delete for good
              </button>
              <button onClick={() => setConfirm(false)}>Keep</button>
            </>
          ) : (
            <button onClick={() => setConfirm(true)}>Delete</button>
          )}
        </div>
      </div>
      {open && (
        <div className="text">
          {t.segments.map((s, i) => (
            <div className="seg" key={i}>
              <b>{timestamp(s.start)}</b>
              <span>{s.text}</span>
            </div>
          ))}
        </div>
      )}
    </article>
  );
}

export function History({ session, onSignIn, refreshKey }: { session: Session | null; onSignIn: () => void; refreshKey: number }) {
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<SavedTranscript[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (q: string) => {
    try {
      setError(null);
      setItems(await listTranscripts(q));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    if (!session) return;
    const t = setTimeout(() => void load(search), 250);
    return () => clearTimeout(t);
  }, [session, search, load, refreshKey]);

  if (!session)
    return (
      <section className="history">
        <h2>My transcripts</h2>
        <p>Sign in to see the transcripts you have saved.</p>
        <button className="primary" onClick={onSignIn}>
          Sign in
        </button>
      </section>
    );

  return (
    <section className="history">
      <div className="history-head">
        <h2>My transcripts</h2>
        <input type="search" aria-label="Search transcripts" placeholder="Search titles and text" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {error && <p className="err">{error}</p>}
      {items === null && !error && <p className="empty">Loading…</p>}
      {items?.length === 0 && <p className="empty">{search ? 'Nothing matches that search.' : 'Nothing saved yet. Finished transcripts are saved here automatically while you are signed in.'}</p>}
      <div className="saved-list">
        {items?.map((t) => (
          <Item
            key={t.id}
            t={t}
            onDeleted={() => setItems((list) => list?.filter((x) => x.id !== t.id) ?? null)}
            onRenamed={(title) => setItems((list) => list?.map((x) => (x.id === t.id ? { ...x, title } : x)) ?? null)}
          />
        ))}
      </div>
    </section>
  );
}
