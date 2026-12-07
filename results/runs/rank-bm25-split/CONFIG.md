# rank-bm25-split

rank_bm25 0.2.2: `BM25Okapi([d.split() for d in docs])` (defaults k1=1.5, b=0.75, epsilon=0.25), `get_scores(q.split())`. `str.split()` is the README tutorial tokenization and is exactly LangChain's `BM25Retriever` default: langchain-community 0.4.2 `langchain_community/retrievers/bm25.py` defines `def default_preprocessing_func(text): return text.split()` and uses it as `preprocess_func` (verified in installed source). Case-sensitive, punctuation stays attached.

Only documents with score > 0 are returned (top 10 by score, ties broken by doc id). A query whose
tokens are all absent from the vocabulary therefore returns `[]` instead of 10 arbitrary zero-score
documents (which `argsort`/LangChain's `get_top_n` would otherwise return).

Harness: `bench/py/run.py` (adapter code in `bench/py/engines.py`), CPython 3.14.6, run as
`nice -n 19 taskset -c 6 .venv/bin/python run.py <engine>`. One fresh in-memory index per language,
doc id = array index, each query string passed verbatim. Query exceptions => `[]`.

Mechanism notes: `bench/py/MECHANISMS.md`.
