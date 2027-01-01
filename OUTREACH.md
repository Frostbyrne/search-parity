# Outreach log

| Date | Item | URL | Status |
|---|---|---|---|
| 2026-12-07 | PCRE2: UCP `\w` omits Mc/Me/ZWJ, unlike Perl (contradicts ChangeLog 10.43 #32). Minimal pcre2test repro and impact data. New issue; no existing report found. | https://github.com/PCRE2Project/pcre2/issues/1145 | filed |
| 2026-12-07 | CPython `re` `\w` vs UTS#18 (open since 2011). Added measured impact across 204 languages as a comment on the existing issue (not a duplicate). | https://github.com/python/cpython/issues/56940#issuecomment-7473239965 | commented |
| 2026-12-07 | FlexSearch 0.8: default Encoder splits at `\p{M}` (after NFKD), so Indic words fragment and 85.5% of Hindi hits are irrelevant. New issue; none existing. | https://github.com/nextapps-de/flexsearch/issues/559 | filed |
| 2026-12-07 | Orama 3.1: `indian`/`nepali`/`tamil`/`serbian`/`sanskrit` and default `english` splitters drop vowel signs and non-ASCII letters. New issue (Arabic part already in #1043). | https://github.com/oramasearch/orama/issues/1061 | filed |
| 2026-12-07 | lunr: impact data (0.00 recall for all 77 non-Latin languages) added to the existing open trimmer-asymmetry issue. | https://github.com/olivernn/lunr.js/issues/532#issuecomment-7474107189 | commented |
| 2026-12-07 | Meilisearch/charabia: no Myanmar or Lao segmenter (lao 0.13, shn 0.15, mya 0.63). Feature request with data; none existing. | https://github.com/meilisearch/charabia/issues/388 | filed |
| 2026-12-07 | Meilisearch/charabia: detection-dependent normalization makes same-language queries miss (Uyghur 0.66, Jawi). Minimal repro. | https://github.com/meilisearch/charabia/issues/389 | filed |

## Drafted, needs the owner's account

### MySQL: built-in FULLTEXT parser produces no tokens for Ol Chiki (Santali)
* **Target:** https://bugs.mysql.com/ (Oracle account required)
* **Title:** InnoDB FULLTEXT built-in parser indexes no tokens for Ol Chiki script (U+1C50–U+1C7F)
* **Body:** MySQL 8.4.13, InnoDB, default parser, utf8mb4, `MATCH(text) AGAINST(q IN NATURAL LANGUAGE MODE)`. For Santali text in Ol Chiki (FLORES-200 sat_Olck), every query returns 0 rows (recall@10 0.00, 100% zero-hit across 200 single-word queries). On the same data, the ngram parser scores 0.665, and Postgres and SQLite score ≥0.95. Ol Chiki letters (gc=Lo) seem to be treated as non-word characters by the built-in parser's character classification. Repro and data: https://github.com/Frostbyrne/search-parity (`bench/server/MECHANISMS.md`, `results/runs/mysql-default/sat_Olck.json`).

### Show HN
* **Title:** Show HN: Search Parity – default search configs fail dozens of languages (204-language benchmark)
* **URL:** https://frostbyrne.github.io/search-parity/
* **Text:** "Same 1,012 sentences in 204 languages; 33 search configs (lunr, MiniSearch, FlexSearch, Orama, Pagefind, SQLite FTS5, Postgres, MySQL, Elasticsearch, Meilisearch, Typesense, Tantivy, sklearn, LangChain BM25…). Lunr's default (MkDocs) returns nothing for all 77 non-Latin languages; Python's re \w keeps 12% of Hindi words intact; most defaults score ~0.03 on Thai/Burmese/Chinese/Japanese. A 20-line tokenizer gets 0.995 everywhere. Filed upstream issues for the genuine bugs (PCRE2, FlexSearch, Orama, Meilisearch)."

- 2026-12-07: charabia #388: olastephen (YellowMIST maintainer) offered to run their Thai/Lao/Khmer/Burmese segmenter on the bench. Replied with the BENCH.md adapter contract and invited a PR to search-parity (AI disclosed).

## Responses and outcomes (maintenance pass 2026-12-07)
- meilisearch/charabia#388: third party (olastephen, YellowMIST) offered to run their segmenter on the bench; we replied earlier today pointing them at BENCH.md and a search-parity PR. No further reply needed.

| 2026-12-09 | PCRE2Project/pcre2#1145: maintainer NWilson: "sounds like a bug", triaged for investigation in the next release cycle | acknowledged |
| 2026-12-17 | oramasearch/orama#1061 | ayush-020198 reproduced it on @orama/orama 3.1.18 (all six settings) and asked whether to split the PR; waiting for a maintainer reply. If none in a few days, reply supporting "non-English tokenizers first, default English separately" | pending |
- 2027-01-01: search-parity#1 (YellowMIST adapter, olastephen) merged with the owner's approval; shown in a separate partial-coverage table, with and without its substring fallback.
