import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { copy, duration, timestamp, toText, transcriptHeader } from '../lib/format';
import { deleteTranscript, listTranscripts, moveTranscript, renameTranscript, setSharing, shareUrl, type Place, type SavedTranscript } from '../lib/history';
import { createFolder, deleteFolder, listFolders, type Folder, type Workspace } from '../lib/teams';
import { TARGET_NAME, type Target } from '../lib/translate';
import type { Segment } from '../types';
import { ExportMenu } from './ExportMenu';
import { Icon } from './Icon';
import { TeamPanel } from './TeamPanel';
import { TranslateControl, type ViewLang } from './TranslateControl';

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const headerOf = (t: SavedTranscript) => transcriptHeader(t.file_name, t.model, t.language, t.task);

interface ItemProps {
  t: SavedTranscript;
  folders: Folder[];
  canDelete: boolean;
  onChange: (t: SavedTranscript | null) => void;
}

function Item({ t, folders, canDelete, onChange }: ItemProps) {
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(t.title);
  const [translations, setTranslations] = useState<Partial<Record<Target, Segment[]>>>({});
  const [view, setView] = useState<ViewLang>('original');
  const flash = (m: string) => {
    setMsg(m);
    setTimeout(() => setMsg(null), 2500);
  };
  const segs = (view !== 'original' && translations[view]) || t.segments;
  const lang = view !== 'original' ? ` (${TARGET_NAME[view]})` : '';
  const header = headerOf(t) + (lang ? ` — translated to ${TARGET_NAME[view as Target]}` : '');
  const attempt = async (fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (e) {
      flash((e as Error).message);
    }
  };

  return (
    <article className="saved glass">
      <div className="top">
        <div>
          {editing ? (
            <form
              className="rename"
              onSubmit={(e) => {
                e.preventDefault();
                const v = title.trim() || t.title;
                void attempt(async () => {
                  await renameTranscript(t.id, v);
                  onChange({ ...t, title: v });
                  setEditing(false);
                });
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
            {t.share_id && ' · shared by link'}
          </div>
        </div>
        <div className="tools">
          <button className="primary" onClick={async () => flash((await copy(toText(header, segs))) ? 'Copied!' : 'Copy failed')}>
            {msg ?? 'Copy whole transcript'}
          </button>
          <button onClick={() => setOpen(!open)} aria-expanded={open}>
            {open ? 'Hide' : 'Read'}
          </button>
          <ExportMenu doc={{ title: t.title + lang, header, segments: segs }} />
          <button
            title={t.share_id ? 'Copy the read-only link' : 'Make a read-only link anyone can open'}
            onClick={() =>
              void attempt(async () => {
                const url = t.share_id ? shareUrl(t.share_id) : await setSharing(t.id, true);
                if (!t.share_id && url) onChange({ ...t, share_id: new URL(url).searchParams.get('share') });
                flash((await copy(url!)) ? 'Link copied!' : url!);
              })
            }
          >
            <Icon name="link" size={16} /> {t.share_id ? 'Copy link' : 'Share link'}
          </button>
          {t.share_id && (
            <button
              onClick={() =>
                void attempt(async () => {
                  await setSharing(t.id, false);
                  onChange({ ...t, share_id: null });
                  flash('Link turned off');
                })
              }
            >
              Stop sharing
            </button>
          )}
          <button onClick={() => setEditing(!editing)}>Rename</button>
          {canDelete &&
            (confirm ? (
              <>
                <button
                  className="danger"
                  onClick={() =>
                    void attempt(async () => {
                      await deleteTranscript(t.id);
                      onChange(null);
                    })
                  }
                >
                  Delete for good
                </button>
                <button onClick={() => setConfirm(false)}>Keep</button>
              </>
            ) : (
              <button onClick={() => setConfirm(true)}>Delete</button>
            ))}
        </div>
      </div>
      {folders.length > 0 && (
        <label className="move">
          <Icon name="folder" size={16} />
          <select
            aria-label="Folder"
            value={t.folder_id ?? ''}
            onChange={(e) => {
              const f = e.target.value || null;
              void attempt(async () => {
                await moveTranscript(t.id, f);
                onChange({ ...t, folder_id: f });
              });
            }}
          >
            <option value="">No folder</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {open && (
        <>
          <TranslateControl segments={t.segments} translations={translations} view={view} onTranslated={(k, s) => setTranslations((x) => ({ ...x, [k]: s }))} onView={setView} />
          <div className="text">
            {segs.map((s, i) => (
              <div className="seg" key={i}>
                <b>{timestamp(s.start)}</b>
                <span>{s.text}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </article>
  );
}

interface Props {
  session: Session | null;
  onSignIn: () => void;
  refreshKey: number;
  place: Place;
  onPlace: (p: Place) => void;
  workspace: Workspace | null;
  onTeamsChanged: () => void;
}

export function History({ session, onSignIn, refreshKey, place, onPlace, workspace, onTeamsChanged }: Props) {
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<SavedTranscript[] | null>(null);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [newFolder, setNewFolder] = useState<string | null>(null);
  const userId = session?.user.id ?? '';

  const load = useCallback(
    async (q: string) => {
      try {
        setError(null);
        setItems(await listTranscripts(q, { ...place, userId }));
      } catch (e) {
        setError((e as Error).message);
      }
    },
    [place, userId],
  );

  useEffect(() => {
    if (!session) return;
    const t = setTimeout(() => void load(search), 250);
    return () => clearTimeout(t);
  }, [session, search, load, refreshKey]);

  useEffect(() => {
    if (!session) return;
    listFolders(place.workspaceId, userId).then(setFolders, () => setFolders([]));
  }, [session, place.workspaceId, userId, refreshKey]);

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

  const folder = folders.find((f) => f.id === place.folderId);
  return (
    <section className="history">
      <div className="history-head">
        <h2>{workspace ? workspace.name : 'My transcripts'}</h2>
        <input type="search" aria-label="Search transcripts" placeholder="Search titles and text" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {workspace && <TeamPanel workspace={workspace} userId={userId} onLeft={onTeamsChanged} />}

      <div className="chips" role="group" aria-label="Folders">
        <button aria-pressed={!place.folderId} onClick={() => onPlace({ ...place, folderId: null })}>
          All
        </button>
        {folders.map((f) => (
          <button key={f.id} aria-pressed={place.folderId === f.id} onClick={() => onPlace({ ...place, folderId: f.id })}>
            <Icon name="folder" size={15} /> {f.name}
          </button>
        ))}
        {newFolder === null ? (
          <button className="add" onClick={() => setNewFolder('')}>
            <Icon name="plus" size={15} /> New folder
          </button>
        ) : (
          <form
            className="rename"
            onSubmit={async (e) => {
              e.preventDefault();
              const name = newFolder.trim();
              if (!name) return setNewFolder(null);
              try {
                const f = await createFolder(place.workspaceId, name);
                setFolders((x) => [...x, f].sort((a, b) => a.name.localeCompare(b.name)));
                setNewFolder(null);
                onPlace({ ...place, folderId: f.id });
              } catch (err) {
                setError((err as Error).message);
              }
            }}
          >
            <input aria-label="Folder name" value={newFolder} onChange={(e) => setNewFolder(e.target.value)} autoFocus placeholder="Folder name" />
            <button type="submit" className="small">
              Add
            </button>
          </form>
        )}
      </div>
      {folder && (
        <p className="note">
          New transcripts are saved into <strong>{folder.name}</strong>.{' '}
          <button
            className="link"
            onClick={async () => {
              try {
                await deleteFolder(folder.id);
                setFolders((x) => x.filter((f) => f.id !== folder.id));
                onPlace({ ...place, folderId: null });
              } catch (err) {
                setError((err as Error).message);
              }
            }}
          >
            Delete this folder
          </button>{' '}
          (its transcripts are kept).
        </p>
      )}

      {error && <p className="err">{error}</p>}
      {items === null && !error && <p className="empty">Loading…</p>}
      {items?.length === 0 && <p className="empty">{search ? 'Nothing matches that search.' : 'Nothing here yet. Finished transcripts are saved here automatically while you are signed in.'}</p>}
      <div className="saved-list">
        {items?.map((t) => (
          <Item
            key={t.id}
            t={t}
            folders={folders}
            canDelete={t.user_id === userId || workspace?.role === 'owner'}
            onChange={(next) => setItems((list) => (next ? list?.map((x) => (x.id === t.id ? next : x)) : list?.filter((x) => x.id !== t.id)) ?? null)}
          />
        ))}
      </div>
    </section>
  );
}
