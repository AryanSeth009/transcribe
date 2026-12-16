import { useState } from 'react';
import { suggestTarget, TARGET_NAME, translateSegments, type Target } from '../lib/translate';
import type { Segment } from '../types';
import { Icon } from './Icon';

export type ViewLang = 'original' | Target;

interface Props {
  segments: Segment[];
  translations: Partial<Record<Target, Segment[]>>;
  view: ViewLang;
  onTranslated: (target: Target, segments: Segment[]) => void;
  onView: (v: ViewLang) => void;
}

/** Translate between Hindi and English in the browser, and switch which version is shown. */
export function TranslateControl({ segments, translations, view, onTranslated, onView }: Props) {
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const suggested = suggestTarget(segments);
  const targets: Target[] = suggested === 'en' ? ['en', 'hi'] : ['hi', 'en'];
  const have = (Object.keys(translations) as Target[]).filter((t) => translations[t]);

  const go = async (target: Target) => {
    if (translations[target]) return onView(target);
    setBusy(true);
    try {
      const out = await translateSegments(segments, target, setStatus);
      onTranslated(target, out);
      onView(target);
      setStatus(null);
    } catch (e) {
      setStatus((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="translate">
      {have.length > 0 && (
        <div className="seg-toggle" role="group" aria-label="Show">
          <button aria-pressed={view === 'original'} onClick={() => onView('original')}>
            Original
          </button>
          {have.map((t) => (
            <button key={t} aria-pressed={view === t} onClick={() => onView(t)}>
              {TARGET_NAME[t]}
            </button>
          ))}
        </div>
      )}
      {targets
        .filter((t) => !translations[t])
        .map((t) => (
          <button key={t} className="ghost small" disabled={busy} onClick={() => void go(t)}>
            <Icon name="translate" size={16} /> Translate to {TARGET_NAME[t]}
          </button>
        ))}
      {status && <p className="note">{status}</p>}
    </div>
  );
}
