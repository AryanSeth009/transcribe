import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { BottomBar } from './components/BottomBar';
import { Hero } from './components/Hero';
import { History } from './components/History';
import { Icon } from './components/Icon';
import { JobList } from './components/JobList';
import { SettingsPanel } from './components/SettingsPanel';
import { SidePanel } from './components/SidePanel';
import { MobileBar, Sidebar } from './components/Sidebar';
import { SignInDialog } from './components/SignInDialog';
import { TranscriptView, type Account } from './components/TranscriptView';
import { useSession } from './lib/auth';
import { listTranscripts, saveTranscript } from './lib/history';
import { Transcriber, type Job } from './lib/runner';
import { useGpu, useSettings } from './lib/settings';
import { supabase } from './lib/supabase';
import type { View } from './types';

const viewFromHash = (): View => (window.location.hash === '#history' ? 'history' : 'home');

export default function App() {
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

  const sessionRef = useRef(session);
  sessionRef.current = session;
  const runner = useRef<Transcriber | null>(null);

  const save = useCallback(async (job: Job) => {
    const t = runner.current;
    if (!t || !sessionRef.current || job.saved === 'saving' || job.saved === 'saved') return;
    t.patch(job, { saved: 'saving' });
    try {
      await saveTranscript(job.file.name, job.settings, job.length, job.segments);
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
    listTranscripts('').then(
      (list) => setRecent(list.slice(0, 5).map((x) => ({ id: x.id, title: x.title }))),
      () => setRecent([]),
    );
  }, [session, savedCount]);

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
        <Sidebar view={view} session={session} accounts={accounts} onSignIn={() => setSignIn(true)} onNew={newTranscript} recent={recent} />
        <main className="main">
          <div className="crumbs">
            <a href="#">Home</a>
            <Icon name="chevron" size={14} />
            <span>{view === 'history' ? 'My transcripts' : 'New transcript'}</span>
          </div>
          {view === 'history' ? (
            <History session={session} onSignIn={() => setSignIn(true)} refreshKey={savedCount} />
          ) : (
            <>
              <Hero ref={picker} over={over} onFiles={add} onPick={() => picker.current?.click()} />
              <JobList jobs={t.jobs} selected={job?.id ?? null} onSelect={setSelected} />
              {job && <TranscriptView job={job} account={account(job)} />}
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
