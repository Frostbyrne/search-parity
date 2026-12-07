# minisearch-default

Runner: bench/js/run.mjs (`nice -n 19 taskset -c 6 node run.mjs minisearch-default`). Node v22.23.4, ICU 78.3, Unicode 17.0.

- minisearch 7.2.0
- `new MiniSearch({ fields: ['text'] })`, `addAll`, `search(q)` with default search options (OR, no prefix, no fuzzy). Default tokenize splits on /[\n\r\p{Z}\p{P}]+/u; default processTerm = toLowerCase.

Doc id = array index. Queries passed verbatim; errors or empty results => []. Query errors in last run: 0.
Last run: 2026-12-07T06:23:37.230Z (204 languages, 94.0 s).
