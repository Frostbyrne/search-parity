# whoosh-default

Whoosh 2.7.4 (original PyPI package; installs and runs on CPython 3.14.6). `Schema(id=ID(stored=True), text=TEXT)`; TEXT uses `StandardAnalyzer()` = RegexTokenizer(`\w+(\.?\w+)*`, stdlib `re`) + LowercaseFilter + StopFilter (English stop list, minsize=2, so 1-character tokens are dropped). `RamStorage` index, `QueryParser('text', schema).parse(q)` (default AND grouping), `searcher.search(query, limit=10)` (BM25F default scoring).

Harness: `bench/py/run.py` (adapter code in `bench/py/engines.py`), CPython 3.14.6, run as
`nice -n 19 taskset -c 6 .venv/bin/python run.py <engine>`. One fresh in-memory index per language,
doc id = array index, each query string passed verbatim. Query exceptions => `[]`.

Mechanism notes: `bench/py/MECHANISMS.md`.
