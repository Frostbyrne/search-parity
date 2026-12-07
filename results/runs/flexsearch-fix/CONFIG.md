# flexsearch-fix

Runner: bench/js/run.mjs (`nice -n 19 taskset -c 6 node run.mjs flexsearch-fix`). Node v22.23.4, ICU 78.3, Unicode 17.0.

- flexsearch 0.8.212
- Tokenizer: fix/tokenize.js tokenizeUnicode (NFC, lowercase, maximal runs of [\p{L}\p{M}\p{N}\p{Pc}ZWNJ ZWJ]); ICU-independent.
- `new Index({ encode: tokenizeUnicode })` (documented "encode: function(string) => string[]" index option, replaces the built-in Encoder for both indexing and queries); otherwise defaults (tokenize "strict"); `search(q, 10)`.

Doc id = array index. Queries passed verbatim; errors or empty results => []. Query errors in last run: 0.
Last run: 2026-12-07T06:30:41.072Z (204 languages, 51.7 s).
