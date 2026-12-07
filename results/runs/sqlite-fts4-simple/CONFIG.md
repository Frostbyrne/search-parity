# sqlite-fts4-simple

`CREATE VIRTUAL TABLE t USING fts4(text)` (default tokenizer `simple`). SQLite 3.53.4.
FTS4 has no `rank` column and no string escaping. Query: `SELECT rowid FROM t WHERE t MATCH ? LIMIT 10` with the parameter `"q"` (phrase-quoted; any `"` in q replaced by a space). Results come back in rowid order (no relevance ranking), so a term in more than 10 docs is truncated arbitrarily (rare here: query df is 1-5, but tokenization merges can raise it).

Harness: `bench/py/run.py` (adapter code in `bench/py/engines.py`), CPython 3.14.6, run as
`nice -n 19 taskset -c 6 .venv/bin/python run.py <engine>`. One fresh in-memory index per language,
doc id = array index, each query string passed verbatim. Query exceptions => `[]`.

Mechanism notes: `bench/py/MECHANISMS.md`.
