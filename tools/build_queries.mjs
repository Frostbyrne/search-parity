// Build a shared retrieval task per language from FLORES-200 devtest.
// Docs = 1012 sentences. Gold words = ICU UAX#29 word segmentation (Intl.Segmenter, with dictionary
// segmentation for Thai/Lao/Khmer/Burmese/CJK). Queries = up to 200 word types with document frequency 1..5,
// length >= 2 graphemes, letters only; relevant docs = docs whose gold segmentation contains the word.
import fs from 'fs';
const D = 'data/flores200/devtest';
const SCRIPT = { Arab: 'Arabic', Armn: 'Armenian', Beng: 'Bengali', Cyrl: 'Cyrillic', Deva: 'Devanagari', Ethi: 'Ethiopic', Geor: 'Georgian', Grek: 'Greek',
  Gujr: 'Gujarati', Guru: 'Gurmukhi', Hang: 'Hangul', Hans: 'Han', Hant: 'Han', Hebr: 'Hebrew', Jpan: 'Han|Hiragana|Katakana', Khmr: 'Khmer', Knda: 'Kannada',
  Laoo: 'Lao', Latn: 'Latin', Mlym: 'Malayalam', Mymr: 'Myanmar', Olck: 'Ol_Chiki', Orya: 'Oriya', Sinh: 'Sinhala', Taml: 'Tamil', Telu: 'Telugu',
  Tfng: 'Tifinagh', Thai: 'Thai', Tibt: 'Tibetan' };
fs.mkdirSync('data/tasks', { recursive: true });
const seg = new Intl.Segmenter('und', { granularity: 'word' });
const graph = new Intl.Segmenter('und', { granularity: 'grapheme' });
let seed = 1;
const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
for (const f of fs.readdirSync(D).sort()) {
  const code = f.replace('.devtest', '');
  // per-language locale hint improves dictionary segmentation for th/lo/km/my/zh/ja
  const lang = code.split('_')[0];
  const loc = { tha: 'th', lao: 'lo', khm: 'km', mya: 'my', shn: 'my', zho: 'zh', yue: 'zh', jpn: 'ja', bod: 'bo', dzo: 'dz' }[lang] || 'und';
  const S = new Intl.Segmenter(loc, { granularity: 'word' });
  const docs = fs.readFileSync(`${D}/${f}`, 'utf8').replace(/\n$/, '').split('\n').map(s => s.normalize('NFC'));
  const df = new Map();
  docs.forEach((d, i) => {
    const seen = new Set();
    for (const w of S.segment(d)) if (w.isWordLike) seen.add(w.segment.toLowerCase());
    for (const w of seen) { if (!df.has(w)) df.set(w, []); df.get(w).push(i); }
  });
  const sc = SCRIPT[code.split('_')[1]].split('|').map(x => `\\p{Script_Extensions=${x}}`).join('');
  const inScript = new RegExp(`^(?:[${sc}]|\\p{M})+$`, 'u');
  const cands = [...df.entries()].filter(([w, ids]) => ids.length <= 5 && /^[\p{L}\p{M}]+$/u.test(w) && inScript.test(w) && [...graph.segment(w)].length >= 2);
  cands.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  seed = 12345;
  for (let i = cands.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [cands[i], cands[j]] = [cands[j], cands[i]]; }
  const queries = cands.slice(0, 200).map(([q, rel]) => ({ q, rel }));
  fs.writeFileSync(`data/tasks/${code}.json`, JSON.stringify({ code, docs, queries }));
  if (queries.length < 200 || ['eng_Latn', 'hin_Deva', 'tha_Thai', 'zho_Hans', 'amh_Ethi'].includes(code)) console.log(code, cands.length, queries.length, queries.slice(0, 4).map(x => x.q).join(' | '));
}
