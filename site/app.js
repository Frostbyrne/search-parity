// Search Parity site. Vanilla ES module, no dependencies.
// All data is read at runtime from ./data/ (populated by sync.sh).

// ------------------------------------------------------------------ config
const FAMILIES = [
  { id: 'js', name: 'JS / static-site search', short: 'JS / static', prefixes: ['lunr-', 'minisearch-', 'flexsearch-', 'orama-', 'fuse-', 'pagefind-'] },
  { id: 'py', name: 'Embedded / Python / RAG', short: 'Embedded / Py', prefixes: ['sqlite-', 'sklearn-', 'rank-bm25-', 'bm25s-', 'tantivy-', 'whoosh-'] },
  { id: 'srv', name: 'Servers & databases', short: 'Servers & DBs', prefixes: ['elasticsearch-', 'opensearch-', 'meilisearch-', 'typesense-', 'postgres-', 'mysql-'] },
  { id: 'other', name: 'Other', prefixes: [] },
];
// suffixes that mark a configuration as a fix (checked longest first)
const FIX_SUFFIXES = ['-fix-seg', '-fixpkg', '-fix', '-icu', '-categories', '-ngram', '-simple', '-unicode'];
// fixes whose name does not follow the suffix convention, or whose default is not `<base>-default`
const FIX_OVERRIDES = {
  'rank-bm25-unicode': 'rank-bm25-re-w',
  'sqlite-fts5-fix': 'sqlite-fts5-unicode61',
  'sqlite-fts5-unicode61-categories': 'sqlite-fts5-unicode61',
};
// short context shown next to well-known engines (only used when the engine exists in the data)
const NOTES = {
  'lunr-default': 'default search in MkDocs and many doc sites',
  'minisearch-default': 'new MiniSearch({ fields })',
  'flexsearch-default': 'new Index()',
  'orama-default': 'create({ schema })',
  'fuse-default': 'new Fuse(docs, { keys })',
  'pagefind-default': 'static-site indexer',
  'sklearn-tfidf-default': 'TfidfVectorizer()',
  'rank-bm25-split': 'str.split(), LangChain BM25Retriever default',
  'rank-bm25-re-w': "re.findall(r'\\w+')",
  'bm25s-default': 'bm25s.tokenize()',
  'sqlite-fts5-unicode61': 'FTS5 default tokenizer',
  'sqlite-fts5-porter': "tokenize='porter unicode61'",
  'sqlite-fts5-trigram': "tokenize='trigram'",
  'sqlite-fts4-simple': 'FTS4 default tokenizer',
  'tantivy-default': 'default analyzer',
  'whoosh-default': 'StandardAnalyzer',
  'elasticsearch-default': 'standard analyzer',
  'elasticsearch-icu': 'analysis-icu icu_analyzer',
  'postgres-default': 'to_tsvector(text)',
  'postgres-simple': "to_tsvector('simple', text)",
  'meilisearch-default': 'default settings',
  'lunr-fix': 'Unicode tokenizer',
  'lunr-fix-seg': 'Intl.Segmenter tokenizer',
  'minisearch-fix': 'Unicode tokenizer',
  'minisearch-fix-seg': 'Intl.Segmenter tokenizer',
  'flexsearch-fix': 'Unicode tokenizer',
  'flexsearch-fix-seg': 'Intl.Segmenter tokenizer',
  'rank-bm25-unicode': 'Unicode tokenizer',
  'sqlite-fts5-fix': 'pre-tokenized, Unicode tokenizer',
  'sqlite-fts5-unicode61-categories': "unicode61 remove_diacritics 0 categories 'L* M* N* Co'",
};
const SCRIPT_NAMES = {
  Latn: 'Latin', Arab: 'Arabic', Cyrl: 'Cyrillic', Deva: 'Devanagari', Beng: 'Bengali', Mymr: 'Myanmar',
  Tibt: 'Tibetan', Hebr: 'Hebrew', Tfng: 'Tifinagh', Ethi: 'Ethiopic', Hant: 'Han (Trad.)', Hans: 'Han (Simpl.)',
  Grek: 'Greek', Taml: 'Tamil', Mlym: 'Malayalam', Khmr: 'Khmer', Armn: 'Armenian', Geor: 'Georgian',
  Olck: 'Ol Chiki', Knda: 'Kannada', Orya: 'Odia', Guru: 'Gurmukhi', Telu: 'Telugu', Sinh: 'Sinhala',
  Laoo: 'Lao', Gujr: 'Gujarati', Thai: 'Thai', Hang: 'Hangul', Jpan: 'Japanese', Kore: 'Korean',
};
// scripts written without spaces between words (relevance = substring match)
const UNSPACED = ['Thai', 'Laoo', 'Khmr', 'Mymr', 'Hans', 'Hant', 'Jpan'];
const QUICK_LANGS = ['eng_Latn', 'hin_Deva', 'arb_Arab', 'zho_Hans', 'rus_Cyrl', 'spa_Latn', 'ben_Beng', 'tha_Thai', 'amh_Ethi', 'tam_Taml', 'jpn_Jpan', 'mya_Mymr'];
const REGEX_LANGS = ['eng_Latn', 'hin_Deva', 'ben_Beng', 'tam_Taml', 'mya_Mymr', 'tha_Thai', 'arb_Arab'];
const FAIL = 0.5;      // "fails": recall below 50%
const DEGRADED = 0.8;  // "degraded": recall below 80%

// Heatmap: recall@10 binned onto blue 100..700 (single hue, 7 classes). Light mode: best = palest.
// Dark mode flips the anchor (best recedes toward the dark surface); the steps live in styles.css.
// Validated with the dataviz validator (--ordinal): monotone L and adjacent dL >= 0.06 in both modes;
// the receding end is intentionally below 2:1 (allowed for sequential encodings).
const BINS = [
  { min: 0.95, label: '≥95%' }, { min: 0.9, label: '90–95' }, { min: 0.8, label: '80–90' },
  { min: 0.65, label: '65–80' }, { min: 0.5, label: '50–65' }, { min: 0.25, label: '25–50' }, { min: -1, label: '<25%' },
];
const binOf = (r) => BINS.findIndex((b) => r >= b.min);

// ------------------------------------------------------------------ helpers
const $ = (s, el = document) => el.querySelector(s);
const SVGNS = 'http://www.w3.org/2000/svg';
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  return el;
}
function s(tag, attrs = {}) {
  const el = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  return el;
}
const pct = (r, d = 1) => {
  if (r == null || Number.isNaN(r)) return '–';
  const p = r * 100;
  if (p >= 99.95) return '100%';
  if (p === 0) return '0%';
  if (p > 0 && p < 0.05) return '<0.1%';
  return `${p.toFixed(d)}%`;
};
const pct0 = (r) => (r == null ? '–' : r >= 0.9995 ? '100%' : r > 0 && r < 0.005 ? '<1%' : `${Math.round(r * 100)}%`);
const median = (xs) => { if (!xs.length) return NaN; const a = [...xs].sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const compact = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `${Math.round(n / 1e6)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(n));
const scriptName = (sc) => SCRIPT_NAMES[sc] || sc;

async function getJSON(url) { const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.json(); }
async function getText(url) { try { const r = await fetch(url, { cache: 'no-cache' }); return r.ok ? r.text() : null; } catch { return null; } }

// ------------------------------------------------------------------ data model
const M = {};

function familyOf(id) { return FAMILIES.find((f) => f.prefixes.some((p) => id.startsWith(p))) || FAMILIES[FAMILIES.length - 1]; }
function isFix(id) { return id in FIX_OVERRIDES || FIX_SUFFIXES.some((x) => id.endsWith(x)); }
function baseOf(id, all) {
  if (FIX_OVERRIDES[id]) return all.includes(FIX_OVERRIDES[id]) ? FIX_OVERRIDES[id] : null;
  const suf = FIX_SUFFIXES.find((x) => id.endsWith(x));
  if (!suf) return null;
  const b = id.slice(0, -suf.length);
  for (const c of [b, `${b}-default`]) if (all.includes(c) && !isFix(c)) return c;
  return null;
}

function buildModel(metrics, langs, regexTsv) {
  M.metrics = metrics;
  M.langs = langs;
  M.langBy = Object.fromEntries(langs.map((l) => [l.code, l]));
  M.nLangs = langs.length;
  const ids = Object.keys(metrics).filter((e) => Object.keys(metrics[e]).length);
  // engines
  M.engines = {};
  for (const id of ids) {
    const d = metrics[id];
    const vals = Object.values(d).map((x) => x.recall10);
    M.engines[id] = {
      id, fam: familyOf(id), fix: isFix(id), base: null, fixes: [],
      n: vals.length, full: langs.every((l) => d[l.code]),
      mean: mean(vals), fails: vals.filter((v) => v < FAIL).length, degraded: vals.filter((v) => v < DEGRADED).length,
    };
  }
  for (const e of Object.values(M.engines)) if (e.fix) {
    e.base = baseOf(e.id, ids);
    if (e.base) M.engines[e.base].fixes.push(e.id);
  }
  const fixRank = (id) => { const i = FIX_SUFFIXES.findIndex((x) => id.endsWith(x)); return i < 0 ? 9 : [1, 0, 2, 3][i]; };
  for (const e of Object.values(M.engines)) e.fixes.sort((a, b) => fixRank(a) - fixRank(b) || a.localeCompare(b));
  // ordered list: per family, defaults alphabetically, each followed by its fixes; orphan fixes last
  M.order = [];
  for (const f of FAMILIES) {
    const inFam = Object.values(M.engines).filter((e) => e.fam === f);
    const roots = inFam.filter((e) => !e.fix || !e.base).sort((a, b) => (a.fix - b.fix) || a.id.localeCompare(b.id));
    for (const r of roots) { M.order.push(r.id); for (const fx of r.fixes) M.order.push(fx); }
  }
  // languages: script groups, Latin first, other spaced scripts by size, unspaced last
  const byScript = {};
  for (const l of langs) (byScript[l.script] ||= []).push(l);
  const scripts = Object.keys(byScript);
  const spaced = scripts.filter((x) => !UNSPACED.includes(x) && x !== 'Latn').sort((a, b) => byScript[b].length - byScript[a].length || scriptName(a).localeCompare(scriptName(b)));
  M.scripts = [...(byScript.Latn ? ['Latn'] : []), ...spaced, ...UNSPACED.filter((x) => byScript[x])];
  for (const sc of M.scripts) byScript[sc].sort((a, b) => a.name.localeCompare(b.name));
  M.byScript = byScript;
  M.cols = M.scripts.flatMap((sc) => byScript[sc]);
  // regex
  M.regex = parseRegex(regexTsv);
}

function parseRegex(tsv) {
  if (!tsv) return null;
  const per = new Map();
  for (const line of tsv.split('\n')) {
    const p = line.split('\t');
    if (p.length < 4 || p[0] === 'code') continue;
    const [code, engine, intact, total] = p;
    const t = +total; if (!t) continue;
    if (!per.has(engine)) per.set(engine, {});
    per.get(engine)[code] = +intact / t;
  }
  const rows = [...per.entries()].map(([engine, d]) => {
    const v = Object.values(d);
    return { engine, d, below90: v.filter((x) => x < 0.9).length, n: v.length, med: median(v) };
  });
  rows.sort((a, b) => a.below90 - b.below90 || a.engine.localeCompare(b.engine));
  return rows;
}

const rec = (eng, code) => M.metrics[eng]?.[code]?.recall10;
const defaultsFull = () => Object.values(M.engines).filter((e) => !e.fix && e.full);
const langLabel = (l) => `${l.name}`;

// ------------------------------------------------------------------ state (URL ?lang=&engine=)
const state = { lang: null, engine: null };
function readURL() {
  const q = new URLSearchParams(location.search);
  state.lang = M.langBy[q.get('lang')] ? q.get('lang') : (M.langBy.hin_Deva ? 'hin_Deva' : M.langs[0].code);
  state.engine = M.engines[q.get('engine')] ? q.get('engine') : (M.engines['lunr-default'] ? 'lunr-default' : M.order[0]);
}
function writeURL() {
  const q = new URLSearchParams(location.search);
  q.set('lang', state.lang); q.set('engine', state.engine);
  history.replaceState(null, '', `${location.pathname}?${q}${location.hash}`);
}
function setLang(code, { scroll = false } = {}) {
  if (!M.langBy[code]) return;
  state.lang = code; writeURL(); renderLanguage(); renderRegex();
  if (scroll) $('#language').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
function setEngine(id, { scroll = false } = {}) {
  if (!M.engines[id]) return;
  state.engine = id; writeURL(); renderEngine();
  if (scroll) $('#engine').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

// ------------------------------------------------------------------ theme toggle
function initTheme() {
  const btn = $('#theme-toggle');
  const label = btn.querySelector('.theme-label');
  const modes = ['auto', 'light', 'dark'];
  const get = () => document.documentElement.dataset.theme || 'auto';
  const sync = () => {
    const m = get();
    label.textContent = m === 'auto' ? 'Auto' : m === 'light' ? 'Light' : 'Dark';
    btn.setAttribute('aria-label', `Color theme: ${m === 'auto' ? 'follow system' : m}. Click to change.`);
  };
  btn.addEventListener('click', () => {
    const next = modes[(modes.indexOf(get()) + 1) % modes.length];
    if (next === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = next;
    try { if (next === 'auto') localStorage.removeItem('sp-theme'); else localStorage.setItem('sp-theme', next); } catch { /* private mode */ }
    sync();
  });
  sync();
}

// ------------------------------------------------------------------ hero
function renderHero() {
  const box = $('#hero-stats');
  box.replaceChildren();
  const tiles = [];
  const defs = defaultsFull();
  if (defs.length) {
    const failing = defs.filter((e) => e.fails > 0);
    const worst = [...defs].sort((a, b) => b.fails - a.fails)[0];
    tiles.push({
      label: 'Default configurations that fail somewhere',
      value: `${failing.length}`, unit: ` of ${defs.length}`,
      desc: [`score below 50% recall in at least one language. The worst, `, h('code', { text: worst.id }), `, is below 50% in `, h('strong', { text: `${worst.fails} of ${M.nLangs}` }), ' languages.'],
    });
  }
  const lunr = M.engines['lunr-default'];
  if (lunr && M.langs.some((l) => l.script !== 'Latn' && rec('lunr-default', l.code) === 0)) {
    const nonLatin = M.langs.filter((l) => l.script !== 'Latn' && rec('lunr-default', l.code) != null);
    const zero = nonLatin.filter((l) => rec('lunr-default', l.code) === 0);
    const eng = rec('lunr-default', 'eng_Latn');
    const examples = ['hin_Deva', 'arb_Arab', 'rus_Cyrl', 'amh_Ethi', 'zho_Hans'].filter((c) => zero.some((l) => l.code === c)).map((c) => M.langBy[c].name.replace(/ \(.*\)$/, '').replace('Standard Arabic', 'Arabic'));
    tiles.push({
      label: 'lunr, the default search in MkDocs',
      value: '0%', unit: ' recall',
      desc: [`in `, h('strong', { text: `${zero.length} of ${nonLatin.length}` }), ` non-Latin-script languages`, examples.length ? `, including ${examples.join(', ')}.` : '.', eng != null ? ` English: ${pct(eng)}.` : ''],
    });
  }
  if (defs.length) {
    const un = [], sp = [];
    for (const e of defs) for (const l of M.langs) { const r = rec(e.id, l.code); if (r == null) continue; (UNSPACED.includes(l.script) ? un : sp).push(r); }
    if (un.length) {
      const nUn = M.langs.filter((l) => UNSPACED.includes(l.script)).length;
      const unBelow = defs.filter((e) => M.langs.filter((l) => UNSPACED.includes(l.script)).every((l) => rec(e.id, l.code) < FAIL)).length;
      tiles.push({
        label: 'Unspaced scripts: median default recall',
        value: pct0(median(un)), unit: '',
        desc: [`across ${defs.length} defaults on the ${nUn} Thai, Lao, Khmer, Burmese, Chinese and Japanese tasks, against `, h('strong', { text: pct0(median(sp)) }), ` for spaced scripts. ${unBelow} of ${defs.length} defaults fail all of them.`],
      });
    }
  }
  if (lunr && lunr.fixes.length) {
    const best = lunr.fixes.map((f) => M.engines[f]).filter((f) => f.full).sort((a, b) => a.fails - b.fails)[0];
    if (best) tiles.push({
      label: 'Languages where lunr fails, before and after the fix',
      value: `${lunr.fails} → ${best.fails}`, unit: '',
      desc: [`with a custom tokenizer (`, h('code', { text: best.id }), `). Mean recall goes from ${pct0(lunr.mean)} to `, h('strong', { text: pct0(best.mean) }), '.'],
    });
  }
  for (const t of tiles) {
    box.append(h('div', { class: 'stat' },
      h('p', { class: 'stat-label', text: t.label }),
      h('p', { class: 'stat-value' }, t.value, t.unit ? h('small', { text: t.unit }) : null),
      h('p', { class: 'stat-desc' }, ...t.desc)));
  }
}

// ------------------------------------------------------------------ heatmap
const HM = { rows: [], showFixes: true, showPartial: true, active: null };
const measureCtx = document.createElement('canvas').getContext('2d');
const textW = (t, font) => { measureCtx.font = font; return measureCtx.measureText(t).width; };

function hmRows() {
  const rows = [];
  let lastFam = null;
  for (const id of M.order) {
    const e = M.engines[id];
    if (e.fix && !HM.showFixes) continue;
    if (!e.full && !HM.showPartial) continue;
    if (e.fam !== lastFam) { rows.push({ type: 'fam', fam: e.fam }); lastFam = e.fam; }
    rows.push({ type: 'eng', id, fix: e.fix && !!e.base });
  }
  return rows;
}

function renderLegend() {
  const el = $('#hm-legend');
  el.replaceChildren(
    h('span', { class: 'legend-title', text: 'Recall@10' }),
    h('span', { class: 'legend-scale', role: 'list' }, BINS.map((b, i) => h('span', { class: 'legend-step', role: 'listitem', 'aria-label': `${b.label} recall` },
      h('i', { style: `background: var(--hm-${i})` }), h('span', { text: b.label })))),
    h('span', { class: 'legend-missing' }, h('i'), 'not run yet'),
  );
}

function renderHeatmap() {
  HM.rows = hmRows();
  const host = $('#hm-chart');
  host.replaceChildren();
  const scroll = $('#hm-scroll');
  const W = scroll.clientWidth || 1100;
  const nameFont = '12px ' + getComputedStyle(document.body).fontFamily;
  const engRows = HM.rows.filter((r) => r.type === 'eng');
  const maxName = Math.max(...engRows.map((r) => textW(r.id, nameFont) + (r.fix ? 14 : 0)), 120);
  const famFontM = '700 11px ' + getComputedStyle(document.body).fontFamily;
  const maxFam = Math.max(...FAMILIES.map((f) => textW(f.name.toUpperCase(), famFontM) * 1.05 + 12));
  const labelW = Math.ceil(Math.min(Math.max(maxName + 22, maxFam), Math.max(130, W * 0.42)));
  const GROUP_GAP = 6;
  const nGroups = M.scripts.length;
  const avail = W - labelW - 16;
  // fractional pitch fills the width; cell edges are snapped to whole pixels
  const pitch = Math.max(4, Math.min(9, (avail - (nGroups - 1) * GROUP_GAP) / M.cols.length));
  const GAP = pitch >= 6 ? 2 : 1;  // 2px surface gap when there is room, 1px when dense
  const cellW = Math.floor(pitch) - GAP;
  const colW = [];
  const ROW_H = 16, ROW_GAP = 2, FAM_H = 26;
  const TOP = 128;  // brackets + vertical script labels
  // column x positions
  const colX = []; const groups = [];
  let x = labelW;
  M.scripts.forEach((sc, gi) => {
    const start = x;
    for (const l of M.byScript[sc]) { const x0 = Math.round(x); colX.push(x0); colW.push(Math.max(2, Math.round(x + pitch) - x0 - GAP)); x += pitch; }
    groups.push({ sc, x0: Math.round(start), x1: Math.round(x) - GAP });
    if (gi < nGroups - 1) x += GROUP_GAP;
  });
  const gridRight = Math.ceil(x);
  const width = gridRight + 12;
  // row y positions
  let y = TOP;
  const rowY = HM.rows.map((r) => { const yy = y; y += r.type === 'fam' ? FAM_H : ROW_H + ROW_GAP; return yy; });
  const height = y + 6;

  const svg = s('svg', { width, height, viewBox: `0 0 ${width} ${height}`, tabindex: 0, role: 'application',
    'aria-label': `Heatmap of recall@10 for ${engRows.length} engines across ${M.cols.length} languages, grouped by script. Use the arrow keys to move between cells; press Enter to open the language. A table view is available with the Show as table button.` });
  // style classes for bins
  const style = s('style'); style.textContent = BINS.map((_, i) => `.b${i}{fill:var(--hm-${i})}`).join('');
  svg.append(style);

  // script labels (vertical) + brackets
  const gLabels = s('g');
  for (const g of groups) {
    const cx = (g.x0 + g.x1) / 2;
    const n = M.byScript[g.sc].length;
    const t = s('text', { class: 'script-label', transform: `translate(${cx + 4},${TOP - 10}) rotate(-90)`, 'data-sc': g.sc });
    t.textContent = n > 2 ? `${scriptName(g.sc)} (${n})` : scriptName(g.sc);
    gLabels.append(t);
    if (g.x1 - g.x0 > 8) gLabels.append(s('path', { class: 'bracket', d: `M${g.x0} ${TOP - 4}V${TOP - 7}H${g.x1}V${TOP - 4}` }));
  }
  // spaced / unspaced super-brackets
  const unG = groups.filter((g) => UNSPACED.includes(g.sc));
  if (unG.length) {
    const ux0 = unG[0].x0, ux1 = unG[unG.length - 1].x1;
    gLabels.append(s('path', { class: 'bracket', d: `M${ux0} 18V14H${ux1}V18` }));
    const t = s('text', { class: 'unspaced-label', x: ux1, y: 10, 'text-anchor': 'end' }); t.textContent = 'No spaces between words →';
    gLabels.append(t);
  }
  svg.append(gLabels);

  // crosshair layers (under cells for row band, over for focus ring)
  const crossCol = s('rect', { class: 'cross', x: 0, y: TOP, width: 0, height: height - TOP, visibility: 'hidden' });
  const crossRow = s('rect', { class: 'cross', x: labelW, y: 0, width: gridRight - labelW, height: 0, visibility: 'hidden' });
  svg.append(crossCol, crossRow);

  // row labels + cells
  const gCells = s('g');
  const labelEls = [];
  // row labels live in their own SVG that sticks to the left edge while the grid scrolls
  const labelSvg = s('svg', { class: 'hm-labels', width: labelW, height, viewBox: `0 0 ${labelW} ${height}`, 'aria-hidden': 'true' });
  labelSvg.append(s('rect', { class: 'label-bg', x: 0, y: 0, width: labelW, height }));
  HM.rows.forEach((r, ri) => {
    const yy = rowY[ri];
    if (r.type === 'fam') {
      const t = s('text', { class: 'fam-label', x: 8, y: yy + FAM_H - 8 }); const famFont = '700 11px ' + getComputedStyle(document.body).fontFamily;
      t.textContent = textW(r.fam.name.toUpperCase(), famFont) * 1.05 + 12 > labelW && r.fam.short ? r.fam.short : r.fam.name; labelSvg.append(t);
      labelSvg.append(s('line', { x1: 8, x2: labelW, y1: yy + FAM_H - 3.5, y2: yy + FAM_H - 3.5, stroke: 'var(--grid)', 'stroke-width': 1 }));
      svg.append(s('line', { x1: labelW, x2: gridRight, y1: yy + FAM_H - 3.5, y2: yy + FAM_H - 3.5, stroke: 'var(--grid)', 'stroke-width': 1 }));
      labelEls.push(null);
      return;
    }
    const e = M.engines[r.id];
    const t = s('text', { class: `row-label${r.fix ? ' fix' : ''}`, x: r.fix ? 22 : 8, y: yy + ROW_H - 4 });
    t.textContent = (r.fix ? '↳ ' : '') + r.id + (e.full ? '' : ` · ${e.n}`);
    if (!e.full) t.setAttribute('font-style', 'italic');
    labelSvg.append(t); labelEls.push(t);
    const d = M.metrics[r.id];
    M.cols.forEach((l, ci) => {
      const v = d[l.code];
      if (!v) { gCells.append(s('circle', { class: 'miss-dot', cx: colX[ci] + cellW / 2, cy: yy + ROW_H / 2, r: 1 })); return; }
      gCells.append(s('rect', { class: `cell b${binOf(v.recall10)}`, x: colX[ci], y: yy, width: colW[ci], height: ROW_H }));
    });
  });
  svg.append(gCells);
  const focusRing = s('rect', { class: 'hm-focus', x: 0, y: 0, width: cellW + 2, height: ROW_H + 2, rx: 1.5, visibility: 'hidden' });
  svg.append(focusRing);
  labelSvg.style.marginRight = `-${labelW}px`;
  host.append(labelSvg, svg);

  // ---- interaction
  const engIdx = HM.rows.map((r, i) => (r.type === 'eng' ? i : -1)).filter((i) => i >= 0);
  const tip = $('#tooltip');
  const live = $('#hm-live');
  const card = $('#hm-figure');
  const colAt = (px) => { // nearest column whose cell spans px (incl. gap)
    let lo = 0, hi = colX.length - 1;
    if (px < colX[0] - 1 || px > colX[hi] + pitch + 1) return -1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (colX[mid] <= px) lo = mid; else hi = mid - 1; }
    return px - colX[lo] <= pitch + GROUP_GAP / 2 ? lo : -1;
  };
  const rowAt = (py) => { for (const i of engIdx) if (py >= rowY[i] - 1 && py < rowY[i] + ROW_H + ROW_GAP) return i; return -1; };
  let activeScript = null;
  const show = (ri, ci, { announce = false } = {}) => {
    if (ri < 0 || ci < 0) { hide(); return; }
    HM.active = { ri, ci };
    const r = HM.rows[ri], l = M.cols[ci], v = M.metrics[r.id][l.code];
    crossCol.setAttribute('x', colX[ci] - (pitch - cellW) / 2); crossCol.setAttribute('width', pitch); crossCol.setAttribute('visibility', 'visible');
    crossRow.setAttribute('y', rowY[ri] - 1); crossRow.setAttribute('height', ROW_H + 2); crossRow.setAttribute('visibility', 'visible');
    focusRing.setAttribute('x', colX[ci] - 1); focusRing.setAttribute('y', rowY[ri] - 1); focusRing.setAttribute('visibility', 'visible');
    labelEls.forEach((t, i) => t && t.classList.toggle('active', i === ri));
    if (activeScript !== l.script) {
      svg.querySelectorAll('.script-label').forEach((t) => t.classList.toggle('active', t.dataset.sc === l.script));
      activeScript = l.script;
    }
    tip.replaceChildren(
      h('span', { class: 'tt-value', text: v ? pct(v.recall10) : 'Not run yet' }),
      h('span', { class: 'tt-engine' }, h('span', { class: 'tt-swatch', style: v ? `background: var(--hm-${binOf(v.recall10)})` : 'background: transparent' }), h('code', { text: r.id })),
      h('div', { class: 'tt-lang', text: `${l.name}` }),
      h('div', { class: 'tt-meta', text: `${l.code} · ${scriptName(l.script)} script${UNSPACED.includes(l.script) ? ' (unspaced)' : ''}` }),
      v ? h('div', { class: 'tt-meta', text: `Zero-hit queries: ${pct(v.zero)}` }) : null,
      h('div', { class: 'tt-meta', text: 'Click or press Enter to open this language' }),
    );
    tip.hidden = false;
    // position relative to the card
    const svgBox = svg.getBoundingClientRect(), cardBox = card.getBoundingClientRect();
    const cx = svgBox.left - cardBox.left + colX[ci] + cellW / 2;
    const cy = svgBox.top - cardBox.top + rowY[ri];
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    let left = cx + 14, top = cy - th - 10;
    if (left + tw > cardBox.width - 8) left = cx - tw - 14;
    if (left < 8) left = 8;
    if (top < 8) top = cy + ROW_H + 12;
    tip.style.left = `${left}px`; tip.style.top = `${top}px`;
    if (announce) live.textContent = `${r.id}, ${l.name}: ${v ? pct(v.recall10) + ' recall' : 'not run yet'}`;
  };
  const hide = () => {
    tip.hidden = true; crossCol.setAttribute('visibility', 'hidden'); crossRow.setAttribute('visibility', 'hidden');
    if (document.activeElement !== svg) focusRing.setAttribute('visibility', 'hidden');
    labelEls.forEach((t) => t && t.classList.remove('active'));
    svg.querySelectorAll('.script-label.active').forEach((t) => t.classList.remove('active')); activeScript = null;
  };
  const local = (ev) => { const b = svg.getBoundingClientRect(); return [ev.clientX - b.left, ev.clientY - b.top]; };
  svg.addEventListener('pointermove', (ev) => { const [px, py] = local(ev); show(rowAt(py), colAt(px)); });
  svg.addEventListener('pointerleave', () => { if (document.activeElement !== svg) hide(); else if (HM.active) show(HM.active.ri, HM.active.ci); });
  svg.addEventListener('click', (ev) => {
    const [px, py] = local(ev); const ri = rowAt(py), ci = colAt(px);
    if (ri >= 0 && ci >= 0) { setEngine(HM.rows[ri].id); setLang(M.cols[ci].code, { scroll: true }); }
  });
  svg.addEventListener('focus', () => { const a = HM.active && HM.rows[HM.active.ri]?.type === 'eng' ? HM.active : { ri: engIdx[0], ci: 0 }; show(a.ri, a.ci, { announce: true }); });
  svg.addEventListener('blur', () => { hide(); focusRing.setAttribute('visibility', 'hidden'); });
  svg.addEventListener('keydown', (ev) => {
    const a = HM.active || { ri: engIdx[0], ci: 0 };
    let { ri, ci } = a; const k = ev.key; let handled = true;
    const ei = engIdx.indexOf(ri);
    if (k === 'ArrowRight') ci = Math.min(M.cols.length - 1, ci + 1);
    else if (k === 'ArrowLeft') ci = Math.max(0, ci - 1);
    else if (k === 'ArrowDown') ri = engIdx[Math.min(engIdx.length - 1, ei + 1)];
    else if (k === 'ArrowUp') ri = engIdx[Math.max(0, ei - 1)];
    else if (k === 'Home') ci = 0;
    else if (k === 'End') ci = M.cols.length - 1;
    else if (k === 'PageDown') { const sc = M.cols[ci].script; const ni = M.cols.findIndex((l, i) => i > ci && l.script !== sc); if (ni >= 0) ci = ni; }
    else if (k === 'PageUp') { const sc = M.cols[ci].script; let i = ci; while (i > 0 && M.cols[i - 1].script === sc) i--; if (i === ci && i > 0) { i--; const s2 = M.cols[i].script; while (i > 0 && M.cols[i - 1].script === s2) i--; } ci = i; }
    else if (k === 'Enter' || k === ' ') { setEngine(HM.rows[ri].id); setLang(M.cols[ci].code, { scroll: true }); }
    else if (k === 'Escape') { hide(); }
    else handled = false;
    if (!handled) return;
    ev.preventDefault();
    show(ri, ci, { announce: true });
    // keep the active cell in view horizontally
    const sx = colX[ci];
    if (sx < scroll.scrollLeft + labelW) scroll.scrollLeft = sx - labelW - 20;
    else if (sx > scroll.scrollLeft + scroll.clientWidth - 30) scroll.scrollLeft = sx - scroll.clientWidth + 60;
  });
  if (!$('#hm-table-wrap').hidden) renderHeatmapTable();
}

function renderHeatmapTable() {
  const wrap = $('#hm-table-wrap');
  const ids = HM.rows.filter((r) => r.type === 'eng').map((r) => r.id);
  const table = h('table', { class: 'hm-table' },
    h('caption', { class: 'visually-hidden', text: 'Recall@10 by language (rows) and engine (columns)' }),
    h('thead', {}, h('tr', {}, h('th', { scope: 'col', text: 'Language' }), h('th', { scope: 'col', text: 'Code' }),
      ids.map((id) => h('th', { scope: 'col', class: 'num' }, h('code', { text: id }))))));
  const tb = h('tbody');
  for (const sc of M.scripts) {
    tb.append(h('tr', { class: 'group-row' }, h('th', { colspan: ids.length + 2, scope: 'colgroup', text: `${scriptName(sc)} script${UNSPACED.includes(sc) ? ' (unspaced)' : ''}` })));
    for (const l of M.byScript[sc]) {
      tb.append(h('tr', {}, h('th', { scope: 'row', text: l.name }), h('td', { class: 'muted' }, h('code', { text: l.code })),
        ids.map((id) => { const v = rec(id, l.code); return v == null ? h('td', { class: 'num muted', text: '–' }) : h('td', { class: 'num' }, h('span', { class: 'cellchip', style: `background: var(--hm-${binOf(v)})`, 'aria-hidden': 'true' }), pct(v)); })));
    }
  }
  table.append(tb);
  wrap.replaceChildren(table);
}

function initHeatmapControls() {
  const fx = $('#hm-fixes'), pa = $('#hm-partial'), tbtn = $('#hm-table-toggle');
  fx.addEventListener('change', () => { HM.showFixes = fx.checked; renderHeatmap(); });
  pa.addEventListener('change', () => { HM.showPartial = pa.checked; renderHeatmap(); });
  tbtn.addEventListener('click', () => {
    const wrap = $('#hm-table-wrap');
    const show = wrap.hidden;
    wrap.hidden = !show; tbtn.setAttribute('aria-pressed', String(show)); tbtn.textContent = show ? 'Hide table' : 'Show as table';
    if (show) renderHeatmapTable();
  });
  // re-layout on resize (debounced)
  let w = $('#hm-scroll').clientWidth, t;
  new ResizeObserver(() => { clearTimeout(t); t = setTimeout(() => { const nw = $('#hm-scroll').clientWidth; if (Math.abs(nw - w) > 20) { w = nw; renderHeatmap(); } }, 150); }).observe($('#hm-scroll'));
}

// ------------------------------------------------------------------ bars
function barRow(id, v, { showNote = true } = {}) {
  const e = M.engines[id];
  const isF = e.fix && !!e.base;
  const name = h('span', { class: 'bar-name' }, h('code', { text: id, title: NOTES[id] || id }));
  if (isF) name.append(h('span', { class: 'badge fix', text: 'fix' }));
  if (v < FAIL) name.append(h('span', { class: 'badge fail', text: 'fails' }));
  const track = h('span', { class: 'bar-track', 'aria-hidden': 'true' }, h('span', { class: 'bar-fill', style: `width: ${Math.max(0, v) * 100}%` }), h('span', { class: 'bar-threshold' }));
  return h('li', { class: `bar-row${isF ? ' is-fix' : ''}`, 'aria-label': `${id}${isF ? ' (fix)' : ''}: ${pct(v)} recall${v < FAIL ? ', fails' : ''}${showNote && NOTES[id] ? `. ${NOTES[id]}` : ''}` },
    name, track, h('span', { class: 'bar-val', text: pct(v) }));
}

// ------------------------------------------------------------------ language view
function initLanguagePicker() {
  const sel = $('#lang-select');
  for (const sc of [...M.scripts].sort((a, b) => scriptName(a).localeCompare(scriptName(b)))) {
    const og = h('optgroup', { label: `${scriptName(sc)} script` });
    for (const l of M.byScript[sc]) og.append(h('option', { value: l.code, text: `${l.name} (${l.code})` }));
    sel.append(og);
  }
  sel.addEventListener('change', () => setLang(sel.value));
  const q = $('#lang-quick');
  for (const c of QUICK_LANGS) if (M.langBy[c]) {
    q.append(h('button', { type: 'button', class: 'chip', 'data-code': c, 'aria-pressed': 'false', text: M.langBy[c].name.replace(/ \(.*\)$/, ''), onclick: () => setLang(c) }));
  }
  const rsel = $('#regex-lang');
  rsel.append(h('option', { value: '', text: 'Follow “Pick your language”' }));
  for (const l of [...M.langs].sort((a, b) => a.name.localeCompare(b.name))) rsel.append(h('option', { value: l.code, text: `${l.name} (${l.code})` }));
  rsel.addEventListener('change', renderRegex);
}

function renderLanguage() {
  const l = M.langBy[state.lang];
  $('#lang-select').value = l.code;
  for (const b of $('#lang-quick').children) b.setAttribute('aria-pressed', String(b.dataset.code === l.code));
  const view = $('#lang-view');
  const have = M.order.filter((id) => rec(id, l.code) != null);
  const missing = M.order.filter((id) => rec(id, l.code) == null);
  const defs = have.filter((id) => !M.engines[id].fix);
  const failing = defs.filter((id) => rec(id, l.code) < FAIL);
  const sorted = [...defs].sort((a, b) => rec(b, l.code) - rec(a, l.code));
  const panel = h('div', { class: 'panel' });
  const unsp = UNSPACED.includes(l.script);
  panel.append(h('div', { class: 'lang-head' },
    h('h3', { lang: l.code.split('_')[0].length === 3 ? undefined : undefined, text: l.name }),
    h('span', { class: 'meta', text: `${l.code} · ${scriptName(l.script)} script${unsp ? ' · written without spaces between words' : ''}${l.speakers ? ` · ≈${compact(l.speakers)} speakers` : ''}` })));
  const sum = h('p', { class: 'summary-line' });
  if (defs.length) {
    sum.append(h('strong', { text: `${failing.length} of ${defs.length}` }), ` default configurations score below 50% here.`);
    const best = sorted[0], worst = sorted[sorted.length - 1];
    sum.append(' Best default: ', h('code', { text: best }), ` (${pct(rec(best, l.code))}). Worst: `, h('code', { text: worst }), ` (${pct(rec(worst, l.code))}).`);
    const eng = l.code !== 'eng_Latn' && M.langBy.eng_Latn ? defs.filter((id) => rec(id, 'eng_Latn') != null) : [];
    if (eng.length) {
      const gap = defs.filter((id) => rec(id, 'eng_Latn') != null && rec(id, 'eng_Latn') - rec(id, l.code) >= 0.2);
      sum.append(` ${gap.length} default${gap.length === 1 ? '' : 's'} score at least 20 points lower than on English.`);
    }
  }
  panel.append(sum);
  const list = h('ul', { class: 'bar-list', 'aria-label': `Engines on ${l.name}, grouped by family` });
  // group by family; within family rank defaults by recall, fixes stay under their default
  for (const f of FAMILIES) {
    const roots = have.filter((id) => M.engines[id].fam === f && (!M.engines[id].fix || !M.engines[id].base || rec(M.engines[id].base, l.code) == null));
    if (!roots.length) continue;
    roots.sort((a, b) => (M.engines[a].fix - M.engines[b].fix) || rec(b, l.code) - rec(a, l.code));
    list.append(h('li', { class: 'bar-family', 'aria-hidden': 'true', text: f.name }));
    for (const id of roots) {
      list.append(barRow(id, rec(id, l.code)));
      for (const fx of M.engines[id].fixes) if (rec(fx, l.code) != null) list.append(barRow(fx, rec(fx, l.code)));
    }
  }
  panel.append(list);
  panel.append(h('p', { class: 'note', text: 'Bars show recall@10; the thin vertical line marks 50%. Striped bars are fixes. Hover an engine name for its configuration.' }));
  if (missing.length) panel.append(h('p', { class: 'missing-list' }, `Not run on ${l.name} yet: `, ...missing.flatMap((id, i) => [i ? ', ' : '', h('code', { text: id })]), '.'));
  view.replaceChildren(panel);
}

// ------------------------------------------------------------------ engine view
function initEnginePicker() {
  const sel = $('#engine-select');
  for (const f of FAMILIES) {
    const ids = M.order.filter((id) => M.engines[id].fam === f);
    if (!ids.length) continue;
    const og = h('optgroup', { label: f.name });
    for (const id of ids) {
      const e = M.engines[id];
      og.append(h('option', { value: id, text: `${e.fix && e.base ? '↳ ' : ''}${id}${e.full ? '' : ` (${e.n} of ${M.nLangs} languages so far)`}` }));
    }
    sel.append(og);
  }
  sel.addEventListener('change', () => setEngine(sel.value));
}

function langChip(code, v, extra) {
  const l = M.langBy[code];
  return h('li', {}, h('button', { type: 'button', class: 'lang-chip', onclick: () => setLang(code, { scroll: true }), 'aria-label': `${l.name}: ${pct(v)}${extra ? `, ${extra.aria}` : ''}. Open in Pick your language.` },
    h('i', { style: `background: var(--hm-${binOf(v)})`, 'aria-hidden': 'true' }), l.name, ' ', h('b', { text: pct0(v) }), extra ? extra.node : null));
}

function stripSVG(id) {
  const pitch = 4, gap = 5, H = 22;
  let x = 0; const parts = [];
  const svg = s('svg', { height: H + 16, role: 'img', 'aria-label': `${id}: recall for each language, grouped by script. Values are listed below.` });
  for (const sc of M.scripts) {
    const x0 = x;
    for (const l of M.byScript[sc]) {
      const v = rec(id, l.code);
      if (v == null) parts.push(s('circle', { class: 'miss-dot', cx: x + 1.5, cy: H / 2, r: 1 }));
      else { const r = s('rect', { x, y: 0, width: pitch - 1, height: H, style: `fill: var(--hm-${binOf(v)})` }); const t = s('title'); t.textContent = `${l.name}: ${pct(v)}`; r.append(t); parts.push(r); }
      x += pitch;
    }
    if (x - x0 >= 40) { const t = s('text', { x: x0, y: H + 13, 'font-size': 10, fill: 'var(--text-muted)' }); t.textContent = scriptName(sc); parts.push(t); }
    x += gap;
  }
  svg.setAttribute('width', x); svg.setAttribute('viewBox', `0 0 ${x} ${H + 16}`);
  svg.append(...parts);
  return svg;
}

function renderEngine() {
  const e = M.engines[state.engine];
  $('#engine-select').value = e.id;
  const view = $('#engine-view');
  const d = M.metrics[e.id];
  const panel = h('div', { class: 'panel' });
  panel.append(h('div', { class: 'lang-head' }, h('h3', {}, h('code', { text: e.id })),
    h('span', { class: 'meta', text: [e.fam.name, NOTES[e.id], e.fix && e.base ? `fix for ${e.base}` : null].filter(Boolean).join(' · ') })));
  const zeroLangs = Object.values(d).filter((v) => v.zero >= 0.99).length;
  panel.append(h('div', { class: 'engine-grid' },
    [['Languages run', `${e.n} of ${M.nLangs}`], ['Mean recall@10', pct(e.mean)], ['Below 50% (fails)', String(e.fails)], ['Below 80%', String(e.degraded)], ['Return nothing at all', String(zeroLangs)]]
      .map(([k, v]) => h('div', { class: 'mini-stat' }, h('p', { class: 'k', text: k }), h('p', { class: 'v', text: v })))));
  panel.append(h('div', { class: 'strip-wrap' }, stripSVG(e.id)));
  // failing languages grouped by script
  const bad = M.cols.filter((l) => d[l.code] && d[l.code].recall10 < DEGRADED);
  if (!bad.length) panel.append(h('p', { class: 'summary-line' }, h('strong', { text: 'No language below 80%' }), ` among the ${e.n} languages run.`));
  else {
    panel.append(h('p', { class: 'summary-line' }, h('strong', { text: `${bad.length} language${bad.length === 1 ? '' : 's'}` }), ' below 80% recall, worst first within each script. Select one to see every engine on it.'));
    const groups = h('div', { class: 'fail-groups' });
    const by = {};
    for (const l of bad) (by[l.script] ||= []).push(l);
    const scs = Object.keys(by).sort((a, b) => mean(by[a].map((l) => d[l.code].recall10)) - mean(by[b].map((l) => d[l.code].recall10)));
    for (const sc of scs) {
      const ls = by[sc].sort((a, b) => d[a.code].recall10 - d[b.code].recall10);
      groups.append(h('div', { class: 'fail-group' }, h('h4', {}, `${scriptName(sc)} `, h('span', { text: `${ls.length} of ${M.byScript[sc].filter((l) => d[l.code]).length}` })),
        h('ul', { class: 'lang-chips' }, ls.map((l) => langChip(l.code, d[l.code].recall10)))));
    }
    panel.append(groups);
  }
  // fix comparison
  const pair = e.fix && e.base ? { base: e.base, fixes: [e.id] } : e.fixes.length ? { base: e.id, fixes: e.fixes } : null;
  if (pair) {
    const box = h('div', { class: 'fix-box' });
    box.append(h('h4', { text: e.fix ? `Compared with the default it fixes` : 'Its fix' + (e.fixes.length > 1 ? 'es' : '') }));
    const rows = [pair.base, ...pair.fixes];
    box.append(h('div', { class: 'table-wrap' }, h('table', { class: 'fix-table' },
      h('thead', {}, h('tr', {}, ['Configuration', 'Languages', 'Mean recall', 'Below 50%', 'Below 80%'].map((t, i) => h('th', { scope: 'col', class: i ? 'num' : null, text: t })))),
      h('tbody', {}, rows.map((id) => { const x = M.engines[id]; return h('tr', {}, h('th', { scope: 'row' }, h('code', { text: id }), id === pair.base ? '' : h('span', { class: 'badge fix', style: 'margin-left:6px', text: 'fix' })), h('td', { class: 'num', text: x.n }), h('td', { class: 'num', text: pct(x.mean) }), h('td', { class: 'num', text: x.fails }), h('td', { class: 'num', text: x.degraded })); })))));
    // one sentence per fix, then a per-script table: median recall of the default vs each fix
    const gainSc = new Set();
    for (const fx of pair.fixes) {
      const both = M.cols.filter((l) => rec(pair.base, l.code) != null && rec(fx, l.code) != null);
      const gains = both.filter((l) => rec(fx, l.code) - rec(pair.base, l.code) >= 0.1);
      const losses = both.filter((l) => rec(pair.base, l.code) - rec(fx, l.code) >= 0.1);
      gains.forEach((l) => gainSc.add(l.script));
      box.append(h('p', { class: 'summary-line', style: 'margin:14px 0 0' }, h('code', { text: fx }), ' gains 10+ points in ', h('strong', { text: `${gains.length}` }), ` language${gains.length === 1 ? '' : 's'}`,
        losses.length ? `, loses 10+ points in ${losses.length} (${losses.map((l) => `${l.name} ${pct0(rec(pair.base, l.code))} → ${pct0(rec(fx, l.code))}`).join(', ')})` : '', '.'));
    }
    if (gainSc.size) {
      const scs = M.scripts.filter((sc) => gainSc.has(sc));
      const medOf = (id, sc) => median(M.byScript[sc].map((l) => rec(id, l.code)).filter((v) => v != null));
      box.append(h('div', { class: 'table-wrap' }, h('table', { class: 'fix-table' },
        h('caption', { class: 'caption', style: 'caption-side: bottom; text-align: left', text: 'Median recall@10 per script, for scripts where a fix gains 10+ points in at least one language.' }),
        h('thead', {}, h('tr', {}, h('th', { scope: 'col', text: 'Script' }), h('th', { scope: 'col', class: 'num', text: 'Languages' }),
          [pair.base, ...pair.fixes].map((id) => h('th', { scope: 'col', class: 'num' }, h('code', { text: id }))))),
        h('tbody', {}, scs.map((sc) => h('tr', {}, h('th', { scope: 'row', text: `${scriptName(sc)}${UNSPACED.includes(sc) ? ' (unspaced)' : ''}` }), h('td', { class: 'num', text: M.byScript[sc].length }),
          [pair.base, ...pair.fixes].map((id, i) => { const v = medOf(id, sc); return h('td', { class: `num${i && v - medOf(pair.base, sc) >= 0.1 ? ' good' : ''}`, text: pct0(v) }); })))))));
    }
    box.append(h('p', { class: 'note' }, h('a', { href: '#fix', text: 'How to apply the fix →' })));
    panel.append(box);
  } else if (!e.fix) {
    panel.append(h('p', { class: 'note' }, 'No benchmarked fix for this engine yet. ', h('a', { href: '#fix', text: 'See the general fixes →' })));
  }
  view.replaceChildren(panel);
}

// ------------------------------------------------------------------ regex
function renderRegex() {
  const host = $('#regex-table');
  if (!M.regex) { host.replaceChildren(h('p', { class: 'mech-missing', text: 'Regex results are not available yet.' })); return; }
  const extra = $('#regex-lang').value || state.lang;
  const cols = REGEX_LANGS.filter((c) => M.langBy[c]);
  const showExtra = extra && !cols.includes(extra) && M.langBy[extra];
  if (showExtra) cols.push(extra);
  const fmt = (v) => (v == null ? '–' : v >= 0.9995 ? '100%' : v >= 0.995 ? '99.5%+' : `${Math.round(v * 100)}%`);
  const table = h('table', { class: 'regex-table' },
    h('caption', { class: 'visually-hidden', text: 'Share of real words matched whole by each regex, per language' }),
    h('thead', {}, h('tr', {}, h('th', { scope: 'col', text: 'Engine and pattern' }), h('th', { scope: 'col', class: 'num', text: 'Languages below 90%' }),
      cols.map((c) => h('th', { scope: 'col', class: `num${showExtra && c === extra ? ' sel-col' : ''}`, text: M.langBy[c].name.replace(/ \(.*\)$/, '').replace('Modern Standard ', '') })))));
  const tb = h('tbody');
  for (const r of M.regex) {
    const sp = r.engine.indexOf(' ');
    const label = sp > 0 ? [h('span', { text: r.engine.slice(0, sp) }), ' ', h('code', { text: r.engine.slice(sp + 1) })] : [h('code', { text: r.engine })];
    tb.append(h('tr', {}, h('th', { scope: 'row' }, ...label), h('td', { class: `num${r.below90 ? ' bad' : ''}`, text: `${r.below90} of ${r.n}` }),
      cols.map((c) => { const v = r.d[c]; return h('td', { class: `num${v != null && v < 0.9 ? ' bad' : ''}${showExtra && c === extra ? ' sel-col' : ''}`, text: fmt(v) }); })));
  }
  table.append(tb);
  host.replaceChildren(table);
  $('#regex-note').textContent = 'Rows are sorted by how many of the 204 languages fall below 90% whole-word matches; ✕ marks cells below 90%. JS, Go, Java and Ruby \\w are ASCII-only by design; the problem is the Unicode-aware variants and the common [\\p{L}\\p{N}] idiom, which drop combining vowel signs.';
}

// ------------------------------------------------------------------ mechanisms
const MECH_TITLES = {
  js: ['JavaScript and static-site libraries', 'lunr, MiniSearch, FlexSearch, Orama, Fuse.js, Pagefind'],
  py: ['Embedded, Python and RAG retrievers', 'SQLite FTS, scikit-learn, rank_bm25, bm25s, tantivy, Whoosh'],
  server: ['Servers and databases', 'Elasticsearch, PostgreSQL, Meilisearch and others'],
};
async function renderMechanisms(manifest) {
  const host = $('#mechanisms');
  const have = new Set(manifest?.mechanisms || []);
  let first = true;
  for (const part of Object.keys(MECH_TITLES)) {
    const [title, sub] = MECH_TITLES[part];
    if (!have.has(part)) { host.append(h('p', { class: 'mech-missing' }, h('strong', { text: title }), `: write-up in progress.`)); continue; }
    const html = await getText(`data/mech-${part}.html`);
    if (!html) continue;
    const body = h('div', { class: 'mech-body' });
    // trusted, locally generated fragment (pandoc output of the repo's own MECHANISMS.md)
    body.innerHTML = html;
    body.querySelectorAll('a[href^="http"]').forEach((a) => a.setAttribute('rel', 'noopener'));
    const det = h('details', { class: 'mech', open: null }, h('summary', {}, title, h('span', { class: 'sub', text: sub })), body);
    first = false;
    host.append(det);
  }
}

// ------------------------------------------------------------------ fixes
const FALLBACK_TOKENIZER = `const WORD_RUN = /[\\p{L}\\p{M}\\p{N}\\p{Pc}\\u200C\\u200D]+/gu;

export function tokenizeUnicode(text) {
  return String(text).normalize('NFC').toLowerCase().match(WORD_RUN) || [];
}`;

function codeBlock(code, lang) {
  const pre = h('pre', {}, h('code', { class: lang ? `language-${lang}` : null }));
  // show invisible joiners as visible tags; the copy button copies the exact text
  const codeEl = pre.firstChild;
  for (const part of code.split(/([‌‍])/)) {
    if (part === '‌') codeEl.append(h('span', { class: 'invis', title: 'U+200C ZERO WIDTH NON-JOINER (invisible)', text: 'ZWNJ' }));
    else if (part === '‍') codeEl.append(h('span', { class: 'invis', title: 'U+200D ZERO WIDTH JOINER (invisible)', text: 'ZWJ' }));
    else if (part) codeEl.append(part);
  }
  const btn = h('button', { type: 'button', class: 'copy', text: 'Copy', 'aria-label': 'Copy code to clipboard' });
  btn.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(code); btn.textContent = 'Copied'; }
    catch { const r = document.createRange(); r.selectNodeContents(codeEl); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); btn.textContent = 'Press Ctrl+C'; }
    setTimeout(() => { btn.textContent = 'Copy'; }, 1800);
  });
  return h('div', { class: 'code-block' }, pre, btn);
}

function resultLine(base, fixes) {
  const B = M.engines[base];
  const F = fixes.map((f) => M.engines[f]).filter(Boolean);
  if (!B || !F.length) return null;
  const p = h('p', { class: 'result' }, 'Measured: ', h('code', { text: base }), ` fails ${B.fails} of ${B.n} languages (mean ${pct0(B.mean)})`);
  F.forEach((f, i) => p.append(i ? '; ' : ' → ', h('code', { text: f.id }), ' ', h('strong', { text: `${f.fails} of ${f.n}` }), ` (mean ${pct0(f.mean)})`));
  p.append('.');
  return p;
}

function renderFixes(tokenizerSrc) {
  const grid = $('#fix-grid');
  const cards = [
    {
      wide: true, title: 'The tokenizer (JavaScript)', tags: ['bench/js/fix/tokenize.js'],
      text: 'The exact file used for every -fix and -fix-seg configuration. Use tokenizeUnicode everywhere. Use tokenizeSegmenter when you also need Thai, Lao, Khmer, Burmese, Chinese or Japanese: Intl.Segmenter is built into browsers and Node. The highlighted ZWNJ and ZWJ are invisible characters in the source; the Copy button copies them correctly.',
      code: tokenizerSrc || FALLBACK_TOKENIZER, lang: 'js',
    },
    {
      title: 'lunr', tags: ['lunr-fix', 'lunr-fix-seg'], base: 'lunr-default',
      text: 'Swap the tokenizer, remove the ASCII-only trimmer and the English stemmer and stop words, and tokenize queries the same way.',
      code: `import lunr from 'lunr';
// tokenizeSegmenter also handles Thai, Lao, Khmer, Burmese, CJK
import { tokenizeSegmenter as tokenize } from './tokenize.js';

const idx = lunr(function () {
  this.tokenizer = (obj, metadata) => obj == null ? [] :
    tokenize(Array.isArray(obj) ? obj.join(' ') : String(obj))
      .map((t, i) => new lunr.Token(t, { ...(metadata || {}), index: i }));
  // drop the ASCII-only trimmer, English stop words and stemmer
  this.pipeline.reset();
  this.searchPipeline.reset();
  this.ref('id');
  this.field('text');
  docs.forEach((d) => this.add(d));
});

// query with the same tokenizer (OR over terms, like idx.search)
const hits = idx.query((q) => { for (const t of tokenize(input)) q.term(t); });`, lang: 'js',
    },
    {
      title: 'MiniSearch', tags: ['minisearch-fix', 'minisearch-fix-seg'], base: 'minisearch-default',
      text: 'MiniSearch is already Unicode-correct for spaced scripts. The tokenize option adds segmentation and is used for queries too.',
      code: `import MiniSearch from 'minisearch';
import { tokenizeSegmenter } from './tokenize.js';

const ms = new MiniSearch({ fields: ['text'], tokenize: tokenizeSegmenter });
ms.addAll(docs);
ms.search(input);`, lang: 'js',
    },
    {
      title: 'FlexSearch', tags: ['flexsearch-fix', 'flexsearch-fix-seg'], base: 'flexsearch-default',
      text: 'Replace the default Encoder, which splits words at every combining mark, through the documented encode option.',
      code: `import { Index } from 'flexsearch';
import { tokenizeSegmenter } from './tokenize.js';

const index = new Index({ encode: tokenizeSegmenter });
docs.forEach((d, id) => index.add(id, d.text));
index.search(input, 10);`, lang: 'js',
    },
    {
      title: 'Elasticsearch / OpenSearch', tags: ['elasticsearch-icu'], base: 'elasticsearch-default',
      text: 'The standard analyzer has no dictionary for Thai or Burmese. The analysis-icu plugin adds ICU segmentation and folding.',
      code: `# once per node
bin/elasticsearch-plugin install analysis-icu

PUT /docs
{
  "mappings": {
    "properties": {
      "text": { "type": "text", "analyzer": "icu_analyzer" }
    }
  }
}`, lang: 'json',
    },
    {
      title: 'SQLite FTS5', tags: ['sqlite-fts5-unicode61-categories', 'sqlite-fts5-trigram'], base: 'sqlite-fts5-unicode61',
      text: 'One-line config: keep marks inside tokens and stop merging Vietnamese and Yoruba tone variants. For unspaced scripts use the trigram tokenizer; LIKE still works for queries shorter than 3 characters.',
      code: `-- spaced scripts
CREATE VIRTUAL TABLE docs USING fts5(text,
  tokenize="unicode61 remove_diacritics 0 categories 'L* M* N* Co'");

-- unspaced scripts (Thai, Lao, Khmer, Burmese, Chinese, Japanese)
CREATE VIRTUAL TABLE docs_tri USING fts5(text, tokenize='trigram');
-- queries of 3+ characters:
SELECT rowid FROM docs_tri WHERE docs_tri MATCH :q;
-- any length (shorter queries scan the index):
SELECT rowid FROM docs_tri WHERE text LIKE '%' || :q || '%';`, lang: 'sql',
      fixesOverride: ['sqlite-fts5-unicode61-categories', 'sqlite-fts5-fix', 'sqlite-fts5-trigram'],
    },
    {
      title: 'PostgreSQL', tags: ['not benchmarked yet'], base: null,
      text: 'The default text-search parser has no word segmentation for unspaced scripts. A pg_trgm index makes plain substring search fast in any script. It gives no relevance ranking, and this configuration is not in the results yet.',
      code: `CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX docs_text_trgm ON docs USING gin (text gin_trgm_ops);

SELECT id FROM docs
WHERE text ILIKE '%' || $1 || '%'
LIMIT 10;`, lang: 'sql', context: 'postgres-default',
    },
    {
      title: 'Python: scikit-learn, rank_bm25, LangChain', tags: ['rank-bm25-unicode'], base: 'rank-bm25-re-w',
      text: 'Python’s built-in re \\w stops at every vowel sign. The third-party regex module supports \\p{M}. Pass the tokenizer to whichever library you use.',
      code: `import unicodedata
import regex  # pip install regex (the stdlib re has no \\p{...})

FIX_RE = regex.compile(r"[\\p{L}\\p{M}\\p{N}\\p{Pc}\\u200c\\u200d]+")

def tokenize(text):
    return FIX_RE.findall(unicodedata.normalize("NFC", text).casefold())

# scikit-learn
TfidfVectorizer(tokenizer=tokenize, token_pattern=None, lowercase=False)
# rank_bm25
BM25Okapi([tokenize(d) for d in docs]).get_scores(tokenize(query))
# LangChain
BM25Retriever.from_texts(texts, preprocess_func=tokenize)`, lang: 'python',
      extraBases: ['sklearn-tfidf-default', 'rank-bm25-split'],
    },
  ];
  for (const c of cards) {
    const card = h('article', { class: `fix-card${c.wide ? ' wide' : ''}` });
    const head = h('header', {}, h('h3', {}, c.title, ...c.tags.map((t) => h('span', { class: 'tag', text: t }))), h('p', { text: c.text }));
    if (c.base && M.engines[c.base]) {
      const fx = (c.fixesOverride || M.engines[c.base].fixes).filter((f) => M.engines[f]);
      const line = resultLine(c.base, fx);
      if (line) head.append(line);
    }
    if (c.context && M.engines[c.context]) {
      const E = M.engines[c.context];
      const un = M.langs.filter((l) => UNSPACED.includes(l.script) && rec(c.context, l.code) != null);
      head.append(h('p', { class: 'result' }, 'Context: ', h('code', { text: c.context }), ` fails ${E.fails} of ${E.n} languages; mean recall on the unspaced scripts is ${pct0(mean(un.map((l) => rec(c.context, l.code))))}.`));
    }
    for (const b of c.extraBases || []) if (M.engines[b]) {
      const E = M.engines[b];
      head.append(h('p', { class: 'result' }, h('code', { text: b }), ` fails ${E.fails} of ${E.n} languages (mean ${pct0(E.mean)}).`));
    }
    card.append(head, codeBlock(c.code, c.lang));
    grid.append(card);
  }
}

// ------------------------------------------------------------------ boot
async function main() {
  initTheme();
  const live = h('div', { id: 'hm-live', class: 'visually-hidden', 'aria-live': 'polite' });
  document.body.append(live);
  const tip = $('#tooltip'); tip.removeAttribute('role'); tip.setAttribute('aria-hidden', 'true');
  let metrics, langs;
  try {
    [metrics, langs] = await Promise.all([getJSON('data/metrics.json'), getJSON('data/langs.json')]);
  } catch (err) {
    $('#hero-stats').replaceChildren(h('p', { class: 'loading', text: `Could not load the results (${err.message}). Run site/sync.sh, then serve the site folder over HTTP.` }));
    return;
  }
  const [regexTsv, manifest, tokenizerSrc] = await Promise.all([getText('data/regex.tsv'), getJSON('data/manifest.json').catch(() => null), getText('data/tokenize.js.txt')]);
  buildModel(metrics, langs, regexTsv);
  readURL();
  renderHero();
  renderLegend();
  initHeatmapControls();
  renderHeatmap();
  initLanguagePicker();
  initEnginePicker();
  renderLanguage();
  renderEngine();
  renderRegex();
  renderFixes(tokenizerSrc);
  const nRun = Object.keys(M.engines).length, nFull = Object.values(M.engines).filter((e) => e.full).length;
  $('#data-stamp').textContent = `This page currently shows ${nRun} configurations (${nFull} run on all ${M.nLangs} languages)${manifest?.synced ? `, data synced ${manifest.synced.replace('T', ' ')}` : ''}.`;
  await renderMechanisms(manifest);
  // honor a deep link to a section once content has its final height
  if (location.hash) { const t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView(); }
}
main();
