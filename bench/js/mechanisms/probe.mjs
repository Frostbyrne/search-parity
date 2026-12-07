// Minimal repros for MECHANISMS.md. Run: nice -n 19 taskset -c 6 node mechanisms/probe.mjs
import lunr from 'lunr';
import MiniSearch from 'minisearch';
import { Index, Encoder } from 'flexsearch';
import { create, insert, search } from '@orama/orama';
import { tokenizer as oramaTok } from '@orama/orama/components';
const { createTokenizer } = oramaTok;
import Fuse from 'fuse.js';
const show = (label, v) => console.log(label.padEnd(44), JSON.stringify(v));

console.log('--- lunr: trimmer');
const tok = (s) => lunr.tokenizer(s).map(t => t.toString());
const trim = (s) => lunr.tokenizer(s).map(t => lunr.trimmer(t).toString());
for (const s of ['कितने', 'café', 'élan', 'naïve', 'Привет', 'مرحبا', 'สวัสดีครับ']) show(`tokenize+trim ${s}`, { tok: tok(s), trimmed: trim(s) });
const L = (docs) => lunr(function () { this.ref('id'); this.field('text'); docs.forEach((text, id) => this.add({ id, text })); });
const li = L(['मधुमेह के रोगी', 'un café noir', 'Привет мир', 'the meaning of words']);
for (const q of ['मधुमेह', 'café', 'caf', 'Привет', 'among', 'meaning']) show(`lunr search ${q}`, li.search(q).map(r => r.ref));
show('lunr index terms', Object.keys(li.invertedIndex));

console.log('--- MiniSearch: no word segmentation for scriptio continua');
const ms = new MiniSearch({ fields: ['text'] });
ms.addAll([{ id: 0, text: 'ฉันชอบกินข้าวผัด' }, { id: 1, text: '我喜欢吃炒饭' }, { id: 2, text: 'मधुमेह के रोगी' }]);
for (const q of ['ข้าว', '炒饭', 'मधुमेह']) show(`minisearch search ${q}`, ms.search(q).map(r => r.id));
show('minisearch tokenize Thai', MiniSearch.getDefault('tokenize')('ฉันชอบกินข้าวผัด'));

console.log('--- FlexSearch: default Encoder splits on combining marks');
const enc = new Encoder();
for (const s of ['कितने', 'मधुमेह', 'தமிழ்', 'ภาษาไทย', 'می‌خواهم', 'tiếng Việt', '한국어']) show(`flex encode ${s}`, enc.encode(s));
const fi = new Index();
['मधुमेह के रोगी', 'मेहमान हमारे घर आए', 'देश में'].forEach((t, i) => fi.add(i, t));
show('flex search मधुमेह (only doc 0 has it)', fi.search('मधुमेह'));
show('flex search देश (only doc 2)', fi.search('देश'));

console.log('--- Orama: english splitter drops non-ASCII letters');
const otok = createTokenizer();
for (const s of ['कितने', 'für', 'straße', 'tiếng', 'naïve', 'Привет', 'año']) show(`orama tokenize ${s}`, otok.tokenize(s));
const db = create({ schema: { text: 'string' } });
for (const [i, t] of ['मधुमेह के रोगी', 'für die Straße', 'fahrrad'].entries()) insert(db, { id: String(i), text: t });
for (const q of ['मधुमेह', 'für', 'straße']) show(`orama search ${q}`, search(db, { term: q, limit: 10 }).hits.map(h => h.id));
for (const lang of ['hindi', 'nepali', 'arabic', 'tamil']) {
  try { const t = createTokenizer({ language: lang }); show(`orama ${lang} tokenize`, { hi: t.tokenize('कितने मधुमेह'), fa: t.tokenize('پرچم گربه'), ar: t.tokenize('مُحَمَّد'), ta: t.tokenize('தமிழ்') }); }
  catch (e) { show(`orama ${lang}`, String(e.message).slice(0, 60)); }
}
for (const lang of ['indian']) { const t = createTokenizer({ language: lang }); show(`orama ${lang} tokenize कितने मधुमेह`, t.tokenize('कितने मधुमेह')); }

console.log('--- Fuse: location/distance penalise matches far from the start');
const pad = 'x '.repeat(60);
const fuse = new Fuse([{ text: 'meaning at the start' }, { text: pad + 'meaning far away' }, { text: 'x '.repeat(20) + 'meaning mid' }], { keys: ['text'], includeScore: true });
show('fuse search meaning (includeScore only)', fuse.search('meaning').map(r => [r.refIndex, +r.score.toFixed(3)]));
const fuse2 = new Fuse([{ text: pad + 'meaning far away' }], { keys: ['text'], ignoreLocation: true, includeScore: true });
show('fuse ignoreLocation:true', fuse2.search('meaning').map(r => [r.refIndex, +r.score.toFixed(3)]));
