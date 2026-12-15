/**
 * Safety net for Whisper's repetition loops. When a phrase of 1 to 12 words
 * repeats back to back more than twice (single words: more than four times),
 * keep two copies and mark the cut.
 */
export function collapseRepeats(text: string): string {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length < 6) return text;
  const norm = words.map((w) => w.toLowerCase().replace(/[^\p{L}\p{N}']/gu, ''));
  const out: string[] = [];
  let i = 0;
  let cut = false;
  while (i < words.length) {
    let skipped = false;
    for (let n = 1; n <= 12 && i + n * 3 <= words.length; n++) {
      let reps = 1;
      while (i + (reps + 1) * n <= words.length) {
        let same = true;
        for (let k = 0; k < n; k++) {
          if (!norm[i + k] || norm[i + k] !== norm[i + reps * n + k]) {
            same = false;
            break;
          }
        }
        if (!same) break;
        reps++;
      }
      if (reps > (n === 1 ? 4 : 2)) {
        out.push(...words.slice(i, i + 2 * n));
        i += reps * n;
        cut = skipped = true;
        break;
      }
    }
    if (!skipped) out.push(words[i++]);
  }
  return cut ? `${out.join(' ')} [repeats removed]` : text;
}
