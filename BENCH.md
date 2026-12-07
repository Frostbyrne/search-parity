# Search Parity benchmark protocol (v1)

Task per language: `data/tasks/<code>.json` = `{code, docs: [1012 NFC strings], queries: [{q, rel: [docIds]}]}` (200 queries).
Queries are single words (ICU UAX#29 word segmentation, native script, doc frequency 1-5). Docs are FLORES-200 devtest sentences.

Adapter contract: index the 1012 docs (doc id = array index) with the engine's **out-of-the-box defaults**
(the configuration a developer gets by following the engine's getting-started docs; record exactly what you used),
run each query string verbatim through the engine's normal query API, take the top 10 doc ids, and write
`results/runs/<engine>/<code>.json` = `{"engine": "...", "code": "...", "top10": [[ids...] per query, same order]}`.
A query that errors or returns nothing => `[]`. Also write `results/runs/<engine>/CONFIG.md` (version, settings, notes).

Metrics (computed centrally by tools/evaluate.py): recall@10 = mean over queries of |rel ∩ top10| / |rel|; zero-hit rate.
Rules: one engine per directory name, lowercase, e.g. `lunr-default`, `sqlite-fts5-unicode61`. Run CPU work under
`nice -n 19`, at most 2 cores. Never use broad pkill/killall; kill only PIDs you started. Docker containers: one at a
time, named `sp-<engine>`, removed when done.
