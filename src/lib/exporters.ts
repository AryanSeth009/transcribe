import type { Segment } from '../types';
import { download, timestamp } from './format';

/** What every export needs: a title, the header line, and the timed lines. */
export interface Doc {
  title: string;
  header: string;
  segments: Segment[];
}

const safe = (s: string) => s.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'transcript';
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function toMarkdown(d: Doc): string {
  return `# ${d.title}\n\n_${d.header}_\n\n${d.segments.map((s) => `**${timestamp(s.start)}** ${s.text}`).join('\n\n')}\n`;
}

/** A plain HTML document: used for printing to PDF and for Google Docs. */
export function toHtml(d: Doc): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(d.title)}</title>
<style>
body{font:12pt/1.55 'Noto Sans','Noto Sans Devanagari',Arial,sans-serif;color:#111;margin:0 auto;max-width:720px;padding:24px}
h1{font-size:20pt;margin:0 0 4px}.h{color:#555;font-size:10pt;margin:0 0 18px}
p{margin:0 0 6px}b{color:#0a7a46;font-variant-numeric:tabular-nums;margin-right:10px}
@page{margin:18mm}
</style></head><body><h1>${esc(d.title)}</h1><p class="h">${esc(d.header)}</p>
${d.segments.map((s) => `<p><b>${timestamp(s.start)}</b>${esc(s.text)}</p>`).join('\n')}
</body></html>`;
}

/** Word document, built in the browser. */
export async function downloadDocx(d: Doc) {
  const { Document, Packer, Paragraph, TextRun, HeadingLevel } = await import('docx');
  const doc = new Document({
    creator: 'Transcribe',
    title: d.title,
    sections: [
      {
        children: [
          new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(d.title)] }),
          new Paragraph({ children: [new TextRun({ text: d.header, italics: true, color: '666666', size: 20 })], spacing: { after: 240 } }),
          ...d.segments.map(
            (s) =>
              new Paragraph({
                spacing: { after: 80 },
                children: [new TextRun({ text: `${timestamp(s.start)}   `, bold: true, color: '0A7A46' }), new TextRun(s.text)],
              }),
          ),
        ],
      },
    ],
  });
  const blob = await Packer.toBlob(doc);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${safe(d.title)}.docx`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/**
 * PDF through the browser's own print dialog ("Save as PDF"). Unlike PDF
 * libraries, this lays out Hindi and every other script correctly.
 */
export function printPdf(d: Doc) {
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
  document.body.append(f);
  const w = f.contentWindow!;
  w.document.open();
  w.document.write(toHtml(d).replace('</head>', '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans:wght@400;700&family=Noto+Sans+Devanagari:wght@400;700&display=swap"></head>'));
  w.document.close();
  const go = () => {
    w.focus();
    w.print();
    setTimeout(() => f.remove(), 60000);
  };
  // Give the fonts a moment to arrive before printing.
  void (w.document.fonts?.ready ?? Promise.resolve()).then(() => setTimeout(go, 300));
}

export function downloadMarkdown(d: Doc) {
  download(`${safe(d.title)}.md`, toMarkdown(d));
}
