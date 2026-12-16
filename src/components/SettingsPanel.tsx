import { useEffect } from 'react';
import { LANGUAGES, MODELS, model as modelInfo } from '../lib/models';
import type { ModelKey, Settings, Task } from '../types';

interface Props {
  settings: Settings;
  onChange: (s: Settings) => void;
  gpu: boolean | null;
}

export function SettingsPanel({ settings, onChange, gpu }: Props) {
  const set = (patch: Partial<Settings>) => onChange({ ...settings, ...patch });
  const info = modelInfo(settings.model);
  const noGpu = gpu === false;

  // Without a graphics card the large model is far too slow, so pick the accurate one.
  useEffect(() => {
    if (noGpu && (info.gpuOnly || settings.gpu)) onChange({ ...settings, gpu: false, model: info.gpuOnly ? 'small' : settings.model });
  }, [noGpu, info.gpuOnly, settings, onChange]);

  return (
    <section className="card glass settings" id="settings">
      <h3>Settings</h3>
      <label htmlFor="model">Quality</label>
      <select id="model" value={settings.model} onChange={(e) => set({ model: e.target.value as ModelKey })}>
        {MODELS.map((m) => (
          <option key={m.key} value={m.key} disabled={m.gpuOnly && noGpu}>
            {m.gpuOnly && noGpu ? 'Best (needs a graphics card, not available here)' : m.label}
          </option>
        ))}
      </select>
      {info.english && <p className="note">This model only understands English, so language and translation are fixed.</p>}
      {info.gpuOnly && <p className="note">Whisper large-v3-turbo: the most accurate, and much faster than its size suggests on a graphics card.</p>}

      <label htmlFor="lang">Spoken language</label>
      <select id="lang" value={info.english ? 'english' : settings.language} disabled={info.english} onChange={(e) => set({ language: e.target.value })}>
        {LANGUAGES.map(([v, n]) => (
          <option key={v} value={v}>
            {n}
          </option>
        ))}
      </select>

      <label htmlFor="task">Output</label>
      <select id="task" value={info.english ? 'transcribe' : settings.task} disabled={info.english} onChange={(e) => set({ task: e.target.value as Task })}>
        <option value="transcribe">Text in the spoken language</option>
        <option value="translate">Translate to English</option>
      </select>

      <label htmlFor="vocab">Names and words to spell right</label>
      <textarea
        id="vocab"
        rows={3}
        placeholder="e.g. Sumedha, Dremel POC, Eigi"
        value={settings.vocabulary}
        onChange={(e) => set({ vocabulary: e.target.value })}
      />
      <p className="note">Comma or one per line. Close mishearings in the transcript are corrected to these spellings.</p>
      <label className="check">
        <input id="vad" type="checkbox" checked={settings.skipSilence} onChange={(e) => set({ skipSilence: e.target.checked })} /> Skip silence (faster, fewer mistakes)
      </label>
      <label className="check">
        <input id="gpu" type="checkbox" checked={settings.gpu && !noGpu} disabled={noGpu} onChange={(e) => set({ gpu: e.target.checked })} /> Use graphics card when possible
      </label>
      {noGpu && <p className="note">No usable graphics card here, so the processor does the work. Chrome or Edge on a laptop is fastest.</p>}
    </section>
  );
}
