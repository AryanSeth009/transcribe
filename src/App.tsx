import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { BottomBar } from './components/BottomBar';
import { Hero } from './components/Hero';
import { History } from './components/History';
import { Icon } from './components/Icon';
import { JobList } from './components/JobList';
import { SettingsPanel } from './components/SettingsPanel';
import { SidePanel } from './components/SidePanel';
import { MobileBar, Sidebar } from './components/Sidebar';
import { SharedView } from './components/SharedView';
import { SignInDialog } from './components/SignInDialog';
import { WorkspaceSwitcher } from './components/WorkspaceSwitcher';
import { TranscriptView, type Account } from './components/TranscriptView';
import { useSession } from './lib/auth';
import { listTranscripts, saveTranscript, type Place } from './lib/history';
import { pendingNotionExport, takeNotionToken, exportToNotion } from './lib/notion';
import { acceptInvite, listWorkspaces, type Workspace } from './lib/teams';
import { Transcriber, type Job } from './lib/runner';
import { useGpu, useSettings } from './lib/settings';
import { supabase } from './lib/supabase';
import type { View } from './types';

const viewFromHash = (): View => (window.location.hash === '#history' ? 'history' : 'home');
const params = new URLSearchParams(window.location.search);
const SHARE_ID = params.get('share');

const PLACE_KEY = 'transcribe-place';
const INVITE_KEY = 'transcribe-invite';
function loadPlace(): Place {
  try {
    return { workspaceId: null, folderId: null, ...JSON.parse(localStorage.getItem(PLACE_KEY) || '{}') };
  } catch {
    return { workspaceId: null, folderId: null };
  }
}

// An invite link (?invite=…) is remembered until the person has signed in to accept it.
{
  const inv = params.get('invite');
  if (inv) {
    try {
      localStorage.setItem(INVITE_KEY, inv);
    } catch {
      /* ignore */
    }
    history.replaceState(null, '', window.location.pathname + window.location.hash);
  }
}
const notionJustConnected = takeNotionToken();

export default function App() {
  if (SHARE_ID) return <SharedView shareId={SHARE_ID} />;
  return <Main />;
}

function Main() {

  const [settings, setSettings] = useSettings();
  const gpu = useGpu();
  const session = useSession();
  const accounts = !!supabase;
  const [view, setView] = useState<View>(viewFromHash);
  const [signIn, setSignIn] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [recent, setRecent] = useState<{ id: string; title: string }[]>([]);
  const [savedCount, bumpSaved] = useReducer((n: number) => n + 1, 0);
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const picker = useRef<HTMLInputElement>(null);
  const [place, setPlaceState] = useState<Place>(loadPlace);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [teamsKey, bumpTeams] = useReducer((n: number) => n + 1, 0);
  const [notice, setNotice] = useState<string | null>(null);
  const placeRef = useRef(place);
  placeRef.current = place;
  const setPlace = useCallback((p: Place) => {
    setPlaceState(p);
    try {
      localStorage.setItem(PLACE_KEY, JSON.stringify(p));
    } catch {
      /* ignore */
    }
  }, []);

  const sessionRef = useRef(session);
  sessionRef.current = session;
  const runner = useRef<Transcriber | null>(null);

  const save = useCallback(async (job: Job) => {
    const t = runner.current;
    if (!t || !sessionRef.current || job.saved === 'saving' || job.saved === 'saved') return;
    t.patch(job, { saved: 'saving' });
    try {
      await saveTranscript(job.file.name, job.settings, job.length, job.segments, placeRef.current);
      t.patch(job, { saved: 'saved' });
      bumpSaved();
    } catch {
      t.patch(job, { saved: 'failed' });
    }
  }, []);

  // Finished transcripts are saved automatically while signed in.
  runner.current ??= new Transcriber(rerender, (job) => void save(job));
  const t = runner.current;

  useEffect(() => {
    const onHash = () => setView(viewFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    if (session) setSignIn(false);
  }, [session]);

  // A few recent saved transcripts for the sidebar.
  useEffect(() => {
    if (!session) {
      setRecent([]);
      return;
    }
    listTranscripts('', { workspaceId: place.workspaceId, folderId: null, userId: session.user.id }).then(
      (list) => setRecent(list.slice(0, 5).map((x) => ({ id: x.id, title: x.title }))),
      () => setRecent([]),
    );
  }, [session, savedCount, place.workspaceId]);

  // Teams, and joining one from an invite link once signed in.
  useEffect(() => {
    if (!session) {
      setWorkspaces([]);
      return;
    }
    let inv: string | null = null;
    try {
      inv = localStorage.getItem(INVITE_KEY);
    } catch {
      inv = null;
    }
    const load = () =>
      listWorkspaces(session.user.id).then((ws) => {
        setWorkspaces(ws);
        if (placeRef.current.workspaceId && !ws.some((w) => w.id === placeRef.current.workspaceId)) setPlace({ workspaceId: null, folderId: null });
      }, () => setWorkspaces([]));
    if (inv) {
      localStorage.removeItem(INVITE_KEY);
      acceptInvite(inv).then(
        (ws) => {
          setPlace({ workspaceId: ws, folderId: null });
          setNotice('You joined the team. Its transcripts are under Team transcripts.');
          void load();
        },
        (e: Error) => {
          setNotice(e.message);
          void load();
        },
      );
    } else void load();
  }, [session, teamsKey, setPlace]);

  // Someone opened an invite link while signed out: ask them to sign in.
  useEffect(() => {
    if (!accounts || session) return;
    try {
      if (localStorage.getItem(INVITE_KEY)) {
        setNotice('Sign in to join the team you were invited to.');
        setSignIn(true);
      }
    } catch {
      /* ignore */
    }
  }, [accounts, session]);

  // Back from connecting Notion: finish the export that sent them there.
  useEffect(() => {
    if (!notionJustConnected) return;
    const d = pendingNotionExport();
    if (!d) return;
    exportToNotion(d).then(
      (url) => url && setNotice(`Saved to Notion: ${url}`),
      (e: Error) => setNotice(e.message),
    );
  }, []);

  // Warn before closing the tab in the middle of a transcription.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (runner.current?.busy) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const add = (files: File[]) => {
    if (!files.length) return;
    files.forEach((f) => t.add(f, settings));
    // Show the first of the new files: it is the one that runs first.
    setSelected(t.jobs[files.length - 1]?.id ?? null);
    if (view !== 'home') window.location.hash = '';
  };

  // Files can be dropped anywhere on the page.
  const drag = {
    onDragOver: (e: React.DragEvent) => {
      if (![...e.dataTransfer.types].includes('Files')) return;
      e.preventDefault();
      setOver(true);
    },
    onDragLeave: (e: React.DragEvent) => {
      if (!e.relatedTarget) setOver(false);
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      setOver(false);
      add([...e.dataTransfer.files]);
    },
  };

  const job = t.jobs.find((j) => j.id === selected) ?? t.jobs[0] ?? null;
  const account = (j: Job): Account | undefined =>
    accounts
      ? {
          signedIn: !!session,
          onSave: () => void save(j),
          onSignIn: () => setSignIn(true),
          onOpenHistory: () => (window.location.hash = 'history'),
        }
      : undefined;
  const newTranscript = () => {
    window.location.hash = '';
    picker.current?.click();
  };

  return (
    <div className={`app${job ? ' has-dock' : ''}`} {...drag}>
      <div className="ambient" aria-hidden="true" />
      <MobileBar view={view} session={session} accounts={accounts} onSignIn={() => setSignIn(true)} />
      <div className="shell glass-frame">
        <Sidebar
          view={view}
          session={session}
          accounts={accounts}
          onSignIn={() => setSignIn(true)}
          onNew={newTranscript}
          recent={recent}
          workspaces={workspaces}
          workspaceId={place.workspaceId}
          onWorkspace={(id) => setPlace({ workspaceId: id, folderId: null })}
          onWorkspaceCreated={(id) => {
            setPlace({ workspaceId: id, folderId: null });
            bumpTeams();
            window.location.hash = 'history';
          }}
        />
        <main className="main">
          <div className="crumbs">
            <a href="#">Home</a>
            <Icon name="chevron" size={14} />
            <span>{view === 'history' ? (place.workspaceId ? 'Team transcripts' : 'My transcripts') : 'New transcript'}</span>
          </div>
          {notice && (
            <p className="notice glass" role="status">
              {notice}{' '}
              <button className="link" onClick={() => setNotice(null)}>
                Dismiss
              </button>
            </p>
          )}
          {view === 'history' ? (
            <>
              {session && (
                <div className="mobile-only">
                  <WorkspaceSwitcher
                    workspaces={workspaces}
                    current={place.workspaceId}
                    onPick={(id) => setPlace({ workspaceId: id, folderId: null })}
                    onCreated={(id) => {
                      setPlace({ workspaceId: id, folderId: null });
                      bumpTeams();
                    }}
                  />
                </div>
              )}
              <History
                session={session}
                onSignIn={() => setSignIn(true)}
                refreshKey={savedCount + teamsKey}
                place={place}
                onPlace={setPlace}
                workspace={workspaces.find((w) => w.id === place.workspaceId) ?? null}
                onTeamsChanged={() => {
                  setPlace({ workspaceId: null, folderId: null });
                  bumpTeams();
                }}
              />
            </>
          ) : (
            <>
              <Hero ref={picker} over={over} onFiles={add} onPick={() => picker.current?.click()} />
              <JobList jobs={t.jobs} selected={job?.id ?? null} onSelect={setSelected} />
              {job && <TranscriptView job={job} account={account(job)} onPatch={(p) => t.patch(job, p)} />}
            </>
          )}
        </main>
        <SidePanel settings={<SettingsPanel settings={settings} onChange={setSettings} gpu={gpu} />} jobs={t.jobs} onSelect={setSelected} />
      </div>
      <BottomBar job={job} onCancel={(id) => t.cancel(id)} />
      {over && (
        <div className="drop-hint" aria-hidden="true">
          <Icon name="upload" size={36} />
          Drop to transcribe
        </div>
      )}
      {accounts && <SignInDialog open={signIn} onClose={() => setSignIn(false)} />}
    </div>
  );
}
