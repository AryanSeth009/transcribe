import { useRef, useState } from 'react';

const ACCEPT = 'audio/*,video/*,.mp3,.m4a,.wav,.ogg,.opus,.webm,.mp4,.aac,.flac';

export function DropZone({ onFiles }: { onFiles: (files: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <>
      <div
        className={`drop${over ? ' over' : ''}`}
        tabIndex={0}
        role="button"
        aria-label="Choose audio or video files"
        onClick={() => input.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            input.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          onFiles([...e.dataTransfer.files]);
        }}
      >
        <strong>Drop audio or video here</strong>
        <span>or tap to choose files. MP3, M4A, WAV, OGG, MP4 and WebM work, several at once is fine.</span>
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
    </>
  );
}
