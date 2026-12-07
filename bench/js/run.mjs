// Search Parity adapter runner for JavaScript client-side / static-site search libraries.
// Usage (from bench/js):  nice -n 19 taskset -c 6 node run.mjs <engine> [code ...]
// Writes ../../results/runs/<engine>/<code>.json and CONFIG.md, per BENCH.md.
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import lunr from 'lunr';
import MiniSearch from 'minisearch';
import { Index as FlexIndex } from 'flexsearch';
import { create as oramaCreate, insert as oramaInsert, search as oramaSearch } from '@orama/orama';
import Fuse from 'fuse.js';
import { tokenizeUnicode, tokenizeSegmenter } from './fix/tokenize.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const ver = (p) => JSON.parse(fs.readFileSync(path.join(HERE, 'node_modules', p, 'package.json'), 'utf8')).version;
const V = {
  lunr: ver('lunr'), minisearch: ver('minisearch'), flexsearch: ver('flexsearch'),
  orama: ver('@orama/orama'), fuse: ver('fuse.js'), pagefind: ver('pagefind'), node: process.version,
  icu: process.versions.icu, unicode: process.versions.unicode,
};

// ---------------------------------------------------------------- lunr
function lunrTokenizerFrom(tok) {
  // lunr.Builder#tokenizer contract: (obj, metadata) -> lunr.Token[]
  return (obj, metadata) => {
    if (obj == null) return [];
    const str = Array.isArray(obj) ? obj.join(' ') : obj.toString();
    return tok(str).map((t, i) => new lunr.Token(t, lunr.utils.clone({ ...(metadata || {}), index: i })));
  };
}
function makeLunr(tok) {
  return (docs) => {
    const idx = lunr(function () {
      if (tok) {
        this.tokenizer = lunrTokenizerFrom(tok);
        // trimmer (\W = ASCII-only) and the English stemmer / stop-word list are not language-neutral
        this.pipeline.reset();
        this.searchPipeline.reset();
      }
      this.ref('id');
      this.field('text');
      docs.forEach((text, id) => this.add({ id: String(id), text }));
    });
    if (!tok) return (q) => idx.search(q).slice(0, 10).map((r) => +r.ref);
    // Fix: tokenize the query with the same tokenizer via the documented Index#query API
    // (each term an OPTIONAL clause, i.e. lunr's default OR semantics).
    return (q) => idx.query((query) => { for (const t of tok(q)) query.term(t); }).slice(0, 10).map((r) => +r.ref);
  };
}

// ---------------------------------------------------------------- MiniSearch
function makeMini(tok) {
  return (docs) => {
    const opts = { fields: ['text'] };
    if (tok) opts.tokenize = (s) => tok(s); // used for both indexing and (by default) queries
    const ms = new MiniSearch(opts);
    ms.addAll(docs.map((text, id) => ({ id, text })));
    return (q) => ms.search(q).slice(0, 10).map((r) => r.id);
  };
}

// ---------------------------------------------------------------- FlexSearch
function makeFlex(tok) {
  return (docs) => {
    const idx = tok ? new FlexIndex({ encode: (s) => tok(s) }) : new FlexIndex();
    docs.forEach((text, id) => idx.add(id, text));
    return (q) => idx.search(q, 10);
  };
}

// ---------------------------------------------------------------- Orama
async function makeOrama(docs) {
  const db = await oramaCreate({ schema: { text: 'string' } });
  for (let i = 0; i < docs.length; i++) await oramaInsert(db, { id: String(i), text: docs[i] });
  return async (q) => (await oramaSearch(db, { term: q, limit: 10 })).hits.map((h) => +h.id);
}

// ---------------------------------------------------------------- Fuse.js
function makeFuse(docs) {
  const fuse = new Fuse(docs.map((text) => ({ text })), { keys: ['text'] });
  return (q) => fuse.search(q).slice(0, 10).map((r) => r.refIndex);
}

// ---------------------------------------------------------------- Pagefind
// Indexing: pagefind Node API (createIndex/addCustomRecord/writeFiles). Search: the browser search
// runtime (pagefind.js + wasm) imported into Node; its only host dependency is fetch(), which we
// shim to serve the bundle from disk (Node's fetch does not support file: URLs). No worker in Node.
let pagefindMod = null;
const realFetch = globalThis.fetch;
function pagefindLang(code) {
  // CustomRecord.language "expects an ISO 639-1 code": canonical BCP-47 language subtag
  // (hin -> hi, zho -> zh; languages without a 639-1 code keep their 639-3 code).
  return Intl.getCanonicalLocales(code.split('_')[0])[0].split('-')[0];
}
async function makePagefind(docs, code) {
  pagefindMod ??= await import('pagefind');
  globalThis.fetch = async (u, o) => {
    const s = String(u);
    if (s.startsWith('file:')) return new Response(fs.readFileSync(fileURLToPath(s.split('?')[0])));
    return realFetch(u, o);
  };
  const out = path.join(HERE, 'scratch', 'pf', code);
  fs.rmSync(out, { recursive: true, force: true });
  const { index, errors } = await pagefindMod.createIndex({});
  if (errors.length) throw new Error(errors.join('; '));
  const lang = pagefindLang(code);
  for (let i = 0; i < docs.length; i++) {
    const r = await index.addCustomRecord({ url: `/${i}/`, content: docs[i], language: lang });
    if (r.errors?.length) throw new Error(r.errors.join('; '));
  }
  const w = await index.writeFiles({ outputPath: out });
  if (w.errors?.length) throw new Error(w.errors.join('; '));
  await index.deleteIndex();
  const pf = await import(pathToFileURL(path.join(out, 'pagefind.js')).href);
  await pf.options({ basePath: pathToFileURL(out + '/').href });
  await pf.init();
  const run = async (q) => {
    const r = await pf.search(q);
    const data = await Promise.all(r.results.slice(0, 10).map((x) => x.data()));
    return data.map((d) => +d.url.split('/')[1]);
  };
  run.cleanup = async () => { await pf.destroy?.(); fs.rmSync(out, { recursive: true, force: true }); };
  return run;
}

// ---------------------------------------------------------------- engine table
const FIXNOTE_A = 'Tokenizer: fix/tokenize.js tokenizeUnicode (NFC, lowercase, maximal runs of [\\p{L}\\p{M}\\p{N}\\p{Pc}ZWNJ ZWJ]); ICU-independent.';
const FIXNOTE_B = 'Tokenizer: fix/tokenize.js tokenizeSegmenter (NFC, lowercase, Intl.Segmenter(undefined,{granularity:"word"}) isWordLike segments). CAVEAT: gold queries were built with Intl.Segmenter (same ICU), so this variant has a circularity advantage; compare with the non-seg variant.';
const ENGINES = {
  'lunr-default': { build: makeLunr(null), conf: () => [`lunr ${V.lunr}`,
    'Quick-start setup: `lunr(function(){ this.ref("id"); this.field("text"); docs.forEach(d => this.add(d)) })`; default pipeline (trimmer, stopWordFilter, stemmer [English Porter]); default searchPipeline (stemmer); default tokenizer (split on /[\\s\\-]+/, lowercase).',
    'Query: `idx.search(q)` with q verbatim (lunr query-string syntax); top 10 refs.',
    'lunr-languages (v1.24.0, checked, not benchmarked): `lunr.multi` / `lunr.multiLanguage(...)` only chains the pipelines of explicitly named languages (every token is stemmed by every listed stemmer); there is no generic/Unicode-wide option. Per-language plugins exist for 30 languages, covering these FLORES codes: arb_Arab, dan_Latn, deu_Latn, ell_Grek, fin_Latn, fra_Latn, heb_Hebr, hin_Deva, hun_Latn, hye_Armn, ita_Latn, jpn_Jpan, kan_Knda, kor_Hang, nld_Latn, nob_Latn, pes_Arab, pol_Latn, por_Latn, ron_Latn, rus_Cyrl, san_Deva, spa_Latn, swe_Latn, tam_Taml, tel_Telu, tha_Thai, tur_Latn, vie_Latn, zho_Hans, zho_Hant (31 codes) + eng_Latn in lunr core = 32 of 204. Arguably also usable (same language, no dedicated plugin): Arabic varieties acm/acq/aeb/ajp/apc/ars/ary/arz_Arab, Dari prs_Arab (fa), Nynorsk nno_Latn (no). The remaining ~160 languages have no lunr-languages plugin.'] },
  'lunr-fix': { build: makeLunr(tokenizeUnicode), conf: () => [`lunr ${V.lunr}`, FIXNOTE_A,
    'Plugged in via the documented `builder.tokenizer` property; `builder.pipeline.reset()` and `builder.searchPipeline.reset()` remove trimmer (ASCII \\W stripping), English stop-word filter and English Porter stemmer.',
    'Query: same tokenizer applied to q, each token added with `idx.query(q => q.term(token))` (documented Index#query API; default OPTIONAL presence = OR); search pipeline (empty) applied; top 10.'] },
  'lunr-fix-seg': { build: makeLunr(tokenizeSegmenter), conf: () => [`lunr ${V.lunr}`, FIXNOTE_B,
    'Otherwise identical to lunr-fix (custom builder.tokenizer, pipelines reset, Index#query).'] },
  'minisearch-default': { build: makeMini(null), conf: () => [`minisearch ${V.minisearch}`,
    "`new MiniSearch({ fields: ['text'] })`, `addAll`, `search(q)` with default search options (OR, no prefix, no fuzzy). Default tokenize splits on /[\\n\\r\\p{Z}\\p{P}]+/u; default processTerm = toLowerCase."] },
  'minisearch-fix': { build: makeMini(tokenizeUnicode), conf: () => [`minisearch ${V.minisearch}`, FIXNOTE_A,
    "`new MiniSearch({ fields: ['text'], tokenize })`; processTerm left at default (toLowerCase, idempotent here); query tokenized with the same function (MiniSearch default); plain `search(q)`."] },
  'minisearch-fix-seg': { build: makeMini(tokenizeSegmenter), conf: () => [`minisearch ${V.minisearch}`, FIXNOTE_B,
    'Otherwise identical to minisearch-fix.'] },
  'flexsearch-default': { build: makeFlex(null), conf: () => [`flexsearch ${V.flexsearch} (latest major: 0.8)`,
    '`new Index()` (README "Basic Usage"), `index.add(id, text)`, `index.search(q, 10)`. Defaults: preset "default", tokenize "strict", resolution 9, encoder = Charset.Default = Charset.Normalize, i.e. `new Encoder({})`: normalize=true (str.normalize("NFKD"), strip U+0300-U+036F, toLowerCase), split=/[^\\p{L}\\p{N}]+/u, numeric triplet splitting, dedupe=true (collapse repeated letters), minlength 1. Multi-term queries are intersected (AND).'] },
  'flexsearch-fix': { build: makeFlex(tokenizeUnicode), conf: () => [`flexsearch ${V.flexsearch}`, FIXNOTE_A,
    '`new Index({ encode: tokenizeUnicode })` (documented "encode: function(string) => string[]" index option, replaces the built-in Encoder for both indexing and queries); otherwise defaults (tokenize "strict"); `search(q, 10)`.'] },
  'flexsearch-fix-seg': { build: makeFlex(tokenizeSegmenter), conf: () => [`flexsearch ${V.flexsearch}`, FIXNOTE_B,
    'Otherwise identical to flexsearch-fix.'] },
  'orama-default': { build: makeOrama, conf: () => [`@orama/orama ${V.orama}`,
    "`const db = create({ schema: { text: 'string' } })`, `insert(db, { id, text })` per doc, `search(db, { term: q, limit: 10 })`. Default tokenizer: language 'english', split regex /[^A-Za-zàèéìòóù0-9_'-]+/gim, lowercase, replaceDiacritics (U+00C0-U+017F), no stemming, no stop words; default tolerance 0, threshold 1. A non-Latin query tokenizes to nothing and returns 0 hits."] },
  'fuse-default': { build: makeFuse, conf: () => [`fuse.js ${V.fuse}`,
    "`new Fuse(docs, { keys: ['text'] })`, `fuse.search(q)`, top 10 refIndex. Defaults: threshold 0.6, location 0, distance 100, ignoreLocation false, isCaseSensitive false, ignoreDiacritics false, minMatchCharLength 1, useExtendedSearch false (Bitap fuzzy match of the whole pattern against each field string; no tokenization)."] },
  'pagefind-default': { build: makePagefind, perLang: true, conf: () => [`pagefind ${V.pagefind} (Node indexing API + browser search runtime pagefind.js/wasm executed in Node)`,
    "Indexing: `const { index } = await pagefind.createIndex({})`, `index.addCustomRecord({ url: '/<id>/', content: doc, language })`, `index.writeFiles({ outputPath })`. `language` is required (\"expects an ISO 639-1 code\"); we pass the canonical BCP-47 language subtag of the FLORES code (Intl.getCanonicalLocales: hin->hi, zho->zh, tgl->fil, prs->fa; languages without a 639-1 code keep the 639-3 code), as a site's <html lang> would.",
    "Search: `import(<bundle>/pagefind.js)`, `options({ basePath })`, `init()`, `search(q)`, first 10 results' `data().url`. Node's fetch lacks file: URL support, so globalThis.fetch is shimmed to read bundle files from disk; the web worker path is disabled automatically when `window` is undefined (main-thread wasm). Otherwise default search options."] },
};

// ---------------------------------------------------------------- main
const [engine, ...only] = process.argv.slice(2);
const E = ENGINES[engine];
if (!E) { console.error(`unknown engine ${engine}; one of: ${Object.keys(ENGINES).join(' ')}`); process.exit(2); }
const taskDir = path.join(ROOT, 'data/tasks');
const codes = only.length ? only : fs.readdirSync(taskDir).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();
const outDir = path.join(ROOT, 'results/runs', engine);
fs.mkdirSync(outDir, { recursive: true });

const t0 = Date.now();
let errCount = 0;
for (const code of codes) {
  const task = JSON.parse(fs.readFileSync(path.join(taskDir, `${code}.json`), 'utf8'));
  const tb = Date.now();
  const search = await E.build(task.docs, code);
  const top10 = [];
  for (const { q } of task.queries) {
    try {
      const ids = await search(q);
      top10.push([...new Set(ids)].slice(0, 10));
    } catch (e) {
      errCount++;
      top10.push([]);
    }
  }
  if (search.cleanup) await search.cleanup();
  fs.writeFileSync(path.join(outDir, `${code}.json`), JSON.stringify({ engine, code, top10 }));
  const zero = top10.filter((t) => !t.length).length;
  console.log(`${engine} ${code} zero=${zero}/${top10.length} ${Date.now() - tb}ms`);
}
if (engine.startsWith('pagefind') && pagefindMod) { globalThis.fetch = realFetch; await pagefindMod.close(); }

const conf = [`# ${engine}`, '', `Runner: bench/js/run.mjs (\`nice -n 19 taskset -c 6 node run.mjs ${engine}\`). Node ${V.node}, ICU ${V.icu}, Unicode ${V.unicode}.`, '',
  ...E.conf().map((l) => `- ${l}`), '',
  `Doc id = array index. Queries passed verbatim; errors or empty results => []. Query errors in last run: ${errCount}.`,
  `Last run: ${new Date().toISOString()} (${codes.length} languages, ${((Date.now() - t0) / 1000).toFixed(1)} s).`, ''];
if (!only.length || process.env.SP_WRITE_CONFIG) fs.writeFileSync(path.join(outDir, 'CONFIG.md'), conf.join('\n'));
