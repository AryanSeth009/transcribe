import { forwardRef } from 'react';
import { Icon } from './Icon';

const ACCEPT = 'audio/*,video/*,.mp3,.m4a,.wav,.ogg,.opus,.webm,.mp4,.aac,.flac';
const BARS = Array.from({ length: 42 }, (_, i) => 0.2 + 0.8 * Math.abs(Math.sin(i * 0.55) * Math.cos(i * 0.17 + 1)));

interface Props {
  over: boolean;
  onFiles: (files: File[]) => void;
  onPick: () => void;
}

/** The big card at the top: what the site does, and the button to choose files. */
export const Hero = forwardRef<HTMLInputElement, Props>(function Hero({ over, onFiles, onPick }, input) {
  return (
    <section className={`hero glass${over ? ' over' : ''}`}>
      <div className="hero-copy">
        <span className="badge">
          <Icon name="lock" size={14} /> Free · runs on your device
        </span>
        <h1>Turn any recording into text</h1>
        <p>Voice notes, calls and videos become a timestamped transcript. Nothing you add is uploaded.</p>
        <div className="hero-actions">
          <button className="play" onClick={onPick} aria-label="Choose audio or video files">
            <Icon name="upload" size={26} />
          </button>
          <div>
            <strong>Choose files</strong>
            <span>or drop them anywhere on the page</span>
          </div>
        </div>
      </div>
      <div className="hero-art" aria-hidden="true">
        {BARS.map((h, i) => (
          <i key={i} style={{ height: `${h * 100}%` }} />
        ))}
      </div>
      <input
        ref={input}
        id="pick"
        className="visually-hidden"
        type="file"
        accept={ACCEPT}
        multiple
        onChange={(e) => {
          onFiles([...(e.target.files ?? [])]);
          e.target.value = '';
        }}
      />
    </section>
  );
});
