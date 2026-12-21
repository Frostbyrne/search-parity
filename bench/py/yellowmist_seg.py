"""YellowMIST word segmentation + a plain inverted index (Thai, Lao, Khmer, Myanmar scripts).

Docs and queries are segmented with `yellowmist.segment` (YellowMIST-Segment-1.0-SEA, ONNX on CPU).
Each segment is then passed through the bench's fix tokenizer (NFC, casefold, runs of L/M/N/Pc),
which drops punctuation such as U+104B and splits any digit/letter mixes the same way other
adapters do.

Retrieval: a document matches only if it contains every query token (AND over the inverted
index). Matches are ranked by BM25 (rank_bm25 BM25Okapi, default k1/b), ties by doc id.
If no document has every token, fall back to documents with an indexed word that contains the
query string (see `contains`). Nothing either way => [].

The model language is picked from the script of the documents (build() does not get the task
code). Shan (shn_Mymr) is written in Myanmar script and has no YellowMIST model of its own, so it
is segmented with the Burmese model (mya_Mymr). For any other script the adapter falls back to the
fix tokenizer alone, so `run.py all` still works, but only the five SEA scripts are meaningful.
"""
from collections import Counter

import numpy as np

from engines import TOPK, fix_tokenize

SCRIPT_LANG = [  # (first, last, YellowMIST language)
    (0x0E00, 0x0E7F, "tha_Thai"),
    (0x0E80, 0x0EFF, "lao_Laoo"),
    (0x1780, 0x17FF, "khm_Khmr"),
    (0x19E0, 0x19FF, "khm_Khmr"),
    (0x1000, 0x109F, "mya_Mymr"),
    (0xA9E0, 0xA9FF, "mya_Mymr"),
    (0xAA60, 0xAA7F, "mya_Mymr"),
]


def script_lang(docs):
    counts = Counter()
    for d in docs:
        for ch in d:
            cp = ord(ch)
            for lo, hi, lang in SCRIPT_LANG:
                if lo <= cp <= hi:
                    counts[lang] += 1
                    break
    if not counts:
        return None
    lang, n = counts.most_common(1)[0]
    total = sum(1 for d in docs for ch in d if not ch.isspace())
    return lang if n >= 0.5 * total else None


class YellowMistSeg:
    def __init__(self, precision="auto"):
        self.precision = precision
        self.lang = None

    def tok(self, text):
        if self.lang is None:
            return fix_tokenize(text)
        import yellowmist as ym
        out = []
        for w in ym.segment(text, self.lang, precision=self.precision):
            out.extend(fix_tokenize(w))
        return out

    def build(self, docs):
        from rank_bm25 import BM25Okapi
        self.lang = script_lang(docs)
        toks = [self.tok(d) for d in docs]
        self.postings = {}
        for i, t in enumerate(toks):
            for w in set(t):
                self.postings.setdefault(w, set()).add(i)
        self.bm = BM25Okapi(toks)

    def search(self, q):
        qt = self.tok(q)
        if not qt:
            return []
        sets = [self.postings.get(w) for w in dict.fromkeys(qt)]
        if any(s is None for s in sets):
            return self.contains(q)
        cand = sorted(set.intersection(*sets))
        if not cand:
            return self.contains(q)
        scores = np.asarray(self.bm.get_batch_scores(qt, cand), dtype=np.float64)
        order = np.argsort(-scores, kind="stable")[:TOPK]
        return [cand[i] for i in order]

    def contains(self, q):
        """Fallback when the exact-word AND finds nothing: docs with an indexed word that contains
        the query (NFC + casefold, spaces removed), in doc id order. YellowMIST's words can be
        coarser than ICU's, so an ICU-sized query may be part of one bigger word."""
        qn = "".join(fix_tokenize(q))
        if not qn:
            return []
        hit = set()
        for w, docs in self.postings.items():
            if qn in w:
                hit |= docs
        return sorted(hit)[:TOPK]
