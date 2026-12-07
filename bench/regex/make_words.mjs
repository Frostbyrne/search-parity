// Word-token occurrences (ICU UAX#29, letters/marks/digits only) from the first 400 devtest sentences per language.
import fs from 'fs';
for (const f of fs.readdirSync('data/tasks')) {
  const t = JSON.parse(fs.readFileSync('data/tasks/' + f, 'utf8'));
  const S = new Intl.Segmenter('und', { granularity: 'word' });
  const out = [];
  for (const d of t.docs.slice(0, 400)) for (const w of S.segment(d)) if (w.isWordLike && /^[\p{L}\p{M}\p{N}]+$/u.test(w.segment)) out.push(w.segment);
  fs.writeFileSync(`bench/regex/words/${t.code}.txt`, out.join('\n') + '\n');
}
