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
- Optional accounts (Google or email link, through Supabase): finished transcripts are saved to **My transcripts**, where they can be searched, read, copied, downloaded, renamed and deleted. Only text is stored, never audio. Without Supabase keys the site works as before, with no sign-in.

## Stack

React 19, TypeScript and Vite. Whisper runs through [Transformers.js](https://github.com/huggingface/transformers.js) and Silero VAD through [ONNX Runtime Web](https://onnxruntime.ai/), each in its own Web Worker so the page stays responsive.

```
src/
  App.tsx                    page layout
  components/                TopBar, Header, DropZone, SettingsPanel, JobCard, History, SignInDialog
  lib/runner.ts              job queue: decode, skip silence, transcribe
  lib/audio.ts               decoding, joining speech, mapping timestamps back
  lib/repeats.ts             repetition-loop clean-up
  lib/format.ts              timestamps, .txt and .srt output, copy and download
  lib/models.ts              model and language lists
  lib/supabase.ts, auth.ts   optional Supabase client and sign-in
  lib/history.ts             saved transcripts: save, list, search, rename, delete
supabase/schema.sql          database table and access rules
  workers/whisper.worker.ts  Whisper
  workers/vad.worker.ts      Silero VAD
```

## Set up accounts (Supabase)

1. Create a free project at [supabase.com](https://supabase.com/dashboard).
2. In **SQL Editor**, run [`supabase/schema.sql`](supabase/schema.sql). It creates the `transcripts` table with row-level security, so each person only sees their own.
3. In **Authentication → URL Configuration**, set **Site URL** to your site (for example `https://your-app.vercel.app`) and add it under **Redirect URLs**, plus `http://localhost:5173` for development.
4. Email sign-in links work out of the box. For Google: **Authentication → Sign In / Providers → Google**, turn it on and paste a Client ID and Secret from Google Cloud Console (OAuth client of type *Web application*, with the callback URL that Supabase shows as an authorized redirect URI).
5. If you connected Supabase to Vercel with the Vercel integration, the keys are already there: the app also reads `NEXT_PUBLIC_SUPABASE_URL` / `SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` / `SUPABASE_ANON_KEY` (never the service-role key). Redeploy once after connecting. Otherwise, copy the **Project URL** and the **anon / publishable key** (Project Settings → API) into `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`: in `.env.local` for development (see `.env.example`) and in Vercel under **Settings → Environment Variables**, then redeploy.

## Develop

```sh
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check and build into dist/
```

## Deploy on Vercel

Import the repository at [vercel.com/new](https://vercel.com/new). Vercel detects Vite; the defaults (`npm run build`, output `dist`) work as they are. Every push to `main` redeploys.
