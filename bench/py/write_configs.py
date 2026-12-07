"""Write results/runs/<engine>/CONFIG.md for every engine in engines.ENGINES."""
import os
import sqlite3
import sys
from importlib.metadata import version

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
PY = sys.version.split()[0]
SQ = sqlite3.sqlite_version

COMMON = f"""
Harness: `bench/py/run.py` (adapter code in `bench/py/engines.py`), CPython {PY}, run as
`nice -n 19 taskset -c 6 .venv/bin/python run.py <engine>`. One fresh in-memory index per language,
doc id = array index, each query string passed verbatim. Query exceptions => `[]`.
"""

SQLITE_NOTE = f"""
SQLite {SQ} (Python stdlib `sqlite3` module, linked library). In-memory DB, `INSERT INTO t(rowid,text)`.
Query: `SELECT rowid FROM t WHERE t MATCH ? ORDER BY rank LIMIT 10`, with the parameter being the query
as an FTS5 string (`"` + q with `"` doubled + `"`), so FTS5 syntax characters (`* ^ : - + ( )` and
keywords AND/OR/NOT/NEAR) are inert. A query that tokenizes to several tokens becomes a phrase query.
`rank` = built-in bm25().
"""

SCORE_NOTE = """
Only documents with score > 0 are returned (top 10 by score, ties broken by doc id). A query whose
tokens are all absent from the vocabulary therefore returns `[]` instead of 10 arbitrary zero-score
documents (which `argsort`/LangChain's `get_top_n` would otherwise return).
"""

CFG = {
    "sqlite-fts5-unicode61": ("`CREATE VIRTUAL TABLE t USING fts5(text)` (default tokenizer = "
                              "`unicode61`: categories `L* N* Co`, `remove_diacritics 1`).\n" + SQLITE_NOTE),
    "sqlite-fts5-porter": ("`CREATE VIRTUAL TABLE t USING fts5(text, tokenize='porter unicode61')`.\n"
                           + SQLITE_NOTE),
    "sqlite-fts5-trigram": ("`CREATE VIRTUAL TABLE t USING fts5(text, tokenize='trigram')` (defaults: "
                            "`case_sensitive 0`, `remove_diacritics 0`). Queries shorter than 3 characters "
                            "match nothing; this is the documented behaviour, recorded as `[]`.\n" + SQLITE_NOTE),
    "sqlite-fts4-simple": (f"`CREATE VIRTUAL TABLE t USING fts4(text)` (default tokenizer `simple`). SQLite {SQ}.\n"
                           "FTS4 has no `rank` column and no string escaping. Query: "
                           "`SELECT rowid FROM t WHERE t MATCH ? LIMIT 10` with the parameter `\"q\"` "
                           "(phrase-quoted; any `\"` in q replaced by a space). Results come back in "
                           "rowid order (no relevance ranking), so a term in more than 10 docs is "
                           "truncated arbitrarily (rare here: query df is 1-5, but tokenization merges can raise it).\n"),
    "sklearn-tfidf-default": (f"scikit-learn {version('scikit-learn')}: `TfidfVectorizer()` with all defaults "
                              "(lowercase=True, token_pattern `(?u)\\b\\w\\w+\\b`, norm='l2', smooth_idf, "
                              "no stop words), fit on the 1012 docs; query via `transform([q])`; cosine "
                              "similarity = X @ q.T (rows already L2-normalised); top 10.\n" + SCORE_NOTE),
    "rank-bm25-split": (f"rank_bm25 {version('rank-bm25')}: `BM25Okapi([d.split() for d in docs])` "
                        "(defaults k1=1.5, b=0.75, epsilon=0.25), `get_scores(q.split())`. `str.split()` is "
                        "the README tutorial tokenization and is exactly LangChain's "
                        f"`BM25Retriever` default: langchain-community {version('langchain-community')} "
                        "`langchain_community/retrievers/bm25.py` defines `def default_preprocessing_func(text): "
                        "return text.split()` and uses it as `preprocess_func` (verified in installed "
                        "source). Case-sensitive, punctuation stays attached.\n" + SCORE_NOTE),
    "rank-bm25-re-w": (f"rank_bm25 {version('rank-bm25')}: `BM25Okapi` with tokens "
                       "`re.findall(r'\\w+', text.lower())` (stdlib `re`) for docs and queries.\n" + SCORE_NOTE),
    "bm25s-default": (f"bm25s {version('bm25s')}: `bm25s.tokenize(docs)` with all defaults (lower=True, "
                      "token_pattern `(?u)\\b\\w\\w+\\b` via stdlib `re`, stopwords='english', "
                      "stemmer=None), `bm25s.BM25()` defaults (method='lucene', k1=1.5, b=0.75), "
                      "`retriever.retrieve([query_tokens], k=10)`. The query is tokenized with the same "
                      "`bm25s.tokenize` defaults; tokens not in the corpus vocabulary are dropped (bm25s "
                      "otherwise raises / maps them to nothing). The README quick-start additionally passes "
                      "`stemmer=Stemmer.Stemmer('english')`; the function default is no stemmer, which is "
                      "what is used here (PyStemmer is installed but unused).\n" + SCORE_NOTE),
    "tantivy-default": (f"tantivy-py {version('tantivy')}: `SchemaBuilder().add_text_field('text')` "
                        "(tokenizer_name='default' = SimpleTokenizer [split on non-`char::is_alphanumeric`] + "
                        "RemoveLongFilter(40 bytes) + LowerCaser; positions indexed), a stored integer "
                        "`id` field, in-RAM `Index(schema)`, writer(num_threads=1). Query: "
                        "`index.parse_query(q, ['text'])`, `searcher.search(query, 10)`. Queries that the "
                        "query parser rejects (e.g. containing an apostrophe, `field:`-like colon, `^`, "
                        "a lone leading `-`) raise ValueError and are recorded as `[]`; none of the 40,800 "
                        "benchmark queries triggers this (0 parse errors).\n"),
    "whoosh-default": (f"Whoosh {version('Whoosh')} (original PyPI package; installs and runs on CPython {PY}). "
                       "`Schema(id=ID(stored=True), text=TEXT)`; TEXT uses `StandardAnalyzer()` = "
                       "RegexTokenizer(`\\w+(\\.?\\w+)*`, stdlib `re`) + LowercaseFilter + StopFilter "
                       "(English stop list, minsize=2, so 1-character tokens are dropped). `RamStorage` index, "
                       "`QueryParser('text', schema).parse(q)` (default AND grouping), "
                       "`searcher.search(query, limit=10)` (BM25F default scoring).\n"),
    "rank-bm25-unicode": (f"FIX variant. rank_bm25 {version('rank-bm25')} `BM25Okapi` with tokenizer: NFC -> "
                          "`str.casefold()` -> `regex.findall(r'[\\p{L}\\p{M}\\p{N}\\p{Pc}\\u200c\\u200d]+')` "
                          f"(regex {version('regex')}). Same tokenizer for docs and queries.\n" + SCORE_NOTE),
    "sqlite-fts5-fix": ("FIX variant. Docs and queries are pre-tokenized in Python with the same tokenizer as "
                        "`rank-bm25-unicode` (NFC, casefold, runs of L/M/N/Pc + ZWNJ/ZWJ); docs stored as "
                        "space-joined tokens in `fts5(text, tokenize=\"unicode61 remove_diacritics 0 "
                        "categories 'L* M* N* Pc Cf Co'\")`, i.e. a unicode61 configuration that only "
                        "splits at the inserted spaces and leaves tokens unchanged. The query's tokens are "
                        "space-joined and sent as one FTS5 phrase string; ORDER BY rank LIMIT 10.\n" + SQLITE_NOTE),
    "sqlite-fts5-unicode61-categories": (
        "One-line documented config fix: `CREATE VIRTUAL TABLE t USING fts5(text, tokenize=\"unicode61 "
        "remove_diacritics 0 categories 'L* M* N* Co'\")`. `categories` makes combining marks (Mn/Mc/Me) "
        "token characters; `remove_diacritics 0` stops folding distinct words together (e.g. Vietnamese "
        "ma/mà/má/mả/mã/mạ all -> `ma`). Chosen by screening 9 documented one-line variants over all 204 "
        "languages (`bench/py/screen_categories.py`, results in `screen_categories.json`): this was the "
        "best mean recall@10. Variants tried: default, rd0, rd2, M* with rd1/rd0/rd2, M*+Cf (worse: "
        "Cf includes U+200B ZWSP, which joins Khmer words), Mc only.\n" + SQLITE_NOTE),
}

for name, body in CFG.items():
    d = os.path.join(ROOT, "results", "runs", name)
    os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, "CONFIG.md"), "w", encoding="utf-8") as f:
        f.write(f"# {name}\n\n{body}{COMMON}\nMechanism notes: `bench/py/MECHANISMS.md`.\n")
print("wrote", len(CFG))
