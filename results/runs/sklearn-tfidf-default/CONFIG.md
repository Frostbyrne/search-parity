# sklearn-tfidf-default

scikit-learn 1.9.1: `TfidfVectorizer()` with all defaults (lowercase=True, token_pattern `(?u)\b\w\w+\b`, norm='l2', smooth_idf, no stop words), fit on the 1012 docs; query via `transform([q])`; cosine similarity = X @ q.T (rows already L2-normalised); top 10.

Only documents with score > 0 are returned (top 10 by score, ties broken by doc id). A query whose
tokens are all absent from the vocabulary therefore returns `[]` instead of 10 arbitrary zero-score
documents (which `argsort`/LangChain's `get_top_n` would otherwise return).

Harness: `bench/py/run.py` (adapter code in `bench/py/engines.py`), CPython 3.14.6, run as
`nice -n 19 taskset -c 6 .venv/bin/python run.py <engine>`. One fresh in-memory index per language,
doc id = array index, each query string passed verbatim. Query exceptions => `[]`.

Mechanism notes: `bench/py/MECHANISMS.md`.
