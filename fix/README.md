# Fixes

## JavaScript (`js/`): `search-parity-tokenize`
Dependency-free. `tokenize(text)` keeps combining marks inside words and segments Thai/Lao/Khmer/Burmese/CJK with `Intl.Segmenter`.

```js
import { tokenize, miniSearchOptions, searchParityLunr, oramaTokenizer } from './fix/js/index.js';
new MiniSearch({ fields: ['text'], ...miniSearchOptions });            // MiniSearch
lunr(function () { searchParityLunr(this, lunr); this.ref('id'); this.field('text'); docs.forEach(d => this.add(d)); });
new FlexSearch.Index({ encode: tokenize });                            // FlexSearch
create({ schema: { text: 'string' }, components: { tokenizer: oramaTokenizer } });  // Orama
```

## Python (`python/`)
`search_parity_tokenize.tokenize`: use it for rank_bm25, scikit-learn (`TfidfVectorizer(tokenizer=tokenize, token_pattern=None)`) and LangChain `BM25Retriever(preprocess_func=tokenize)`.
If you only need regex: replace `\w` with `[\p{L}\p{M}\p{N}\p{Pc}‌‍]` (the `regex` module), and never use `[\p{L}\p{N}]`.

## Databases and servers (one-line configs, benchmarked)
* **SQLite FTS5:** `tokenize="unicode61 remove_diacritics 0 categories 'L* M* N* Co'"` for space-delimited scripts. Use `tokenize='trigram'` for Thai/Lao/Khmer/Burmese/CJK, where queries need at least 3 characters.
* **Elasticsearch / OpenSearch:** install `analysis-icu`. The `icu_analyzer` (benchmarked: 0.990 mean, Thai 0.03 → 0.81) segments Thai, Lao, Khmer and Burmese, but its `icu_folding` step deletes viramas and tone marks (Vietnamese 1.00 → 0.81). Prefer a custom analyzer: `"tokenizer": "icu_tokenizer", "filter": ["icu_normalizer"]` (no `icu_folding`).
* **PostgreSQL:** `to_tsvector('simple', ...)` handles space-delimited scripts. For unspaced scripts use `pg_trgm` (`CREATE INDEX ... USING gin (text gin_trgm_ops)`) or an ICU/bigram parser extension.
