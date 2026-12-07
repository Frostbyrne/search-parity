# minisearch-fix

Runner: bench/js/run.mjs (`nice -n 19 taskset -c 6 node run.mjs minisearch-fix`). Node v22.23.4, ICU 78.3, Unicode 17.0.

- minisearch 7.2.0
- Tokenizer: fix/tokenize.js tokenizeUnicode (NFC, lowercase, maximal runs of [\p{L}\p{M}\p{N}\p{Pc}ZWNJ ZWJ]); ICU-independent.
- `new MiniSearch({ fields: ['text'], tokenize })`; processTerm left at default (toLowerCase, idempotent here); query tokenized with the same function (MiniSearch default); plain `search(q)`.

Doc id = array index. Queries passed verbatim; errors or empty results => []. Query errors in last run: 0.
Last run: 2026-12-07T06:24:53.691Z (204 languages, 75.2 s).
