"""Search Parity adapters: embedded and Python retrieval stacks.

Each engine is a class with build(docs) and search(q) -> list[int] (top-10 doc ids).
Errors and empty results are handled by run.py (=> []).
Scoring engines (sklearn, rank_bm25, bm25s) only return docs with score > 0:
a query that matches no indexed token "returns nothing" rather than 10 arbitrary
zero-score docs (which is what argsort over an all-zero score vector would give).
Ties are broken by doc id (stable sort).
"""
import re
import sqlite3
import unicodedata

import numpy as np
import regex

TOPK = 10


def topk_positive(scores):
    scores = np.asarray(scores, dtype=np.float64)
    order = np.argsort(-scores, kind="stable")[:TOPK]
    return [int(i) for i in order if scores[i] > 0]


# ---------------------------------------------------------------- fix tokenizer
FIX_RE = regex.compile(r"[\p{L}\p{M}\p{N}\p{Pc}‌‍]+")


def fix_tokenize(text):
    """NFC -> casefold -> maximal runs of L*/M*/N*/Pc + ZWNJ/ZWJ."""
    return FIX_RE.findall(unicodedata.normalize("NFC", text).casefold())


# ---------------------------------------------------------------- SQLite
def fts5_quote(s):
    """FTS5 string: double quotes, embedded quotes doubled. Syntax chars inert."""
    return '"' + s.replace('"', '""') + '"'


class SqliteFTS:
    """Generic FTS5/FTS4 adapter. `create` is the CREATE VIRTUAL TABLE body."""

    def __init__(self, create, fts5=True, doc_transform=None, query_transform=None):
        self.create = create
        self.fts5 = fts5
        self.doc_transform = doc_transform
        self.query_transform = query_transform

    def build(self, docs):
        self.db = sqlite3.connect(":memory:")
        self.db.execute(f"CREATE VIRTUAL TABLE t USING {self.create}")
        tf = self.doc_transform or (lambda x: x)
        # rowid = doc id + 1 (rowid 0 is legal, but keep it explicit)
        self.db.executemany("INSERT INTO t(rowid, text) VALUES (?, ?)",
                            ((i + 1, tf(d)) for i, d in enumerate(docs)))
        self.db.commit()

    def search(self, q):
        if self.query_transform:
            q = self.query_transform(q)
            if q is None:
                return []
        if self.fts5:
            sql = "SELECT rowid FROM t WHERE t MATCH ? ORDER BY rank LIMIT 10"
            arg = fts5_quote(q)
        else:
            # FTS3/4 have no string escaping and no built-in ranking (no `rank`
            # column; matchinfo() needs a user-defined function). Phrase-quote
            # the term (embedded '"' removed) and take the first 10 matches in
            # rowid order, which is what a plain MATCH ... LIMIT 10 returns.
            sql = "SELECT rowid FROM t WHERE t MATCH ? LIMIT 10"
            arg = '"' + q.replace('"', " ") + '"'
        return [r[0] - 1 for r in self.db.execute(sql, (arg,))]


def fix_fts5_query(q):
    toks = fix_tokenize(q)
    return " ".join(toks) if toks else None


# The fix table stores pre-tokenized, space-joined tokens. The table tokenizer must
# then split on spaces only and leave tokens untouched: unicode61 with every
# category that FIX_RE can emit treated as a token character, and no diacritic
# folding (Cf covers ZWJ/ZWNJ).
FIX_FTS5_CREATE = ("fts5(text, tokenize=\"unicode61 remove_diacritics 0 "
                   "categories 'L* M* N* Pc Cf Co'\")")


# ---------------------------------------------------------------- sklearn
class SklearnTfidf:
    def build(self, docs):
        from sklearn.feature_extraction.text import TfidfVectorizer
        self.vec = TfidfVectorizer()
        self.X = self.vec.fit_transform(docs)  # rows are L2-normalised

    def search(self, q):
        qv = self.vec.transform([q])
        if qv.nnz == 0:
            return []
        scores = (self.X @ qv.T).toarray().ravel()  # cosine similarity
        return topk_positive(scores)


# ---------------------------------------------------------------- rank_bm25
class RankBM25:
    def __init__(self, tok):
        self.tok = tok

    def build(self, docs):
        from rank_bm25 import BM25Okapi
        self.bm = BM25Okapi([self.tok(d) for d in docs])

    def search(self, q):
        qt = self.tok(q)
        if not qt:
            return []
        return topk_positive(self.bm.get_scores(qt))


def tok_split(t):
    return t.split()


def tok_re_w(t):
    return re.findall(r"\w+", t.lower())


# ---------------------------------------------------------------- bm25s
class BM25S:
    """bm25s.tokenize() with all defaults: lower=True, token_pattern (?u)\\b\\w\\w+\\b,
    stopwords='english', stemmer=None; BM25() defaults (method='lucene')."""

    def build(self, docs):
        import bm25s
        self.bm25s = bm25s
        self.ret = bm25s.BM25()
        self.ret.index(bm25s.tokenize(docs, show_progress=False), show_progress=False)
        self.n = len(docs)

    def search(self, q):
        bm25s = self.bm25s
        # README pattern: tokenize the query with the same defaults, retrieve k.
        # Tokenized queries go through the retriever's vocab; unknown tokens drop.
        qtok = bm25s.tokenize(q, show_progress=False, return_ids=False)
        toks = [t for t in qtok[0] if t in self.ret.vocab_dict]
        if not toks:
            return []
        docs, scores = self.ret.retrieve([toks], k=TOPK, show_progress=False)
        return [int(d) for d, s in zip(docs[0], scores[0]) if s > 0]


# ---------------------------------------------------------------- tantivy
class Tantivy:
    def build(self, docs):
        import tantivy
        sb = tantivy.SchemaBuilder()
        sb.add_text_field("text")  # default tokenizer_name="default"
        sb.add_integer_field("id", stored=True)
        self.schema = sb.build()
        self.index = tantivy.Index(self.schema)  # in RAM
        w = self.index.writer(heap_size=50_000_000, num_threads=1)
        for i, d in enumerate(docs):
            w.add_document(tantivy.Document(id=i, text=d))
        w.commit()
        w.wait_merging_threads()
        self.index.reload()
        self.searcher = self.index.searcher()

    def search(self, q):
        query = self.index.parse_query(q, ["text"])
        res = self.searcher.search(query, TOPK)
        return [self.searcher.doc(addr)["id"][0] for _score, addr in res.hits]


# ---------------------------------------------------------------- whoosh
class Whoosh:
    def build(self, docs):
        from whoosh.fields import Schema, TEXT, ID
        from whoosh.filedb.filestore import RamStorage
        from whoosh.qparser import QueryParser
        schema = Schema(id=ID(stored=True), text=TEXT)  # TEXT -> StandardAnalyzer()
        self.ix = RamStorage().create_index(schema)
        w = self.ix.writer()
        for i, d in enumerate(docs):
            w.add_document(id=str(i), text=d)
        w.commit()
        self.qp = QueryParser("text", schema)
        self.searcher = self.ix.searcher()

    def search(self, q):
        query = self.qp.parse(q)
        return [int(h["id"]) for h in self.searcher.search(query, limit=TOPK)]


ENGINES = {
    "sqlite-fts5-unicode61": lambda: SqliteFTS("fts5(text)"),
    "sqlite-fts5-porter": lambda: SqliteFTS("fts5(text, tokenize='porter unicode61')"),
    "sqlite-fts5-trigram": lambda: SqliteFTS("fts5(text, tokenize='trigram')"),
    "sqlite-fts4-simple": lambda: SqliteFTS("fts4(text)", fts5=False),
    "sklearn-tfidf-default": SklearnTfidf,
    "rank-bm25-split": lambda: RankBM25(tok_split),
    "rank-bm25-re-w": lambda: RankBM25(tok_re_w),
    "bm25s-default": BM25S,
    "tantivy-default": Tantivy,
    "whoosh-default": Whoosh,
    # fix variants
    "rank-bm25-unicode": lambda: RankBM25(fix_tokenize),
    "sqlite-fts5-fix": lambda: SqliteFTS(FIX_FTS5_CREATE,
                                         doc_transform=lambda d: " ".join(fix_tokenize(d)),
                                         query_transform=fix_fts5_query),
    # one-line documented config fix (chosen by screen, see CONFIG.md)
    "sqlite-fts5-unicode61-categories": lambda: SqliteFTS(
        "fts5(text, tokenize=\"unicode61 remove_diacritics 0 categories 'L* M* N* Co'\")"),
    # FIX variant: YellowMIST word segmentation (Thai/Lao/Khmer/Myanmar scripts), see yellowmist_seg.py
    "yellowmist-seg": lambda: __import__("yellowmist_seg").YellowMistSeg(),
}
