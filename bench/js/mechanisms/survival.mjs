// Analyzer-level mechanism measurement over all 204 tasks (no ranking involved).
// For each library's default analyzer and each gold query q (with its first relevant doc d):
//   frag  = query analyzes to >1 term (word broken into pieces)
//   empty = query analyzes to 0 terms (word deleted)
//   match = query analyzes to exactly 1 term AND that term occurs among the analyzed terms of d
// Run: nice -n 19 taskset -c 6 node mechanisms/survival.mjs > mechanisms/survival.tsv
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import lunr from 'lunr';
import MiniSearch from 'minisearch';
import { Encoder } from 'flexsearch';
import { tokenizer as oramaTok } from '@orama/orama/components';
import { tokenizeUnicode, tokenizeSegmenter } from '../fix/tokenize.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const runPipe = (p, s) => p.run(lunr.tokenizer(s)).map(String);
const lunrIdx = new lunr.Pipeline(); lunrIdx.add(lunr.trimmer, lunr.stopWordFilter, lunr.stemmer);
const lunrQry = new lunr.Pipeline(); lunrQry.add(lunr.stemmer);
const msTok = MiniSearch.getDefault('tokenize'), msProc = MiniSearch.getDefault('processTerm');
const flex = new Encoder();
const orama = oramaTok.createTokenizer();

const A = {
  lunr: { doc: (s) => runPipe(lunrIdx, s).filter(Boolean), q: (s) => lunr.tokenizer(s).length ? runPipe(lunrQry, s) : [] },
  minisearch: { doc: (s) => msTok(s).map((t) => msProc(t)).filter(Boolean) },
  flexsearch: { doc: (s) => flex.encode(s) },
  orama: { doc: (s) => orama.tokenize(s) },
  fixUnicode: { doc: tokenizeUnicode },
  fixSegmenter: { doc: tokenizeSegmenter },
};
const names = Object.keys(A);
console.log(['code', ...names.flatMap((n) => [`${n}_match`, `${n}_frag`, `${n}_empty`])].join('\t'));
for (const f of fs.readdirSync(path.join(ROOT, 'data/tasks')).sort()) {
  const t = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/tasks', f), 'utf8'));
  const row = [t.code];
  for (const n of names) {
    const a = A[n]; const qf = a.q || a.doc;
    let m = 0, fr = 0, em = 0;
    for (const { q, rel } of t.queries) {
      const qt = qf(q);
      if (qt.length === 0) { em++; continue; }
      if (qt.length > 1) { fr++; continue; }
      if (new Set(a.doc(t.docs[rel[0]])).has(qt[0])) m++;
    }
    const N = t.queries.length;
    row.push((m / N).toFixed(3), (fr / N).toFixed(3), (em / N).toFixed(3));
  }
  console.log(row.join('\t'));
}
