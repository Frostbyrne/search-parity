# Search Parity

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25011748.svg)](https://doi.org/10.5281/zenodo.25011748)

**Does search work in your language?** We ran the same content through 33 search configurations in **204 languages**: client-side and static-site libraries, Python/RAG retrievers, embedded databases, search servers, and regex engines. Then we measured how often a search for a word finds the document that contains it. Default settings fail many languages, and a few lines of configuration fix almost all of it.

**→ Interactive results: <https://frostbyrne.github.io/search-parity/>**

## Headline findings

- **Lunr** (the default search in MkDocs and many documentation sites) and **Orama**, with their default configuration, find **nothing** in any non-Latin-script language: recall 0.00 for 77 to 79 of 204 languages (Hindi, Arabic, Russian, Amharic, Chinese, Thai…), against 0.97 to 0.99 for English. In Lunr, the index-side trimmer turns every non-ASCII word into an empty string. In Orama, the default splitter whitelists ASCII plus `àèéìòóù`.
- **Scripts written without spaces** (Thai, Lao, Khmer, Burmese, Chinese, Japanese: over 1.5 billion speakers) fail in almost every default. Postgres, SQLite FTS5, MiniSearch, MySQL and Tantivy score about 0.03, because a whole clause becomes one token.
- **Python's `re` `\w` does not match spacing vowel signs**, so `\w+` keeps only **12% of Hindi words, 8% of Bengali and 4% of Tamil** intact. Everything built on it inherits this: scikit-learn's default `TfidfVectorizer`, bm25s, Whoosh. They score 0.33 to 0.63 on Hindi, Tamil and Tibetan.
- **FlexSearch 0.8**'s default encoder splits words at every combining mark. In Hindi, 85.5% of returned documents don't contain the query word.
- **LangChain's `BM25Retriever` default** (`text.split()`) gets 0.65 mean recall and only **0.61 in English**, because punctuation stays attached and case isn't folded.
- **PCRE2** (PHP `preg_*` with `/u`, `grep -P`): UCP `\w` omits spacing marks, unlike the Perl behaviour it documents matching. Hindi 42%, Tamil 12%.
- **Elasticsearch's documented fix has a cost.** `icu_analyzer` fixes Thai and Burmese, but its `icu_folding` step deletes viramas and tone marks and merges distinct words. Vietnamese drops from 1.00 to 0.81. Use `icu_tokenizer` plus `icu_normalizer`, without folding.
- **The fix works.** A 20-line, dependency-free tokenizer ([`fix/js`](fix/js/index.js)) lifts MiniSearch, Lunr and FlexSearch to **0.995 mean recall with no language below 0.5**. The one-line SQLite config `tokenize="unicode61 remove_diacritics 0 categories 'L* M* N* Co'"` fixes every space-delimited script.

## Results (recall@10, 200 single-word queries × 204 languages)

<!-- TABLES:START -->
16 of 20 default configurations score below 0.5 on average across the unspaced scripts (Thai, Lao, Khmer, Burmese, Shan, Chinese, Cantonese, Japanese).

**Out-of-the-box defaults**

| Engine (config) | Mean recall@10 | Languages < 0.5 | Unspaced scripts | eng | spa | vie | yor | hin | tam | amh | arb | rus | tha | mya | zho | jpn |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `elasticsearch-default` | 0.976 | 5 | 0.46 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 0.03 | 0.09 | 0.96 | 0.89 |
| `meilisearch-default` | 0.966 | 2 | 0.69 | 0.99 | 0.99 | 0.73 | 0.92 | 1.00 | 0.99 | 1.00 | 0.98 | 1.00 | 0.66 | 0.63 | 0.97 | 0.83 |
| `pagefind-default` | 0.962 | 6 | 0.54 | 0.97 | 0.95 | 0.95 | 0.96 | 0.97 | 0.98 | 1.00 | 0.98 | 0.96 | 0.84 | 0.58 | 1.00 | 0.99 |
| `tantivy-default` | 0.959 | 9 | 0.10 | 1.00 | 1.00 | 1.00 | 0.98 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 0.07 | 0.37 | 0.03 | 0.04 |
| `sqlite-fts5-trigram` | 0.958 | 4 | 0.65 | 0.98 | 0.97 | 0.88 | 0.95 | 0.97 | 0.99 | 0.94 | 0.99 | 0.99 | 0.95 | 0.99 | 0.14 | 0.43 |
| `minisearch-default` | 0.955 | 9 | 0.04 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 0.03 | 0.09 | 0.03 | 0.04 |
| `postgres-default` | 0.954 | 9 | 0.04 | 0.97 | 0.99 | 0.99 | 0.99 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 0.03 | 0.09 | 0.03 | 0.04 |
| `sqlite-fts5-unicode61` | 0.950 | 8 | 0.21 | 1.00 | 1.00 | 0.94 | 0.94 | 0.86 | 0.98 | 1.00 | 1.00 | 1.00 | 0.12 | 0.72 | 0.03 | 0.04 |
| `sqlite-fts5-porter` | 0.949 | 8 | 0.21 | 0.97 | 0.99 | 0.93 | 0.94 | 0.86 | 0.98 | 1.00 | 1.00 | 1.00 | 0.12 | 0.72 | 0.03 | 0.04 |
| `mysql-default` | 0.939 | 10 | 0.08 | 0.99 | 0.98 | 0.76 | 0.92 | 0.97 | 1.00 | 0.94 | 0.99 | 1.00 | 0.03 | 0.39 | 0.01 | 0.04 |
| `typesense-default` | 0.937 | 10 | 0.15 | 0.99 | 0.99 | 0.93 | 0.97 | 1.00 | 1.00 | 0.99 | 1.00 | 0.93 | 0.11 | 0.62 | 0.05 | 0.07 |
| `rank-bm25-re-w` | 0.918 | 11 | 0.17 | 1.00 | 1.00 | 1.00 | 0.98 | 0.59 | 0.63 | 1.00 | 1.00 | 1.00 | 0.27 | 0.36 | 0.03 | 0.04 |
| `flexsearch-default` | 0.911 | 11 | 0.13 | 1.00 | 0.99 | 0.78 | 0.92 | 0.56 | 0.61 | 1.00 | 0.99 | 1.00 | 0.14 | 0.35 | 0.03 | 0.08 |
| `bm25s-default` | 0.901 | 20 | 0.13 | 1.00 | 0.99 | 1.00 | 0.98 | 0.46 | 0.51 | 1.00 | 1.00 | 1.00 | 0.24 | 0.26 | 0.03 | 0.04 |
| `sklearn-tfidf-default` | 0.900 | 20 | 0.13 | 1.00 | 1.00 | 1.00 | 0.98 | 0.45 | 0.49 | 1.00 | 1.00 | 1.00 | 0.23 | 0.24 | 0.03 | 0.04 |
| `whoosh-default` | 0.900 | 20 | 0.12 | 1.00 | 0.99 | 1.00 | 0.97 | 0.46 | 0.53 | 1.00 | 1.00 | 1.00 | 0.18 | 0.27 | 0.03 | 0.04 |
| `rank-bm25-split` | 0.653 | 17 | 0.02 | 0.61 | 0.65 | 0.47 | 0.61 | 0.93 | 0.79 | 0.85 | 0.88 | 0.63 | 0.03 | 0.05 | 0.00 | 0.00 |
| `lunr-default` | 0.573 | 79 | 0.00 | 0.97 | 0.93 | 0.85 | 0.48 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 |
| `orama-default` | 0.545 | 79 | 0.00 | 0.99 | 0.96 | 0.52 | 0.60 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 |
| `fuse-default` | 0.364 | 197 | 0.58 | 0.31 | 0.30 | 0.35 | 0.44 | 0.49 | 0.34 | 0.62 | 0.46 | 0.36 | 0.36 | 0.33 | 0.89 | 0.89 |

**Fixes and documented alternatives**

| Engine (config) | Mean recall@10 | Languages < 0.5 | Unspaced scripts | eng | spa | vie | yor | hin | tam | amh | arb | rus | tha | mya | zho | jpn |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `flexsearch-fix-seg` | 0.995 | 0 | 0.88 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 0.82 | 0.84 | 0.98 | 0.94 |
| `lunr-fix-seg` | 0.995 | 0 | 0.88 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 0.82 | 0.84 | 0.98 | 0.94 |
| `minisearch-fix-seg` | 0.995 | 0 | 0.88 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 0.82 | 0.84 | 0.98 | 0.94 |
| `minisearch-fixpkg` | 0.995 | 0 | 0.88 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 0.82 | 0.84 | 0.98 | 0.94 |
| `elasticsearch-icu` | 0.990 | 0 | 0.87 | 1.00 | 1.00 | 0.81 | 0.94 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 0.81 | 0.84 | 0.98 | 0.94 |
| `flexsearch-fix` | 0.958 | 9 | 0.05 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 0.03 | 0.09 | 0.03 | 0.04 |
| `minisearch-fix` | 0.958 | 9 | 0.05 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 0.03 | 0.09 | 0.03 | 0.04 |
| `lunr-fix` | 0.958 | 9 | 0.05 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 0.03 | 0.09 | 0.03 | 0.04 |
| `rank-bm25-unicode` | 0.958 | 9 | 0.05 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 0.03 | 0.09 | 0.03 | 0.04 |
| `sqlite-fts5-fix` | 0.958 | 9 | 0.05 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 0.03 | 0.09 | 0.03 | 0.04 |
| `sqlite-fts5-unicode61-categories` | 0.958 | 9 | 0.05 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 0.03 | 0.09 | 0.03 | 0.04 |
| `postgres-simple` | 0.957 | 9 | 0.04 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 0.03 | 0.09 | 0.03 | 0.04 |
| `sqlite-fts4-simple` | 0.921 | 11 | 0.02 | 1.00 | 0.99 | 0.99 | 0.96 | 0.98 | 1.00 | 0.87 | 0.94 | 0.85 | 0.03 | 0.07 | 0.00 | 0.00 |
| `mysql-ngram` | 0.489 | 123 | 0.82 | 0.43 | 0.16 | 0.40 | 0.41 | 0.87 | 0.80 | 0.99 | 0.79 | 0.69 | 0.78 | 0.65 | 1.00 | 0.98 |

**Partial coverage (Thai, Lao, Khmer, Burmese only)**

| Engine (config) | tha | lao | khm | mya |
|---|---|---|---|---|
| `yellowmist-seg` | 0.78 | 0.79 | 0.87 | 0.81 |
| `yellowmist-seg`, without its substring fallback | 0.50 | 0.65 | 0.74 | 0.61 |
| `elasticsearch-icu`, for comparison | 0.81 | 0.81 | 0.75 | 0.84 |

`yellowmist-seg` was contributed by the YellowMIST maintainer (#1). When no document has every word of the query, it falls back to substring matching, unlike `elasticsearch-icu` and the `-seg` configurations. Relevance in these languages is also defined by substring, so the fallback favours it; compare the row without it. The scores were recomputed from the submitted run files; the adapter was not independently re-run.
<!-- TABLES:END -->

Per-language numbers for every engine: [`results/metrics.json`](results/metrics.json). Engine versions and exact settings: `results/runs/<engine>/CONFIG.md`. Fuse.js does whole-string fuzzy matching, and its default location penalty hides matches more than ~60 characters in, so it fails in every script (mean 0.36).

## Regex `\w`: word integrity across 204 languages

For each language we took real word tokens (ICU UAX #29 segmentation) and checked whether `^\w+$` matches the whole word. Full table: [`bench/regex/results.tsv`](bench/regex/results.tsv).

| Engine | Hindi | Bengali | Tamil | Burmese | Thai | Languages < 90% |
|---|---|---|---|---|---|---|
| Perl `\w`, Python `regex`, Ruby `[[:word:]]`, Java `UNICODE_CHARACTER_CLASS`, `[\p{L}\p{M}\p{N}_]` | 100% | 100% | 100% | 100% | 100% | 0 |
| PCRE2 UCP `\w` (PHP `/u`, `grep -P`) | 42% | 15% | 12% | 50% | 100% | 24 |
| Python `re` `\w`, and the common idiom `[\p{L}\p{N}_]` (JS/Go/Java/PHP) | 12% | 8% | 4% | 8% | 39% | 32 |
| JS `\w`, Go `\w`, Java `\w`, Ruby `\w` (ASCII-only by design) | 2% | 2% | 3% | 1% | 3% | 147 |

## Why it breaks, and how to fix it

Mechanisms, with minimal repros, exact versions and links to existing upstream issues:
- [JS libraries](bench/js/MECHANISMS.md)
- [Python and embedded engines](bench/py/MECHANISMS.md)
- [Servers and databases](bench/server/MECHANISMS.md)

Copy-paste fixes: [`fix/README.md`](fix/README.md).

## Upstream reports

See [`OUTREACH.md`](OUTREACH.md). New issues: PCRE2 #1145, FlexSearch #559, Orama #1061. Impact data was added to the existing CPython #56940 and lunr #532 issues.

## Method

- **Corpus:** FLORES-200 devtest. The 1,012 sentences of each language are the documents, and the content is identical across languages.
- **Queries:** 200 words per language in the language's own script, with document frequency 1 to 5, taken from ICU UAX #29 word segmentation.
- **Relevance:** for spaced scripts, the documents whose segmentation contains the word. For Thai, Lao, Khmer, Burmese, Chinese and Japanese, the documents that contain the query as a substring, so that ICU-based fixes gain nothing from the way the gold set is built.
- **Metric:** recall@10, normalized by min(|relevant|, 10).
- **Configurations:** every engine uses the defaults from its getting-started docs, recorded per engine. Run with `tools/build_queries.mjs`, the adapters in `bench/*`, and `tools/evaluate.py`.

**Limitations:** single-word queries only; FLORES is formal translated text; recall only (FlexSearch's Indic recall looks fine while its precision collapses); defaults change between versions. ICU segmentation is a proxy for "words" and may disagree with native speakers in some languages.

Data: FLORES-200 (CC BY-SA 4.0, NLLB Team). Code: MIT. Companion project: [The SMS Language Tax](https://github.com/Frostbyrne/sms-language-tax).
