# rank-bm25-unicode

FIX variant. rank_bm25 0.2.2 `BM25Okapi` with tokenizer: NFC -> `str.casefold()` -> `regex.findall(r'[\p{L}\p{M}\p{N}\p{Pc}\u200c\u200d]+')` (regex 2026.12.6). Same tokenizer for docs and queries.

Only documents with score > 0 are returned (top 10 by score, ties broken by doc id). A query whose
tokens are all absent from the vocabulary therefore returns `[]` instead of 10 arbitrary zero-score
documents (which `argsort`/LangChain's `get_top_n` would otherwise return).

Harness: `bench/py/run.py` (adapter code in `bench/py/engines.py`), CPython 3.14.6, run as
`nice -n 19 taskset -c 6 .venv/bin/python run.py <engine>`. One fresh in-memory index per language,
doc id = array index, each query string passed verbatim. Query exceptions => `[]`.

Mechanism notes: `bench/py/MECHANISMS.md`.
