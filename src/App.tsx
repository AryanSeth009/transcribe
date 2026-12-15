import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { DropZone } from './components/DropZone';
import { Header } from './components/Header';
import { History } from './components/History';
import { JobCard } from './components/JobCard';
import { SettingsPanel } from './components/SettingsPanel';
import { SignInDialog } from './components/SignInDialog';
import { TopBar, type View } from './components/TopBar';
import { useSession } from './lib/auth';
import { saveTranscript } from './lib/history';
import { Transcriber, type Job } from './lib/runner';
import { useGpu, useSettings } from './lib/settings';
import { supabase } from './lib/supabase';

const HOW = [
  ['First run downloads the model', 'Between 40 MB and 560 MB once, depending on quality. After that it is cached in your browser.'],
  ['Keep this tab open', 'A 30 minute recording takes roughly 5 to 20 minutes on a laptop. Phones work but are slower.'],
  ['Private by design', 'Your audio is processed on your device and never uploaded. If you sign in, only the text is saved to your account.'],
];

const viewFromHash = (): View => (window.location.hash === '#history' ? 'history' : 'home');

export default function App() {
  const [settings, setSettings] = useSettings();
  const gpu = useGpu();
  const session = useSession();
  const accounts = !!supabase;
  const [view, setView] = useState<View>(viewFromHash);
  const [signIn, setSignIn] = useState(false);
  const [savedCount, bumpSaved] = useReducer((n: number) => n + 1, 0);
  const [, rerender] = useReducer((n: number) => n + 1, 0);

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

  useEffect(() => {
    const onHash = () => setView(viewFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Close the sign-in window once signed in.
  useEffect(() => {
    if (session) setSignIn(false);
  }, [session]);

  // Warn before closing the tab in the middle of a transcription.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (runner.current?.busy) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const t = runner.current;
  const account = accounts
    ? (job: Job) => ({
        signedIn: !!session,
        onSave: () => void save(job),
        onSignIn: () => setSignIn(true),
        onOpenHistory: () => (window.location.hash = 'history'),
      })
    : undefined;

  return (
    <>
      <TopBar view={view} session={session} accounts={accounts} onSignIn={() => setSignIn(true)} />
      {view === 'home' && <Header />}
      <main>
        {view === 'history' ? (
          <div className="wrap">
            <History session={session} onSignIn={() => setSignIn(true)} refreshKey={savedCount} />
          </div>
        ) : (
          <div className="wrap layout">
            <section>
              <DropZone onFiles={(files) => files.forEach((f) => t.add(f, settings))} />
              <div className="jobs">
                {t.jobs.map((job) => (
                  <JobCard key={job.id} job={job} onCancel={() => t.cancel(job.id)} account={account?.(job)} />
                ))}
              </div>
              <div className="how">
                {HOW.map(([h, p]) => (
                  <div key={h}>
                    <h3>{h}</h3>
                    <p>{p}</p>
                  </div>
                ))}
              </div>
            </section>
            <SettingsPanel settings={settings} onChange={setSettings} gpu={gpu} />
          </div>
        )}
      </main>
      <footer>
        <div className="wrap">Powered by OpenAI Whisper and Silero VAD, running in your browser with Transformers.js and ONNX Runtime.</div>
      </footer>
      {accounts && <SignInDialog open={signIn} onClose={() => setSignIn(false)} />}
    </>
  );
}
