# orama-default

Runner: bench/js/run.mjs (`nice -n 19 taskset -c 6 node run.mjs orama-default`). Node v22.23.4, ICU 78.3, Unicode 17.0.

- @orama/orama 3.1.18
- `const db = create({ schema: { text: 'string' } })`, `insert(db, { id, text })` per doc, `search(db, { term: q, limit: 10 })`. Default tokenizer: language 'english', split regex /[^A-Za-zàèéìòóù0-9_'-]+/gim, lowercase, replaceDiacritics (U+00C0-U+017F), no stemming, no stop words; default tolerance 0, threshold 1. A non-Latin query tokenizes to nothing and returns 0 hits.

Doc id = array index. Queries passed verbatim; errors or empty results => []. Query errors in last run: 0.
Last run: 2026-12-07T06:35:46.466Z (204 languages, 147.1 s).
