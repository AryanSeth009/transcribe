import { useEffect, useReducer, useRef } from 'react';
import { DropZone } from './components/DropZone';
import { Header } from './components/Header';
import { JobCard } from './components/JobCard';
import { SettingsPanel } from './components/SettingsPanel';
import { Transcriber } from './lib/runner';
import { useGpu, useSettings } from './lib/settings';

const HOW = [
  ['First run downloads the model', 'Between 40 MB and 560 MB once, depending on quality. After that it is cached in your browser.'],
  ['Keep this tab open', 'A 30 minute recording takes roughly 5 to 20 minutes on a laptop. Phones work but are slower.'],
  ['Private by design', 'Your audio is processed on your device and never uploaded. Close the tab and it is gone.'],
];

export default function App() {
  const [settings, setSettings] = useSettings();
  const gpu = useGpu();
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const runner = useRef<Transcriber | null>(null);
  runner.current ??= new Transcriber(rerender);

  // Warn before closing the tab in the middle of a transcription.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (runner.current?.busy) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const t = runner.current;
  return (
    <>
      <Header />
      <main>
        <div className="wrap layout">
          <section>
            <DropZone onFiles={(files) => files.forEach((f) => t.add(f, settings))} />
            <div className="jobs">
              {t.jobs.map((job) => (
                <JobCard key={job.id} job={job} onCancel={() => t.cancel(job.id)} />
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
      </main>
      <footer>
        <div className="wrap">Powered by OpenAI Whisper and Silero VAD, running in your browser with Transformers.js and ONNX Runtime.</div>
      </footer>
    </>
  );
}
