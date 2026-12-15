import type { ModelKey } from '../types';

export interface ModelInfo {
  key: ModelKey;
  id: string;
  name: string;
  label: string;
  english?: boolean;
  /** Too slow without a graphics card. */
  gpuOnly?: boolean;
}

export const MODELS: ModelInfo[] = [
  { key: 'tiny', id: 'onnx-community/whisper-tiny', name: 'whisper-tiny', label: 'Fastest (about 40 MB)' },
  { key: 'base', id: 'onnx-community/whisper-base', name: 'whisper-base', label: 'Balanced (about 80 MB)' },
  { key: 'small', id: 'onnx-community/whisper-small', name: 'whisper-small', label: 'Accurate (about 250 MB)' },
  { key: 'distil', id: 'onnx-community/distil-small.en', name: 'distil-small.en', label: 'English only, fast and accurate (about 170 MB)', english: true },
  { key: 'turbo', id: 'onnx-community/whisper-large-v3-turbo', name: 'whisper-large-v3-turbo', label: 'Best, needs a graphics card (about 560 MB)', gpuOnly: true },
];

export const model = (key: ModelKey): ModelInfo => MODELS.find((m) => m.key === key) ?? MODELS[1];

export const LANGUAGES: [string, string][] = [
  ['', 'Detect automatically'], ['english', 'English'], ['hindi', 'Hindi'], ['marathi', 'Marathi'], ['gujarati', 'Gujarati'],
  ['bengali', 'Bengali'], ['tamil', 'Tamil'], ['telugu', 'Telugu'], ['kannada', 'Kannada'], ['malayalam', 'Malayalam'],
  ['punjabi', 'Punjabi'], ['urdu', 'Urdu'], ['nepali', 'Nepali'], ['spanish', 'Spanish'], ['french', 'French'],
  ['german', 'German'], ['portuguese', 'Portuguese'], ['italian', 'Italian'], ['russian', 'Russian'], ['arabic', 'Arabic'],
  ['japanese', 'Japanese'], ['korean', 'Korean'], ['chinese', 'Chinese'], ['indonesian', 'Indonesian'], ['turkish', 'Turkish'],
];
