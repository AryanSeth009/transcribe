# Transcribe

Turn voice notes, calls and videos into timestamped text, right in the browser. Whisper runs on the visitor's own device, so there is no server, no API key and no cost, and audio is never uploaded.

## Features

- Drop in one or several audio or video files (MP3, M4A, WAV, OGG, MP4, WebM and more). Text appears line by line with timestamps and a time-left estimate.
- Models, all free and run locally:
  - Fastest: `whisper-tiny` (about 40 MB)
  - Balanced: `whisper-base` (about 80 MB)
  - Accurate: `whisper-small` (about 250 MB)
  - English only, fast and accurate: `distil-small.en` (about 170 MB)
  - Best: `whisper-large-v3-turbo` (about 560 MB, offered only when the browser has a usable graphics card)
- Silence skipping with [Silero VAD](https://github.com/snakers4/silero-vad): only speech is sent to Whisper, and timestamps still match the original recording.
- Lighter weights: 8-bit on the processor; on the graphics card (WebGPU), half precision or 4-bit where supported. Falls back to the processor if the graphics card fails.
- Repetition loops are caught: that minute is decoded again with repeats forbidden, and any leftover repeats are collapsed.
- Spoken language detected or chosen, with optional translation to English.
- One-click **Copy whole transcript**, download as `.txt` (`[HH:MM:SS - HH:MM:SS] text`) or `.srt` subtitles.

## Stack

React 19, TypeScript and Vite. Whisper runs through [Transformers.js](https://github.com/huggingface/transformers.js) and Silero VAD through [ONNX Runtime Web](https://onnxruntime.ai/), each in its own Web Worker so the page stays responsive.

```
src/
  App.tsx                    page layout
  components/                Header, DropZone, SettingsPanel, JobCard
  lib/runner.ts              job queue: decode, skip silence, transcribe
  lib/audio.ts               decoding, joining speech, mapping timestamps back
  lib/repeats.ts             repetition-loop clean-up
  lib/format.ts              timestamps, .txt and .srt output, copy and download
  lib/models.ts              model and language lists
  workers/whisper.worker.ts  Whisper
  workers/vad.worker.ts      Silero VAD
```

## Develop

```sh
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check and build into dist/
```

## Deploy on Vercel

Import the repository at [vercel.com/new](https://vercel.com/new). Vercel detects Vite; the defaults (`npm run build`, output `dist`) work as they are. Every push to `main` redeploys.
