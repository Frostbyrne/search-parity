// search-parity-tokenize: a tiny, dependency-free tokenizer that works for every script.
// 1. NFC + lowercase.  2. Maximal runs of letters, combining marks, numbers, connector punctuation, ZWNJ/ZWJ
//    (keeps Indic/SE-Asian vowel signs and viramas inside words).  3. Runs in scripts written without spaces
//    (Thai, Lao, Khmer, Myanmar, Han, Hiragana, Katakana) are further split with Intl.Segmenter when available.
const WORD_RUN = /[\p{L}\p{M}\p{N}\p{Pc}‌‍]+/gu;
const UNSPACED = /[\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
let seg;
export function tokenize(text) {
  const out = [];
  for (const run of String(text).normalize('NFC').toLowerCase().match(WORD_RUN) || []) {
    if (UNSPACED.test(run) && typeof Intl !== 'undefined' && Intl.Segmenter) {
      seg ??= new Intl.Segmenter(undefined, { granularity: 'word' });
      for (const s of seg.segment(run)) if (s.isWordLike) out.push(s.segment);
    } else out.push(run);
  }
  return out;
}

// lunr 2.x: lunr(function () { searchParityLunr(this, lunr); this.ref('id'); ... })
export function searchParityLunr(builder, lunr) {
  const tok = obj => (obj == null ? [] : Array.isArray(obj) ? obj.flatMap(tok) : tokenize(obj).map(t => new lunr.Token(t, {})));
  builder.tokenizer = tok;
  builder.pipeline.reset();          // drop English-only trimmer / stop-word filter / stemmer
  builder.searchPipeline.reset();
}
// lunr queries: idx.query(q => tokenize(text).forEach(t => q.term(t)))

// MiniSearch: new MiniSearch({ fields: ['text'], ...miniSearchOptions })
export const miniSearchOptions = { tokenize, processTerm: t => t, searchOptions: { tokenize, processTerm: t => t } };

// FlexSearch 0.8: new Index({ encoder: new Encoder(flexSearchEncoderOptions) })
export const flexSearchEncoderOptions = { normalize: false, split: false, dedupe: false, prepare: s => tokenize(s).join(' '), finalize: a => a };
// Simplest robust FlexSearch option: new Index({ encode: tokenize })

// Orama 3.x: create({ schema, components: { tokenizer: oramaTokenizer } })
export const oramaTokenizer = { language: 'universal', normalizationCache: new Map(), tokenize: (raw) => tokenize(raw) };

export default tokenize;
