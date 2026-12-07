# lunr-fix

Runner: bench/js/run.mjs (`nice -n 19 taskset -c 6 node run.mjs lunr-fix`). Node v22.23.4, ICU 78.3, Unicode 17.0.

- lunr 2.3.9
- Tokenizer: fix/tokenize.js tokenizeUnicode (NFC, lowercase, maximal runs of [\p{L}\p{M}\p{N}\p{Pc}ZWNJ ZWJ]); ICU-independent.
- Plugged in via the documented `builder.tokenizer` property; `builder.pipeline.reset()` and `builder.searchPipeline.reset()` remove trimmer (ASCII \W stripping), English stop-word filter and English Porter stemmer.
- Query: same tokenizer applied to q, each token added with `idx.query(q => q.term(token))` (documented Index#query API; default OPTIONAL presence = OR); search pipeline (empty) applied; top 10.

Doc id = array index. Queries passed verbatim; errors or empty results => []. Query errors in last run: 0.
Last run: 2026-12-07T06:01:17.953Z (204 languages, 254.6 s).
