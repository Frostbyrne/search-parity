# Failure mechanisms: embedded and Python lexical retrievers

Environment: CPython 3.14.6 (`unicodedata` = Unicode 16.0.0), SQLite 3.53.4 (stdlib `sqlite3`),
scikit-learn 1.9.1, rank_bm25 0.2.2, bm25s 0.3.17, tantivy-py 0.27.0, Whoosh 2.7.4,
langchain-community 0.4.2, regex 2026.12.2 (pip). All repros come from `mechanisms_repro.py`, and its
verbatim output is in `mechanisms_repro.out`. Query-side counts over all 40,800 queries come from
`query_token_stats.py` and are in `query_token_stats.out`.

Recall figures are recall@10 from `tools/evaluate.py` (see the table at the end).

## Example strings

| name | text | code points |
|---|---|---|
| HI | `हिन्दी` (Hindi) | ह Lo, ि **Mc**, न Lo, ् **Mn** (virama), द Lo, ी **Mc** |
| HI2 | `किताब` "book" | क Lo, ि Mc, त Lo, ा Mc, ब Lo |
| TH | `ฉันกินข้าวแล้ว` "I have eaten" | Thai, no spaces; ั ิ ้ are Mn |
| BO | `བོད་སྐད` (Tibetan) | ོ Mn, ་ tsheg Po, ྐ subjoined **Mn** |
| VI | `ma mà má mả mã mạ` | six distinct Vietnamese words |

14.2% of all queries contain at least one combining mark (gc=M*).

---

## M1. Python `re`: `\w` does not match combining marks (Mn/Mc/Me)

```python
>>> re.findall(r'\w+', 'हिन्दी')      # ['ह', 'न', 'द']
>>> regex.findall(r'\w+', 'हिन्दी')   # ['हिन्दी']
>>> re.findall(r'\w+', 'किताब')       # ['क', 'त', 'ब']
>>> [c.isalnum() for c in 'हिन्दी']   # [True, False, True, False, True, False]
>>> re.findall(r'\w+', unicodedata.normalize('NFD', 'naïve'))  # ['nai', 've']
```

CPython's `re` defines Unicode `\w` as `str.isalnum()` plus `_`. Spacing marks (Mc: Indic vowel signs),
nonspacing marks (Mn: virama, Thai/Arabic/Hebrew vowel points, Tibetan subjoined letters) and
enclosing marks are not alphanumeric, so `\w` stops at every mark. Every word in an abugida that has a
vowel sign is cut into consonant fragments, and the marks are thrown away. UTS #18 RL1.2a (Annex C)
defines `\w` as `\p{alpha}\p{gc=Mark}\p{digit}\p{gc=Pc}\p{Join_Control}`, so `re` does not conform. The
third-party `regex` module does conform.

* `re.findall(r'\w+', q)` splits 13.3% of all queries into more than one token. Nearly every query is
  split in Tamil, Kannada, Telugu, Malayalam, Bengali, Marathi and Shan (189–197 of 200).
* Status: **genuine bug / long-standing non-conformance, still open.** The behaviour is documented
  implicitly, because the `re` docs say `\w` matches characters that are "alphanumeric (as defined by
  `str.isalnum()`)"; the docs clarification was gh-69929 (closed).
  * https://github.com/python/cpython/issues/56940, "python lib re uses obsolete sense of \w in full
    violation of UTS#18 RL1.2a" (bpo-12731, Tom Christiansen, 2011). **OPEN.**
  * https://github.com/python/cpython/issues/44795, "\w not helpful for non-Roman scripts"
    (bpo-1693050, 2007). Closed by superseding.
  * https://github.com/python/cpython/issues/69929, "[doc] Clarify exactly what \w matches in UNICODE
    mode". Closed (docs only).
* Affected engines (all built on stdlib `re`): `rank-bm25-re-w`, `sklearn-tfidf-default`,
  `bm25s-default`, `whoosh-default`.

**Effect differs by engine.** In `rank-bm25-re-w` the fragments still match, because the query is cut
into the same fragments and BM25 is an OR over its terms. The cost is ranking noise: single-consonant
fragments occur in many documents, so Hindi recall is 0.589 against 1.000 for the fix. For the
`\w\w+` engines the fragments are mostly one character long and are deleted outright (M2).

## M2. `(?u)\b\w\w+\b` (scikit-learn and bm25s default token_pattern): marks plus a 2-character minimum delete words

```python
TfidfVectorizer().build_analyzer()('हिन्दी')      # []
                                   ('किताब')       # []
                                   ('नई दिल्ली')   # ['नई']
                                   ('I saw a cat') # ['saw', 'cat']
                                   ('我 爱 你')     # []
                                   ('ở đây có ý')  # ['đây', 'có']
                                   ('ฉันกินข้าวแล้ว') # ['นก', 'นข', 'าวแล']
bm25s.tokenize(['The cat is on the mat', 'हिन्दी', 'it is what it is'])  # [['cat','mat'], [], ['what']]
```

The pattern compounds two effects. M1 splits a word at each mark, and `\w\w+` then drops every
fragment shorter than 2 characters. A word whose consonants are all separated by vowel signs or virama
(HI, HI2) produces **no tokens**. The word disappears from the index, and as a query it tokenizes to
nothing. Single-character words (`a`, `I`, Vietnamese `ở`/`ý`, CJK single-character words) are dropped
by design.

* 4.4% of all queries tokenize to nothing under this pattern: Shan 158/200, Burmese 90, Khmer 88,
  Tibetan 86, Dzongkha 85, Bhojpuri 79, Hindi 78. An empty query returns `[]`.
* bm25s adds `stopwords='english'`, which removes English function words. That matters little for
  this query set (df 1–5).
* Status: the 2-character minimum is **documented and intentional**: the docstring says "The default
  regexp select tokens of 2 or more alphanumeric characters (punctuation is completely ignored and
  always treated as a token separator)". Losing whole words in abugidas is **a genuine bug that comes
  from M1**, and both projects have open issues:
  * https://github.com/scikit-learn/scikit-learn/issues/30935, "The default token pattern in
    CountVectorizer breaks Indic sentences into non-sensical tokens" (Telugu). **OPEN**; a maintainer
    identified the Mc/Mn cause in the comments.
  * https://github.com/scikit-learn/scikit-learn/issues/8587, "change the default token_pattern".
    Closed.
  * https://github.com/xhluca/bm25s/issues/220, "Default tokenizer drops Arabic words with
    diacritics" (harakat are Mn, the same mechanism). **OPEN.**
  * https://github.com/xhluca/bm25s/issues/32 and https://github.com/xhluca/bm25s/issues/34
    (non-English stopwords, Chinese). Closed as usage questions.

## M3. Whitespace splitting (`text.split()`): rank_bm25 tutorial and LangChain `BM25Retriever` default

`langchain_community/retrievers/bm25.py` (0.4.2, verified in the installed source):

```python
def default_preprocessing_func(text: str) -> List[str]:
    return text.split()
```

```python
'ฉันกินข้าวแล้ว'.split()     # ['ฉันกินข้าวแล้ว']  - whole sentence is one token
'The dog barked.'.split()    # ['The', 'dog', 'barked.']
'«Bonjour», dit-il.'.split() # ['«Bonjour»,', 'dit-il.']
```

There are three independent failures:

1. **Unspaced scripts** (Thai, Lao, Khmer, Burmese, Shan, Chinese, Japanese, Tibetan up to the shad).
   A whole clause becomes one token, so a word query never equals a token. Thai recall is 0.029.
2. **Attached punctuation**. `barked.` ≠ `barked`, and the same applies to Devanagari danda `।`,
   Arabic `،`/`؟`, CJK and Ethiopic punctuation, guillemets and quotes.
3. **No case folding**. `The` ≠ `the`, which is why English recall drops to 0.61 (queries are
   lowercase word forms).

Status: **documented limitation and misuse of defaults.** It is not a bug in rank_bm25, which takes
pre-tokenized input, but LangChain ships it as the default `preprocess_func` without saying that it
assumes space-delimited, pre-cleaned text. No existing LangChain issue covers this (searched
`BM25Retriever preprocess_func` and `BM25Retriever Chinese` in langchain-ai/langchain).

## M4. SQLite FTS5 `unicode61`: marks are separators, and `remove_diacritics 1` merges distinct words

Documented defaults (https://www.sqlite.org/fts5.html, section 4.3.1): "all unicode characters
assigned to a general category beginning with "L" or "N" ... or to category "Co" ... are considered
tokens. All other characters are separators", using Unicode **6.1** tables. `categories` defaults to
`"L* N* Co"` and `remove_diacritics` defaults to `1`.

Tokens via `fts5vocab`:

```
tokenize=unicode61 (default)
  'हिन्दी'            -> ['ह', 'न', 'द']
  'བོད་སྐད'           -> ['བ', 'ད', 'ས', 'ད']
  'ฉันกินข้าวแล้ว'    -> ['ฉ', 'นก', 'นข', 'าวแล', 'ว']
  'မြန်မာစာ'          -> ['မ', 'န', 'မ', 'စ']
  'ma mà má mả mã mạ' -> ['ma', 'ma', 'ma', 'ma', 'ma', 'ma']
tokenize="unicode61 remove_diacritics 0 categories 'L* M* N* Co'"
  'हिन्दी' -> ['हिन्दी'];  'བོད་སྐད' -> ['བོད', 'སྐད'];  VI -> 6 distinct tokens
```

* **Marks as separators.** Mn/Mc/Me fall outside `L* N* Co`, so they behave like spaces, which is the
  same split as M1. FTS5 turns a multi-token query into a *phrase*, so the query still finds the word.
  It also finds **false positives**: the query `हिन्दी` matches a document containing `ह न द`
  (repro: `[0, 1]`). Every word with the same consonant skeleton collides, which pushes relevant
  documents out of the top 10. Hindi recall is 0.863 against 1.000 for the config fix, and Tibetan
  gains +0.35 from the fix.
* **remove_diacritics merges words.** `remove_diacritics 1` folds Latin-script diacritics, so the six
  Vietnamese tone variants of *ma* become one term and the query `mà` returns all six documents. This
  costs recall in Vietnamese (+0.056 with `remove_diacritics 0`), Yoruba (+0.062), Fon, Sango, Dinka,
  Māori and others: 29 languages improve with `remove_diacritics 0`.
* **Side effect on case folding: U+0130 `İ`.** With `remove_diacritics 0`, unicode61 does not
  lower-case `İ`. The token stays `İstanbul`, while the default produces `istanbul`. The dataset's
  queries are lowercase (`i̇kinci` = i + U+0307), so with rd0 they no longer match `İkinci` in the
  documents. This is the only reason rd0 loses in tur/azj/crh/cym (−0.003 to −0.015). Unicode61 has
  no full case folding: its fold table is simple and diacritic-coupled.
* **Unspaced scripts work by accident.** By default, marks fragment Thai/Lao/Khmer/Burmese runs into
  pieces, and a query's pieces can match as a phrase inside a document's pieces, giving partial
  substring matching. Thai recall is 0.11, Burmese higher. Making marks token characters
  (`categories 'L* M* N* Co'`) turns each space-delimited run into a single token, and these languages
  then **lose** recall (mya −0.61, shn −0.44, khm −0.11, tha −0.08, lao −0.06). Adding `Cf` to the
  categories (to keep ZWJ/ZWNJ) is worse still for Khmer (−0.31), because U+200B ZERO WIDTH SPACE,
  which Khmer text uses as a word separator, is also Cf.
* Status: **documented behaviour, but arguably a design bug.** Treating Mc vowel signs as separators
  contradicts UAX #29 and UTS #18. The defaults are frozen for backward compatibility: the docs call
  the rd=1 multi-diacritic gap "technically a bug, but cannot be fixed without creating backwards
  compatibility problems". SQLite has no public issue tracker (bugs go to the SQLite forum), so there
  is no URL to cite. The fix is documented and is a one-liner, see below.
* **`porter unicode61`** gives identical results outside English: the Porter stemmer only processes
  ASCII tokens, and its tokens and recall equal unicode61 for every non-Latin language.

**Best documented one-line config** (screened over all 204 languages with `screen_categories.py`; full
numbers in `screen_categories.json`):

| variant | mean recall@10 | languages better / worse than default |
|---|---|---|
| default `unicode61` | 0.9505 | – |
| `remove_diacritics 0` | 0.9525 | 29 / 4 |
| `remove_diacritics 2` | 0.9498 | 0 / 2 |
| `categories 'L* M* N* Co'` | 0.9560 | 26 / 5 |
| **`remove_diacritics 0 categories 'L* M* N* Co'`** | **0.9581** | **55 / 9** |
| `remove_diacritics 2 categories 'L* M* N* Co'` | 0.9554 | 26 / 7 |
| `categories 'L* M* N* Co Cf'` | 0.9550 | 27 / 5 |
| `remove_diacritics 0 categories 'L* M* N* Co Cf'` | 0.9571 | 56 / 9 |
| `categories 'L* Mc N* Co'` | 0.9553 | 21 / 3 |

The winner is `tokenize="unicode61 remove_diacritics 0 categories 'L* M* N* Co'"`, benchmarked as
`sqlite-fts5-unicode61-categories`. The 9 languages it loses are the 5 unspaced Southeast Asian
scripts (accidental substring matching is lost) and the 4 dotted-İ languages (case-folding side
effect).

## M5. SQLite FTS5 `trigram`: queries shorter than 3 characters match nothing

Documented (fts5.html, section 4.3.4): "Substrings consisting of fewer than 3 unicode characters do
not match any rows when used with a full-text query." This is a **documented limitation**. 2.7% of
queries (1,093) are shorter than 3 characters, concentrated in Chinese (zho_Hans 171/200, yue_Hant 167,
zho_Hant 157), Japanese 113 and Korean 46: ICU segments CJK into 1–2 character words. Trigram is
otherwise script-agnostic and is the only stock SQLite tokenizer that handles unspaced scripts (Thai
0.938).

## M6. SQLite FTS4 `simple`: every code point ≥ 128 is a token character, and folding is ASCII-only

Documented: the simple tokenizer treats alphanumeric ASCII and **all** code points ≥ 128 as token
characters, and folds ASCII case only. Terms from `fts4aux`:

```
docs: 'वह दिल्ली गया।', '«Paris» est belle', 'ÉCOLE école'
terms: ['belle', 'est', '«paris»', 'École', 'école', 'गया।', 'दिल्ली', 'वह']
MATCH 'गया' -> []    MATCH 'Paris' -> []
```

Non-ASCII punctuation (danda `।`, `«»`, `“”`, `،`, `؟`, `。`, Ethiopic `።`, ZWSP and others) sticks to
the neighbouring word, and non-ASCII capitals are not folded (`École` stays `École`). Marks are kept,
so Indic words survive intact (Hindi 0.98). Status: **documented limitation.** FTS4 also has no
built-in ranking, so results come back in rowid order.

## M7. Whoosh `StandardAnalyzer`

`RegexTokenizer(r"\w+(\.?\w+)*")` on stdlib `re` (M1), then `LowercaseFilter`, then
`StopFilter(minsize=2)`:

```
'हिन्दी' -> []    'किताब' -> []    'ở đây có ý' -> ['đây', 'có']    '我 爱 你' -> []
```

This is M1 plus a 1-character minimum, the same failure as M2. Whoosh 2.7.4 (last release in 2016)
still installs and runs on CPython 3.14. The upstream repo (mchaput/whoosh) has no issue on
marks/`\w`; it is unmaintained. Status: **inherited CPython bug (M1)**, plus the **documented**
minsize=2 stop filter.

## M8. tantivy `default` tokenizer and query parser

The `default` analyzer is `SimpleTokenizer` (splits on chars where Rust `char::is_alphanumeric()` is
false), then `RemoveLongFilter(40 bytes)`, then `LowerCaser`. Rust's `is_alphanumeric` is
`Alphabetic || Numeric`, and Unicode **Alphabetic** includes `Other_Alphabetic`, which covers most
Indic **vowel signs** (Mc and some Mn). Matras are therefore kept, but virama (U+094D, not Alphabetic)
and Thai tone marks still split: `हिन्दी` becomes `हिन`, `दी` and matches through a phrase query.
Hindi recall is 1.000, much better than the `re`-based stacks.

* **Query-parser failures (genuine usability bug, but zero impact on this dataset).** `parse_query`
  raises `ValueError: Syntax Error` on any query containing an apostrophe (`l'homme`, `aujourd'hui`,
  `don't`, `it's`), on `a^b`, and on an unbalanced `"`. `a:b` raises "Field does not exist", and `-x`
  raises "Only excluding terms given". None of the 40,800 benchmark queries contains an apostrophe or
  other trigger: parsing every query with `parse_query` raises 0 errors. So this does not affect the
  recall numbers, but any application passing raw user text (French/Italian/Catalan elisions,
  English contractions) will hit it. `parse_query_lenient` exists but is not the getting-started API.
  Related upstream issues:
  https://github.com/quickwit-oss/tantivy-py/issues/185 (how to escape quotes, closed),
  https://github.com/quickwit-oss/tantivy/issues/2415 (allow escape outside quotes, closed),
  https://github.com/quickwit-oss/tantivy/issues/2637 ("What is valid Tantivy Syntax?", open).
* Unspaced scripts: a run splits only at non-Alphabetic marks, so word queries rarely align (Thai 0.068).

## M9. The fix tokenizer and its limits

`NFC → casefold → regex [\p{L}\p{M}\p{N}\p{Pc}‌‍]+` (UTS #18 `\w` plus ZWNJ/ZWJ). It repairs
M1, M2, M3(2,3), M4 and M6. Results are below: Hindi, Tibetan and Indic scripts reach ≈1.0.

It does **not** segment unspaced scripts. Thai, Lao, Khmer, Burmese, Shan, Chinese and Japanese runs
stay whole, so word queries cannot match (Thai 0.033), and here it does worse than the accidental
fragment matching of the broken tokenizers. Those languages need dictionary or ICU word segmentation
(e.g. ICU `BreakIterator` through PyICU, which the query builder itself used) or a character n-gram
index (FTS5 `trigram`, plus a fallback for queries shorter than 3 characters).

`sqlite-fts5-fix` stores the pre-tokenized text in a unicode61 table configured as
`remove_diacritics 0 categories 'L* M* N* Pc Cf Co'`. The tokens contain only those categories, so
unicode61 then splits only at the inserted spaces and leaves the tokens unchanged.

---

## Results (recall@10 / zero-hit rate)

| engine | mean | min | zero-hit | eng | vie | hin | tam | bod | arb | tha | mya | khm | zho | jpn | fra |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `sqlite-fts5-unicode61` | 0.950 | 0.027 | 0.028 | 1.000 | 0.944 | 0.863 | 0.977 | 0.647 | 1.000 | 0.111 | 0.703 | 0.348 | 0.029 | 0.045 | 1.000 |
| `sqlite-fts5-porter` | 0.949 | 0.027 | 0.028 | 0.972 | 0.934 | 0.863 | 0.977 | 0.647 | 1.000 | 0.111 | 0.703 | 0.348 | 0.029 | 0.045 | 0.975 |
| `sqlite-fts5-trigram` | 0.958 | 0.145 | 0.027 | 0.976 | 0.885 | 0.975 | 0.995 | 0.941 | 0.986 | 0.938 | 0.963 | 0.952 | 0.145 | 0.435 | 0.989 |
| `sqlite-fts4-simple` | 0.921 | 0.000 | 0.075 | 1.000 | 0.991 | 0.980 | 1.000 | 0.003 | 0.935 | 0.033 | 0.067 | 0.040 | 0.000 | 0.000 | 0.978 |
| `sklearn-tfidf-default` | 0.900 | 0.026 | 0.067 | 1.000 | 1.000 | 0.453 | 0.493 | 0.334 | 1.000 | 0.229 | 0.216 | 0.226 | 0.029 | 0.045 | 1.000 |
| `rank-bm25-split` | 0.653 | 0.000 | 0.313 | 0.611 | 0.469 | 0.931 | 0.793 | 0.000 | 0.880 | 0.029 | 0.054 | 0.040 | 0.000 | 0.000 | 0.677 |
| `rank-bm25-re-w` | 0.918 | 0.027 | 0.021 | 1.000 | 1.000 | 0.589 | 0.626 | 0.377 | 1.000 | 0.261 | 0.329 | 0.336 | 0.029 | 0.045 | 1.000 |
| `bm25s-default` | 0.901 | 0.027 | 0.068 | 1.000 | 1.000 | 0.460 | 0.512 | 0.338 | 1.000 | 0.233 | 0.239 | 0.231 | 0.029 | 0.045 | 0.995 |
| `tantivy-default` | 0.959 | 0.027 | 0.038 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 0.068 | 0.363 | 0.260 | 0.029 | 0.045 | 1.000 |
| `whoosh-default` | 0.900 | 0.027 | 0.069 | 1.000 | 1.000 | 0.458 | 0.531 | 0.338 | 1.000 | 0.176 | 0.254 | 0.221 | 0.029 | 0.045 | 0.995 |
| `rank-bm25-unicode` | 0.958 | 0.024 | 0.040 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 0.033 | 0.091 | 0.240 | 0.029 | 0.045 | 1.000 |
| `sqlite-fts5-fix` | 0.958 | 0.024 | 0.040 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 0.033 | 0.091 | 0.240 | 0.029 | 0.045 | 1.000 |
| `sqlite-fts5-unicode61-categories` | 0.958 | 0.024 | 0.041 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 1.000 | 0.033 | 0.091 | 0.240 | 0.029 | 0.045 | 1.000 |

Mean/min are over all 204 languages; zero-hit = share of queries returning `[]`. Generated by
`make_table.py` from `results/runs/<engine>/`. Observations:

* The three fix variants (`rank-bm25-unicode`, `sqlite-fts5-fix`, one-line
  `sqlite-fts5-unicode61-categories`) are essentially identical (0.958) and reach 1.000 in every
  space-delimited language shown, including Hindi, Tamil and Tibetan.
* `tantivy-default` (0.959) already matches them: Rust `is_alphanumeric` keeps vowel signs (M8).
* The stdlib-`re` stacks (`sklearn`, `bm25s`, `whoosh`, `rank-bm25-re-w`) lose 0.4–0.6 in Indic
  scripts and Tibetan (M1/M2). `rank-bm25-split` (LangChain default) is worst overall (0.653,
  31% zero-hit) (M3).
* No word-level tokenizer handles Chinese/Japanese (≈0.03–0.05 everywhere) or, after the fix,
  Thai/Burmese/Khmer. Only `sqlite-fts5-trigram` does (Thai 0.938, Burmese 0.963), limited for CJK
  by the 3-character minimum (M5).

