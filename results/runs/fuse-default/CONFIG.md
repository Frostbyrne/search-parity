# fuse-default

Runner: bench/js/run.mjs (`nice -n 19 taskset -c 6 node run.mjs fuse-default`). Node v22.23.4, ICU 78.3, Unicode 17.0.

- fuse.js 7.5.0
- `new Fuse(docs, { keys: ['text'] })`, `fuse.search(q)`, top 10 refIndex. Defaults: threshold 0.6, location 0, distance 100, ignoreLocation false, isCaseSensitive false, ignoreDiacritics false, minMatchCharLength 1, useExtendedSearch false (Bitap fuzzy match of the whole pattern against each field string; no tokenization).

Doc id = array index. Queries passed verbatim; errors or empty results => []. Query errors in last run: 0.
Last run: 2026-12-07T07:47:29.067Z (204 languages total; this file was written by the final resume run, which covered the 26 languages missing after a disk-full ENOSPC interruption).
