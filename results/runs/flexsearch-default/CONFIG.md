# flexsearch-default

Runner: bench/js/run.mjs (`nice -n 19 taskset -c 6 node run.mjs flexsearch-default`). Node v22.23.4, ICU 78.3, Unicode 17.0.

- flexsearch 0.8.212 (latest major: 0.8)
- `new Index()` (README "Basic Usage"), `index.add(id, text)`, `index.search(q, 10)`. Defaults: preset "default", tokenize "strict", resolution 9, encoder = Charset.Default = Charset.Normalize, i.e. `new Encoder({})`: normalize=true (str.normalize("NFKD"), strip U+0300-U+036F, toLowerCase), split=/[^\p{L}\p{N}]+/u, numeric triplet splitting, dedupe=true (collapse repeated letters), minlength 1. Multi-term queries are intersected (AND).

Doc id = array index. Queries passed verbatim; errors or empty results => []. Query errors in last run: 0.
Last run: 2026-12-07T06:29:48.635Z (204 languages, 111.0 s).
