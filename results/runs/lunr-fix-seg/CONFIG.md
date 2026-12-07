# lunr-fix-seg

Runner: bench/js/run.mjs (`nice -n 19 taskset -c 6 node run.mjs lunr-fix-seg`). Node v22.23.4, ICU 78.3, Unicode 17.0.

- lunr 2.3.9
- Tokenizer: fix/tokenize.js tokenizeSegmenter (NFC, lowercase, Intl.Segmenter(undefined,{granularity:"word"}) isWordLike segments). CAVEAT: gold queries were built with Intl.Segmenter (same ICU), so this variant has a circularity advantage; compare with the non-seg variant.
- Otherwise identical to lunr-fix (custom builder.tokenizer, pipelines reset, Index#query).

Doc id = array index. Queries passed verbatim; errors or empty results => []. Query errors in last run: 0.
Last run: 2026-12-07T06:22:01.831Z (204 languages, 520.0 s).
