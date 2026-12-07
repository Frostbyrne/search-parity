# bm25s-default

bm25s 0.3.17: `bm25s.tokenize(docs)` with all defaults (lower=True, token_pattern `(?u)\b\w\w+\b` via stdlib `re`, stopwords='english', stemmer=None), `bm25s.BM25()` defaults (method='lucene', k1=1.5, b=0.75), `retriever.retrieve([query_tokens], k=10)`. The query is tokenized with the same `bm25s.tokenize` defaults; tokens not in the corpus vocabulary are dropped (bm25s otherwise raises / maps them to nothing). The README quick-start additionally passes `stemmer=Stemmer.Stemmer('english')`; the function default is no stemmer, which is what is used here (PyStemmer is installed but unused).

Only documents with score > 0 are returned (top 10 by score, ties broken by doc id). A query whose
tokens are all absent from the vocabulary therefore returns `[]` instead of 10 arbitrary zero-score
documents (which `argsort`/LangChain's `get_top_n` would otherwise return).

Harness: `bench/py/run.py` (adapter code in `bench/py/engines.py`), CPython 3.14.6, run as
`nice -n 19 taskset -c 6 .venv/bin/python run.py <engine>`. One fresh in-memory index per language,
doc id = array index, each query string passed verbatim. Query exceptions => `[]`.

Mechanism notes: `bench/py/MECHANISMS.md`.
