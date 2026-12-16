import { useEffect, useRef, useState } from 'react';
import { copy, download, toSrt, toText } from '../lib/format';
import { downloadDocx, downloadMarkdown, printPdf, toMarkdown, type Doc } from '../lib/exporters';
import { exportToGoogleDocs, googleEnabled } from '../lib/google';
import { exportToNotion, notionEnabled } from '../lib/notion';
import { Icon } from './Icon';

const safe = (s: string) => s.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'transcript';

/** One "Export" button that opens every way out: files, Google Docs and Notion. */
export function ExportMenu({ doc, compact }: { doc: Doc; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<{ text: string; href?: string } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  const run = async (label: string, fn: () => Promise<string | null | void> | void) => {
    setOpen(false);
    try {
      setStatus({ text: `${label}…` });
      const href = await fn();
      setStatus(href ? { text: `Opened in ${label}`, href } : null);
    } catch (e) {
      setStatus({ text: (e as Error).message });
    }
  };

  const items: [string, () => Promise<string | null | void> | void][] = [
    ['Word (.docx)', () => downloadDocx(doc)],
    ['PDF', () => printPdf(doc)],
    ['Text (.txt)', () => download(`${safe(doc.title)}_transcript.txt`, toText(doc.header, doc.segments))],
    ['Subtitles (.srt)', () => download(`${safe(doc.title)}.srt`, toSrt(doc.segments))],
    ['Markdown (.md)', () => downloadMarkdown(doc)],
    [
      'Copy for Notion',
      async () => {
        await copy(toMarkdown(doc));
        setStatus({ text: 'Copied. Paste into any Notion page.' });
        setTimeout(() => setStatus(null), 3000);
        return undefined;
      },
    ],
  ];
  if (googleEnabled) items.push(['Google Docs', () => exportToGoogleDocs(doc)]);
  if (notionEnabled) items.push(['Notion', () => exportToNotion(doc)]);

  return (
    <div className="menu-wrap" ref={box}>
      <button className={compact ? 'round' : 'ghost small'} aria-haspopup="menu" aria-expanded={open} title="Export" aria-label="Export" onClick={() => setOpen(!open)}>
        <Icon name="download" size={18} />
        {!compact && 'Export'}
      </button>
      {open && (
        <div className="menu glass" role="menu">
          {items.map(([label, fn]) => (
            <button key={label} role="menuitem" onClick={() => void run(label.replace(/ \(.*\)$/, ''), fn)}>
              <Icon name="file" size={16} /> {label}
            </button>
          ))}
        </div>
      )}
      {status && (
        <p className="menu-status" role="status">
          {status.href ? (
            <a href={status.href} target="_blank" rel="noreferrer">
              {status.text}
            </a>
          ) : (
            status.text
          )}
        </p>
      )}
    </div>
  );
}
