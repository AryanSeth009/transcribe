import { useEffect, useState } from 'react';
import { MODELS } from './models';
import type { Settings } from '../types';

const KEY = 'transcribe-settings';
const DEFAULTS: Settings = { model: 'base', language: '', task: 'transcribe', gpu: true, skipSilence: true, vocabulary: '' };

function load(): Settings {
  try {
    const s = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') } as Settings;
    if (!MODELS.some((m) => m.key === s.model)) s.model = DEFAULTS.model;
    return s;
  } catch {
    return DEFAULTS;
  }
}

/** The visitor's settings, remembered in this browser. */
export function useSettings() {
  const [settings, setSettings] = useState<Settings>(load);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
    } catch {
      /* private mode: settings just aren't remembered */
    }
  }, [settings]);
  return [settings, setSettings] as const;
}

/** null while checking, then whether WebGPU can give us a graphics card. */
export function useGpu(): boolean | null {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    const gpu = (navigator as unknown as { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
    if (!gpu) {
      setOk(false);
      return;
    }
    gpu.requestAdapter().then(
      (a) => setOk(!!a),
      () => setOk(false),
    );
  }, []);
  return ok;
}
