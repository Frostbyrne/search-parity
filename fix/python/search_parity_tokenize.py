"""Script-agnostic tokenizer for lexical retrieval (BM25, TF-IDF). Requires `regex`; uses PyICU for Thai/Lao/Khmer/
Myanmar/CJK segmentation if installed, else keeps those runs whole (pair with character n-grams for those scripts).

    from rank_bm25 import BM25Okapi
    bm25 = BM25Okapi([tokenize(d) for d in docs]); bm25.get_top_n(tokenize(query), docs, n=10)
    TfidfVectorizer(tokenizer=tokenize, token_pattern=None, lowercase=False)
    BM25Retriever.from_texts(texts, preprocess_func=tokenize)      # LangChain
"""
import unicodedata
import regex

WORD_RUN = regex.compile(r'[\p{L}\p{M}\p{N}\p{Pc}‌‍]+')
UNSPACED = regex.compile(r'[\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]')
try:
    import icu  # PyICU
    _bi = icu.BreakIterator.createWordInstance(icu.Locale.getRoot())
except Exception:  # pragma: no cover
    _bi = None


def _icu_words(run):
    _bi.setText(run)
    out, start = [], _bi.first()
    for end in _bi:
        if _bi.getRuleStatus() >= 100:  # UBRK_WORD_LETTER and above: word-like
            out.append(run[start:end])
        start = end
    return out


def tokenize(text):
    out = []
    for run in WORD_RUN.findall(unicodedata.normalize('NFC', text).casefold()):
        if _bi is not None and UNSPACED.search(run):
            out.extend(_icu_words(run))
        else:
            out.append(run)
    return out
