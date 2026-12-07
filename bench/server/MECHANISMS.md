# Server engines: failure mechanisms

Run on 2026-12-06/07. One container at a time (`--cpuset-cpus=7 --memory=3g`). Code: `run.py` (adapters),
`containers.sh` (container lifecycle), `probe.py` (analyzer/behaviour probes), `worst.py` (worst languages per
engine, scored with `tools/evaluate.py`). Scores below come from `tools/evaluate.py` as of 00:25 on 2026-12-07
(the version with substring gold for unspaced scripts and `min(|rel|,10)` as the denominator). The `recall10=`
progress lines that `run.py` prints use the older metric and are only there to show progress.

| engine | version | mean R@10 | worst languages (R@10) |
|---|---|---|---|
| elasticsearch-default | ES 9.5.7, `standard` analyzer | 0.976 | shn 0.02, tha 0.03, lao 0.03, mya 0.09, khm 0.17, jpn 0.89 |
| elasticsearch-icu | ES 9.5.7 + analysis-icu, `icu_analyzer` | 0.990 | khm 0.75, lao/vie/tha 0.81, shn/mya 0.84, fon 0.92, yor 0.94 |
| meilisearch-default | Meilisearch 1.59.0 | 0.966 | lao 0.13, shn 0.15, mya 0.63, tha 0.66, uig_Arab 0.66, vie 0.73, taq_Tfng 0.74, min_Arab 0.81, jpn 0.83 |
| typesense-default | Typesense 30.2 | 0.937 | zho 0.05, yue/zho_Hant/jpn 0.07, bod 0.08, tha 0.11, khm 0.12, shn 0.13, lao 0.17, dzo 0.26, mya 0.62 |
| postgres-default | PostgreSQL 18.7, `pg_catalog.english` | 0.954 | shn/zho/yue/tha/lao/khm/jpn ≤0.04, mya 0.09, eng 0.97 |
| postgres-simple | PostgreSQL 18.7, `simple` | 0.957 | same as above without the English stopword loss |
| mysql-default | MySQL 8.4.13, InnoDB built-in parser | 0.939 | **sat_Olck 0.00**, zho/yue 0.01, shn 0.02, tha/lao 0.03, jpn 0.04, khm 0.17, mya 0.39, kor 0.76, vie 0.76 |
| mysql-ngram | MySQL 8.4.13, `WITH PARSER ngram` | 0.489 | CJK ≈1.0, but Latin-script languages 0.11–0.25 |

OpenSearch was skipped. It uses the same Lucene `standard` analyzer as ES, so its results would match ES.

---

## 1. Elasticsearch 9.5.7, `standard` analyzer: documented limitation

Probes from `_analyze` (`python probe.py es`):

```
हिन्दी किताबें पढ़ीं     -> [मैंने, हिन्दी, किताबें, पढ़ीं]       ok: matras, virama and nukta stay inside the token
ภาษาไทยง่ายนิดเดียว     -> [ภาษาไทยง่ายนิดเดียว]  type <SOUTHEAST_ASIAN>   whole run = 1 token
မြန်မာစာဖတ်တယ်          -> [မြန်မာစာဖတ်တယ်]       1 token (same for Khmer and Lao)
አማርኛ ቋንቋ ነው።          -> [አማርኛ, ቋንቋ, ነው]       ok (። is split off)
Àwọn ọmọ ilé ẹ̀kọ́       -> [àwọn, ọmọ, ilé, ẹ̀kọ́]   ok: combining tone marks kept, lowercased
東京大学で研究しています  -> [東, 京, 大, 学, で, 研, 究, し, て, い, ま, す]   unigrams
다리의 길이는 378미터이며 -> [다리의, 길이는, 378미터이며]
İkinci                  -> [ikinci]
```

- **Thai, Lao, Khmer, Myanmar, Shan:** Lucene's `StandardTokenizer` follows UAX#29. UAX#29 does not segment
  SA-class (complex-context) scripts, so a run of these scripts between spaces becomes one token of type
  `<SOUTHEAST_ASIAN>`. A query word matches only if it happens to be a whole space-delimited chunk. This is
  documented behaviour: the ES docs recommend the `thai` tokenizer or the `icu_tokenizer`.
- **CJK:** each Han or kana character becomes its own unigram, and the `match` query ORs them together. Recall
  stays high for zho (0.96), but Japanese is noisier (0.89).
- Indic scripts, Ethiopic and Latin with combining marks all tokenize correctly.

## 2. Elasticsearch 9.5.7 + `icu_analyzer`: the documented fix, with costs

`icu_analyzer` = `icu_normalizer` (nfkc_cf) + `icu_tokenizer` + `icu_folding`. Probes:

```
हिन्दी किताबें पढ़ीं  -> [मैंने, हिनदी, किताबें, पढीं]      virama (U+094D) and nukta (U+093C) removed
ภาษาไทยง่ายนิดเดียว  -> [ภาษา, ไทย, งาย, นิด, เดียว]   dictionary segmentation; tone mark ่ removed
မြန်မာစာဖတ်တယ်       -> [မြနမာ, စာ, ဖတ, တယ]         segmented; asat (U+103A) removed
ខ្ញុំចូលចិត្តភាសាខ្មែរ    -> [ខញុំ, ចូលចិតត, ភាសាខមែរ]    coeng (U+17D2) removed; ភាសាខ្មែរ kept as one word
Àwọn ọmọ ilé ẹ̀kọ́    -> [awon, omo, ile, eko]          all tone marks and underdots folded away
東京大学で研究しています -> [東京, 大学, て, 研究, し, てい, ます]   で -> て (dakuten removed)
İkinci dünya         -> [ikinci, dunya]
```

- Segmentation fixes the SA scripts and CJK (tha 0.03 → 0.81, mya 0.09 → 0.84, zho 0.96 → 0.975).
- **Regression:** `icu_folding` applies UTR#30 diacritic folding, which deletes nonspacing marks. In
  Vietnamese, Yoruba, Fon, Dinka, Sango and other tonal Latin orthographies, it merges distinct words
  (Vietnamese `trữ`/`trừ`/`trụ` → `tru`). Those languages score **lower** than with the default analyzer
  (vie 1.00 → 0.81, fon → 0.92, yor → 0.94). The same folding removes the Indic virama and nukta, the Myanmar
  asat, the Khmer coeng, Thai tone marks and Japanese dakuten. This works by design (LUCENE-1343 /
  ICUFoldingFilter docs), but it is a poor default for these languages. `icu_tokenizer` + `icu_normalizer`
  without folding would avoid it.
- The remaining Khmer, Lao and Thai misses happen where the ICU4J dictionary in ES 9.5.7 segments words
  differently from the substring gold (for example `ភាសាខ្មែរ` stays one word, so a query for `ភាសា` misses).
- Upstream: no open issue about folding merging tonal or Indic words. The closest is
  https://github.com/elastic/elasticsearch/issues/23764 ("Some characters return blank tokens with standard
  tokenizer and icu_folding filter", closed).

## 3. Meilisearch 1.59.0 (charabia): two genuine bugs plus missing segmenters

Probes (`python probe.py meili`): index the sentence, search for the word.

```
hin किताबें HIT | tha ง่าย HIT (dictionary segmenter) | khm ភាសា HIT | amh ቋንቋ HIT | zho 北京 HIT
mya ဖတ် MISS | lao ພາສາ MISS                      -> no segmenter for Myanmar or Lao: the run stays one token
yor ẹ̀kọ́ HIT, but highlighted as <em>ẹ̀kọ</em>́   -> the final combining acute is split off the token
jpn 研究 MISS in "東京大学で研究しています"
kor 미터이며 HIT (378 / 미터 / 이 / 며)
```

- **Myanmar, Lao, Shan (documented limitation):** charabia has segmenters for Thai, Khmer, CJK and Hebrew, but
  none for Myanmar or Lao (lao 0.13, shn 0.15, mya 0.63). Upstream has no issue about Myanmar or Lao. Searched
  meilisearch/charabia and meilisearch/meilisearch.
- **Japanese kanji-only queries (bug; a documented workaround exists):** query-time language detection labels a
  kanji-only query such as `研究` or `大学` as Chinese. The query is then segmented and normalized as Chinese and
  fails to match documents detected as Japanese:
  ```
  docs: 0="東京大学で研究しています", 1="研究"
  q=研究     auto -> [1]   locales=[jpn] -> [0]   locales=[cmn] -> [1]
  q=大学     auto -> []    locales=[jpn] -> [0]
  ```
  The workaround is the `localizedAttributes` setting or the `locales` search parameter, which are not
  defaults. Related closed issues: https://github.com/meilisearch/meilisearch/issues/4146,
  https://github.com/meilisearch/meilisearch/issues/3565, https://github.com/meilisearch/meilisearch/issues/3769.
- **Arabic-script minority languages (uig, min/ace/bjn Jawi, knc, kas, pbt): genuine bug.** Normalization
  depends on the language detected for each text. For example, the Persian normalizer folds Arabic `ي`/`ى`/`ك`
  to Persian forms. A full document and a one-word query in the same language get detected differently (Arabic
  vs Persian), so the word is normalized two different ways:
  ```
  docs: 0="ئاتا-ئانىلار بالىغا ھامىيلىق قىلالايدۇ.", 1="ھامىيلىق"
  q=ھامىيلىق  auto -> [1]   locales=[ara] -> [1]   locales=[pes] -> [0]
  ```
  No single query setting finds both documents. Uyghur is not a valid `locales` value (`invalid_search_locales`).
  The result is uig 0.66 with 14% zero-hit queries, and min_Arab 0.81. Probably the same root cause:
  https://github.com/meilisearch/charabia/issues/377 (open; Arabic word matching flips depending on the
  neighbouring words).
- **Thai (0.66):** the segmenter's dictionary differs from the gold's substrings, and tone marks or vowels are
  split off. Known issues: https://github.com/meilisearch/charabia/issues/385 and
  https://github.com/meilisearch/charabia/issues/371 (both open).
- **Vietnamese (0.73), Yoruba, Fon:** diacritic folding plus typo tolerance merge distinct tonal words, the
  same effect as `icu_folding`.
- **taq_Tfng (0.74):** FLORES Tamasheq uses `<` inside words. ICU (and the gold) split at `<`, but charabia
  keeps `ⵜ<ⵔⵎⴰⵙ` as one token, so a query for `ⵔⵎⴰⵙ` misses. This comes from a data quirk and is not a
  language-support problem.

## 4. Typesense 30.2: documented limitation (set `locale`), and case-sensitive non-Latin search by default

Probes (`python probe.py typesense`, plus ad-hoc checks):

```
hin/amh/yor: HIT
tha ง่าย, mya ဖတ်, khm ភាសា, lao ພາສາ, jpn 研究, zho 北京: MISS   no segmentation without a locale
kor 미터이며 in "378미터이며": MISS                               digits+Hangul form one token
tur i̇kinci vs İkinci: HIT only through typo tolerance (MISS with num_typos=0)
Cyrillic/Greek: "дтп" vs "ДТП" MISS; "массовое" vs "Массовое" HIT only through a 1-typo match; "αθηνα" vs "ΑΘΗΝΑ" MISS
Latin: "ecole" vs "ÉCOLE" HIT                                    lowercase + ASCII folding for Latin only
Maltese "elk" in "l-elk": MISS (the token becomes "lelk"); Tibetan "རློམ" in "...་དང་རློམ་སེམས་...": MISS
```

- Without `locale`, a field gets Typesense's own tokenizer. It splits on spaces and drops other "special
  characters" by joining the pieces instead of splitting there. It lowercases only Latin. Consequences:
  - No segmentation at all for CJK, Thai, Lao, Khmer or Myanmar. Prefix search rescues a few queries that
    start a chunk.
  - **Tibetan and Dzongkha (bod 0.08, dzo 0.26):** the tsheg `་` is dropped and the syllables are glued into one
    token per space-delimited phrase.
  - **Hyphen and apostrophe joining:** in Maltese `l-elk` → `lelk` (mlt 0.85), and similar for arb_Latn and gla.
  - **Case-sensitive Cyrillic, Greek and Armenian:** upper-case words match only when typo tolerance covers
    the case difference (two edits at most). This explains rus/kaz/bel/mkd/tat ≈ 0.93.
- Setting any `locale` on the field (`ru`, `el` and `bo` all tested) switches to the ICU tokenizer and fixes
  lowercasing and Tibetan. `дтп`, `αθηνα` and `རློམ` all HIT. Upstream: https://github.com/typesense/typesense/issues/438
  ("Case sensitive when searching in Cyrillic", closed with "set a locale"),
  https://github.com/typesense/typesense/issues/228 (open, "writing systems without spaces"),
  https://github.com/typesense/typesense/issues/297 (open, Thai), https://github.com/typesense/typesense/issues/2085
  (open, Chinese). These count as documented limitations, but the default is silently case-sensitive for
  every non-Latin cased script.

## 5. PostgreSQL 18.7: documented limitation

`default_text_search_config` = **`pg_catalog.english`**. initdb sets it from the image's `en_US.utf8` locale.

```
to_tsvector('english','हिन्दी किताबें पढ़ना')  = 'किताबें':2 'पढ़ना':3 'हिन्दी':1      ok
to_tsvector('english','ภาษาไทยง่ายนิดเดียว')  = 'ภาษาไทยง่ายนิดเดียว':1                 1 token (Lao, Khmer, Myanmar too)
to_tsvector('english','東京大学で研究')        = '東京大学で研究':1                     1 token (simple config too)
to_tsvector('english','አማርኛ ቋንቋ።')         = 'ቋንቋ':2 'አማርኛ':1                       ok
to_tsvector('english','Ọmọ ilé ẹ̀kọ́ wọ̀nyí')   = 'ilé':2 'wọ̀nyí':4 'ẹ̀kọ́':3 'ọmọ':1        ok
ts_debug('simple','높이는 330미터이며')        -> word 높이는 | numword 330미터이며
to_tsvector('simple','İkinci') = 'ikinci';  plainto_tsquery('simple','i̇kinci') = 'i̇kinci'
```

- The default parser splits only on spaces and punctuation, so unspaced scripts (including CJK) stay as one
  word. The Postgres docs say text search needs a dedicated parser extension for these languages (pg_bigm,
  pgroonga, zhparser).
- The `english` default stems and drops English stopwords in **every** language. English loses `above`,
  `yourself` and `starts` (eng 0.97). Creole and pidgin texts lose `and`, `we` and `to` (hat 0.98).
  `simple` avoids this (eng 1.00).
- Upstream: Postgres does not use GitHub issues (pgsql-bugs mailing list). This is documented behaviour, not
  a bug.

## 6. MySQL 8.4.13 InnoDB FULLTEXT: one genuine bug plus documented limits

Defaults: `innodb_ft_min_token_size=3`, `innodb_ft_max_token_size=84`, `ngram_token_size=2`,
`innodb_ft_enable_stopword=ON` (36-word built-in English list), utf8mb4 / `utf8mb4_0900_ai_ci`.
Tokens from `INFORMATION_SCHEMA.INNODB_FT_INDEX_CACHE` for a seven-row table:

```
ẹ̀kọ́ | ilé | ọmọ | wọ̀nyí | किताबें | पढ़ना | हिन्दी | ภาษาไทยง่าย | ቋንቋ | አማርኛ | 我们在北京大学学习 | 아이는
```

- **Ol Chiki (sat_Olck 0.00, 100% zero hits): genuine bug.** The row `ᱥᱟᱱᱛᱟᱲᱤ ᱯᱟᱹᱨᱥᱤ ᱫᱚ ᱵᱷᱟᱨᱚᱛ` produces **no
  tokens at all**. The built-in parser's word-character test (ctype letter/number) treats Ol Chiki letters
  (U+1C5A–U+1C7D, Unicode 5.1, category Lo) as separators. With `WITH PARSER ngram`, the same data scores 0.665.
  Upstream: MySQL tracks bugs on bugs.mysql.com, not GitHub. A web search found no existing report about Ol
  Chiki. The closest is the generic https://bugs.mysql.com/bug.php?id=4158 ("Fulltext Index doesn't work for
  asian languages").
- **min_token_size=3 (documented):** two-character words are never indexed. Korean (`시에`, `갔다`) gets kor
  0.76 with 24% zero hits. Amharic and Tigrinya (`ነው`) score 0.94–0.95, and Tibetan, Sinhala and Urdu also
  lose short words.
- **Unspaced scripts (documented):** one token per space-delimited run, as in Postgres. The documented CJK
  option is the ngram parser.
- **Accent-insensitive collation:** `0900_ai_ci` makes `eko` match `ẹ̀kọ́`, which merges tonal words (vie 0.76).
- **mysql-ngram:** CJK recovers fully (zho/yue 1.00, jpn 0.98, kor 0.99) and SA scripts reach about 0.6–0.78.
  But natural-language mode ORs every bigram of the query, so Latin-script languages collapse (0.11–0.25,
  eng 0.43). The parser fits CJK-only columns, not mixed or alphabetic text.

## Task-data note (applies to all engines)

7 queries contain `i` + U+0307 (`i̇kinci`, `i̇ngilizce`, …): 3 in tur, 2 in azj, 1 each in cym and crh. The
queries were lower-cased with full Unicode casing (`İ` → `i̇`), while engines lower-case `İ` to plain `i`.
Exact-token engines (ES standard, Postgres) miss these queries. ICU folding and typo-tolerant engines recover
them.
