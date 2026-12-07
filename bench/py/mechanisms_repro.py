"""Minimal reproductions for MECHANISMS.md. Run:
nice -n 19 taskset -c 6 .venv/bin/python mechanisms_repro.py
"""
import re
import sqlite3
import sys
import unicodedata
import warnings

warnings.filterwarnings("ignore")
import regex  # noqa: E402

HI = "हिन्दी"          # Hindi: ह ि(Mc) न ्(Mn virama) द ी(Mc)
HI2 = "किताब"          # 'book': क ि(Mc) त ा(Mc) ब
TH = "ฉันกินข้าวแล้ว"    # Thai 'I have eaten', no spaces
BO = "བོད་སྐད"          # Tibetan 'Tibetan language' (subjoined ྐ = Mn)
VI = ["ma", "mà", "má", "mả", "mã", "mạ"]  # 6 distinct Vietnamese words
TR = "İstanbul"
MY = "မြန်မာစာ"       # Burmese
M61 = "unicode61 remove_diacritics 0 categories 'L* M* N* Co'"


def cats(s):
    return " ".join(f"{c}:U+{ord(c):04X}:{unicodedata.category(c)}" for c in s)


def hdr(t):
    print("\n=== " + t)


print("python", sys.version.split()[0], "sqlite", sqlite3.sqlite_version, "unicodedata", unicodedata.unidata_version,
      "regex", regex.__version__)

hdr("1. Python re \\w vs combining marks")
print(cats(HI))
print("re.findall(r'\\w+', HI)     ->", re.findall(r"\w+", HI))
print("regex.findall(r'\\w+', HI)  ->", regex.findall(r"\w+", HI))
print("re.findall(r'\\w+', HI2)    ->", re.findall(r"\w+", HI2))
print("re.findall(r'\\w+', BO)     ->", re.findall(r"\w+", BO))
print("str.isalnum per char HI   ->", [c.isalnum() for c in HI])
print("re.findall(r'\\w+', 'naïve' NFD) ->", re.findall(r"\w+", unicodedata.normalize("NFD", "naïve")))

hdr("2. sklearn / bm25s token_pattern (?u)\\b\\w\\w+\\b")
from sklearn.feature_extraction.text import TfidfVectorizer  # noqa: E402
import sklearn  # noqa: E402
an = TfidfVectorizer().build_analyzer()
print("sklearn", sklearn.__version__)
for s in [HI, HI2, "नई दिल्ली", "I saw a cat", "我 爱 你", TH, "ở đây có ý"]:
    print(f"  {s!r:24} -> {an(s)}")
import bm25s  # noqa: E402
t = bm25s.tokenize(["The cat is on the mat", HI, "it is what it is"], show_progress=False, return_ids=False)
print("  bm25s.tokenize defaults ->", t)

hdr("3. whitespace split (rank_bm25 / LangChain BM25Retriever default_preprocessing_func)")
for s in [TH, "The dog barked.", "«Bonjour», dit-il."]:
    print(f"  {s!r:24} -> {s.split()}")

hdr("4. SQLite FTS5 unicode61 tokens (fts5vocab)")


def mk(tok, docs):
    db = sqlite3.connect(":memory:")
    db.execute(f"CREATE VIRTUAL TABLE t USING fts5(x, tokenize={tok!r})" if tok else
               "CREATE VIRTUAL TABLE t USING fts5(x)")
    db.executemany("INSERT INTO t VALUES (?)", [(d,) for d in docs])
    return db


def fts_tokens(tok, text):
    db = mk(tok, [text])
    db.execute("CREATE VIRTUAL TABLE v USING fts5vocab(t, 'instance')")
    return [r[0] for r in db.execute("SELECT term FROM v ORDER BY offset")]


def fts_match(tok, docs, q):
    db = mk(tok, docs)
    return [r[0] - 1 for r in db.execute("SELECT rowid FROM t WHERE t MATCH ?", ('"' + q.replace('"', '""') + '"',))]


for tok in [None, M61]:
    print(f" tokenize={tok}")
    for s in [HI, BO, TH, MY, " ".join(VI), TR, "ı i I İ"]:
        print(f"  {s!r:28} -> {fts_tokens(tok, s)}")
print(" default: 6 distinct Vietnamese words, query 'mà' matches ->", fts_match(None, VI, "mà"))
print(" rd0+M*:                            query 'mà' matches ->", fts_match(M61, VI, "mà"))
print(" default: query 'हिन्दी' also matches doc 'ह न द' (marks are separators):",
      fts_match(None, ["ह न द", "हिन्दी"], HI))
print(" default: Thai, query 'ข้าว' in unspaced doc ->", fts_match(None, [TH], "ข้าว"),
      "; rd0+M* ->", fts_match(M61, [TH], "ข้าว"))
print(" default: Thai, query 'กิน' (no marks) in unspaced doc ->", fts_match(None, [TH], "กิน"))
print(" categories +Cf merges across ZWSP U+200B:",
      fts_tokens("unicode61 categories 'L* M* N* Co Cf'", "ខ្ញុំ​ស្រលាញ់"),
      "vs", fts_tokens("unicode61 categories 'L* M* N* Co'", "ខ្ញុំ​ស្រលាញ់"))
print(" trigram: 2-char query 'มา' ->", fts_match("trigram", ["มาแล้ว"], "มา"),
      "; 2-char 'of' ->", fts_match("trigram", ["out of"], "of"))
print(" porter on Hindi:", fts_tokens("porter unicode61", HI))
print(" Turkish: default 'İstanbul' query vs doc 'İstanbul' ->", fts_match(None, ["İstanbul'da"], "İstanbul"),
      "; rd0 ->", fts_match("unicode61 remove_diacritics 0", ["İstanbul'da"], "İstanbul"))

hdr("5. FTS4 default 'simple' tokenizer: every codepoint >= 128 is a token char")
db = sqlite3.connect(":memory:")
db.execute("CREATE VIRTUAL TABLE t USING fts4(x)")
for d in ["वह दिल्ली गया।", "«Paris» est belle", "ÉCOLE école"]:
    db.execute("INSERT INTO t VALUES (?)", (d,))
for q in ["गया", "Paris", "école", "ÉCOLE"]:
    print(f"  MATCH {q!r:10} ->", [r[0] - 1 for r in db.execute("SELECT rowid FROM t WHERE t MATCH ?", (q,))])
db.execute("CREATE VIRTUAL TABLE v USING fts4aux(t)")
print("  terms:", [r[0] for r in db.execute("SELECT DISTINCT term FROM v")])

hdr("6. Whoosh StandardAnalyzer")
import whoosh  # noqa: E402
from whoosh.analysis import StandardAnalyzer  # noqa: E402
sa = StandardAnalyzer()
print("whoosh", whoosh.versionstring())
for s in [HI, HI2, "I saw a cat", "我 爱 你", "ở đây có ý"]:
    print(f"  {s!r:24} -> {[t.text for t in sa(s)]}")

hdr("7. tantivy default tokenizer")
import tantivy  # noqa: E402


def tv_search(docs, q):
    sb = tantivy.SchemaBuilder()
    sb.add_text_field("text")
    sb.add_integer_field("id", stored=True)
    ix = tantivy.Index(sb.build())
    w = ix.writer(heap_size=15_000_000, num_threads=1)
    for i, d in enumerate(docs):
        w.add_document(tantivy.Document(id=i, text=d))
    w.commit()
    ix.reload()
    s = ix.searcher()
    try:
        return [s.doc(a)["id"][0] for _, a in s.search(ix.parse_query(q, ["text"]), 10).hits]
    except Exception as e:
        return f"ERROR {type(e).__name__}: {e}"


print("  Hindi word:", tv_search([f"यह {HI} है"], HI),
      "| Thai word inside unspaced run:", tv_search([TH], "ข้าว"),
      "| whole Thai run as query:", tv_search([TH], TH), len(TH.encode()), "bytes")
long_th = TH * 2
print("  Thai run of", len(long_th.encode()), "bytes, query = itself:", tv_search([long_th], long_th))
print("  'C++' ->", tv_search(["C++ code"], "C++"), "; 'a:b' ->", tv_search(["a:b"], "a:b"),
      "; \"l'homme\" ->", tv_search(["l'homme est"], "l'homme"), "; '-x' ->", tv_search(["x y"], "-x"))
