# sqlite-fts5-fix

FIX variant. Docs and queries are pre-tokenized in Python with the same tokenizer as `rank-bm25-unicode` (NFC, casefold, runs of L/M/N/Pc + ZWNJ/ZWJ); docs stored as space-joined tokens in `fts5(text, tokenize="unicode61 remove_diacritics 0 categories 'L* M* N* Pc Cf Co'")`, i.e. a unicode61 configuration that only splits at the inserted spaces and leaves tokens unchanged. The query's tokens are space-joined and sent as one FTS5 phrase string; ORDER BY rank LIMIT 10.

SQLite 3.53.4 (Python stdlib `sqlite3` module, linked library). In-memory DB, `INSERT INTO t(rowid,text)`.
Query: `SELECT rowid FROM t WHERE t MATCH ? ORDER BY rank LIMIT 10`, with the parameter being the query
as an FTS5 string (`"` + q with `"` doubled + `"`), so FTS5 syntax characters (`* ^ : - + ( )` and
keywords AND/OR/NOT/NEAR) are inert. A query that tokenizes to several tokens becomes a phrase query.
`rank` = built-in bm25().

Harness: `bench/py/run.py` (adapter code in `bench/py/engines.py`), CPython 3.14.6, run as
`nice -n 19 taskset -c 6 .venv/bin/python run.py <engine>`. One fresh in-memory index per language,
doc id = array index, each query string passed verbatim. Query exceptions => `[]`.

Mechanism notes: `bench/py/MECHANISMS.md`.
