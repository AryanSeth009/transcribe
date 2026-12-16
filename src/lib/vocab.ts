/**
 * Custom vocabulary: Whisper often hears a name or a piece of jargon almost
 * right ("Sundiath" for "Sumedha"). This corrects close mishearings to the
 * spellings the person gave, comparing runs of words of the same length.
 */

export function parseVocabulary(raw: string): string[] {
  return [...new Set(raw.split(/[\n,]/).map((t) => t.trim()).filter((t) => t.length >= 3))];
}

const norm = (w: string) => w.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '');

/** Edit distance with adjacent swaps (Damerau-Levenshtein, optimal string alignment). */
function distance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length];
}

/** Similar enough to be the same word misheard: about one wrong letter in four. */
function close(heard: string, term: string): boolean {
  if (!heard || heard === term) return heard === term;
  if (heard[0] !== term[0] && term.length < 6) return false;
  return distance(heard, term) <= Math.max(1, Math.floor(term.length / 4));
}

export function applyVocabulary(text: string, terms: string[]): string {
  if (!terms.length || !text) return text;
  const tokens = text.split(/(\s+)/); // keep the spacing
  const words = tokens.filter((_, i) => i % 2 === 0);
  for (const term of terms) {
    const parts = term.split(/\s+/);
    const target = parts.map(norm).join('');
    if (target.length < 3) continue;
    for (let i = 0; i + parts.length <= words.length; i++) {
      const run = words.slice(i, i + parts.length);
      const heard = run.map(norm).join('');
      if (heard === target && run.join(' ').replace(/[^\p{L}\p{N}\s]/gu, '') === term) continue;
      if (!close(heard, target)) continue;
      // Keep punctuation that was stuck to the first and last word.
      const lead = run[0].match(/^[^\p{L}\p{N}]*/u)?.[0] ?? '';
      const trail = run[run.length - 1].match(/[^\p{L}\p{N}]*$/u)?.[0] ?? '';
      words.splice(i, parts.length, lead + term + trail, ...Array(parts.length - 1).fill(''));
    }
  }
  return words.filter((w) => w !== '').join(' ');
}
