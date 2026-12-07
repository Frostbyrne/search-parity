# sqlite-fts5-unicode61-categories

One-line documented config fix: `CREATE VIRTUAL TABLE t USING fts5(text, tokenize="unicode61 remove_diacritics 0 categories 'L* M* N* Co'")`. `categories` makes combining marks (Mn/Mc/Me) token characters; `remove_diacritics 0` stops folding distinct words together (e.g. Vietnamese ma/mà/má/mả/mã/mạ all -> `ma`). Chosen by screening 9 documented one-line variants over all 204 languages (`bench/py/screen_categories.py`, results in `screen_categories.json`): this was the best mean recall@10. Variants tried: default, rd0, rd2, M* with rd1/rd0/rd2, M*+Cf (worse: Cf includes U+200B ZWSP, which joins Khmer words), Mc only.

SQLite 3.53.4 (Python stdlib `sqlite3` module, linked library). In-memory DB, `INSERT INTO t(rowid,text)`.
Query: `SELECT rowid FROM t WHERE t MATCH ? ORDER BY rank LIMIT 10`, with the parameter being the query
as an FTS5 string (`"` + q with `"` doubled + `"`), so FTS5 syntax characters (`* ^ : - + ( )` and
keywords AND/OR/NOT/NEAR) are inert. A query that tokenizes to several tokens becomes a phrase query.
`rank` = built-in bm25().

Harness: `bench/py/run.py` (adapter code in `bench/py/engines.py`), CPython 3.14.6, run as
`nice -n 19 taskset -c 6 .venv/bin/python run.py <engine>`. One fresh in-memory index per language,
doc id = array index, each query string passed verbatim. Query exceptions => `[]`.

Mechanism notes: `bench/py/MECHANISMS.md`.
