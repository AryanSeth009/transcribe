# Transcribe

A one-page site that turns voice notes, calls and videos into timestamped text, like the `[00:00:00 - 00:00:02] ...` transcripts made with Whisper `small`.

- Whisper runs inside the visitor's browser through [Transformers.js](https://github.com/huggingface/transformers.js). There is no server, no API key and no cost, and audio never leaves the visitor's device.
- Models, all free and run locally:
  - Fastest: `whisper-tiny` (about 40 MB)
  - Balanced: `whisper-base` (about 80 MB)
  - Accurate: `whisper-small` (about 250 MB)
  - English only, fast and accurate: `distil-small.en` (about 170 MB)
  - Best: `whisper-large-v3-turbo` (about 560 MB, offered only when the browser has a usable graphics card)
- Silence skipping: the [Silero VAD](https://github.com/snakers4/silero-vad) model (2 MB) finds where people speak, and only that audio goes to Whisper. Timestamps still match the original recording. It can be turned off.
- Lighter weights: 8-bit on the processor; on the graphics card, half precision (fp16) or 4-bit where the GPU supports it.
- Repeated-phrase loops are caught: that minute is decoded again with repeats forbidden, and any leftover repeats are collapsed.
- Spoken language can be detected or chosen, and the output can be translated to English.
- Results: copy, download as `.txt` in the same format as the existing transcripts, or as `.srt` subtitles.
- Uses the graphics card through WebGPU where the browser offers one, and falls back to the processor.
- Files: `index.html` (page), `worker.js` (Whisper), `vad.js` (silence detection).

## Put it online with GitHub Pages

1. Open the repository's **Settings → Pages**.
2. Under **Build and deployment**, pick **Deploy from a branch**, branch `main`, folder `/ (root)`, and save.
3. After a minute the page is at `https://aryanseth009.github.io/transcribe/`.

Any static host works too (Netlify, Cloudflare Pages, Vercel): upload this folder as it is. It must be served over `https://` or `localhost`; opening `index.html` straight from disk does not work because browsers block module workers on `file://`.

## Run it locally

```sh
python3 -m http.server 8000
# open http://localhost:8000/
```
