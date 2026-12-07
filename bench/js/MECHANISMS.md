# Why the default JS search libraries fail: mechanisms

Search Parity, JavaScript client-side / static-site libraries. Versions tested (npm latest on 2026-12-06):
lunr 2.3.9, minisearch 7.2.0, flexsearch 0.8.212, @orama/orama 3.1.18, fuse.js 7.5.0, pagefind 1.6.0
(lunr-languages 1.24.0 inspected only). Node v22.23.4 (ICU and Unicode versions are recorded in each CONFIG.md).

Repro scripts:
- `mechanisms/probe.mjs`: minimal repros for every claim below. Run with `nice -n 19 taskset -c 6 node mechanisms/probe.mjs`.
- `mechanisms/survival.mjs` → `mechanisms/survival.tsv`: analyzer-level measurement over all 204 tasks. No ranking is involved. For each gold query word it records whether the default analyzer keeps the word as one term that also appears among the analyzed terms of a relevant document (`match`), breaks it into pieces (`frag`), or deletes it (`empty`).

Classification key:
- **BUG**: the behavior contradicts the library's own stated intent or its other code paths.
- **LIMITATION**: documented, or acknowledged by the maintainers as by design.

## Results at a glance (recall@10, `tools/evaluate.py` as of 2026-12-07)

The evaluator scores Thai, Lao, Khmer, Myanmar, Han and Japanese with **substring** gold (relevant = every document containing the query string). This removes most of the Intl.Segmenter circularity from the `-seg` variants.

| group (n langs) | lunr-default | minisearch-default | flexsearch-default | orama-default | pagefind-default | *-fix (a) | *-fix-seg (b) |
|---|---|---|---|---|---|---|---|
| Latin (127) | 0.920 | 1.000 | 0.992 | 0.876 | 0.990 | 1.000 | 1.000 |
| other spaced non-Latin (68) | **0.000** | 0.993 | 0.864 | **0.000** | 0.966 | 1.000 | 1.000 |
| unspaced Thai/Lao/Khmer/Myanmar/CJK (9) | 0.000 | 0.036 | 0.134 | 0.000 | 0.541 | 0.050 | 0.882 |

- lunr-fix, minisearch-fix and flexsearch-fix produce identical recall to each other, as do the three -seg variants: once the tokenizer is fixed, the libraries' ranking makes no difference on this task.
- Fix (a) fully repairs every spaced script, including all Indic scripts, Tibetan, Arabic and Ethiopic. It cannot help scripts written without spaces.
- Fix (b) adds the unspaced scripts. Under substring gold it reaches 0.82 on Thai rather than 1.0, because ICU's dictionary segmentation does not split every substring occurrence out as a word.
- fuse-default has a mean of 0.364 (197 of 204 languages below 0.5); see section 5. Its one strong result is CJK (zho_Hans 0.89): Han sentences are short in characters, so most matches fall within Fuse's roughly 60-character window.


## 1. lunr 2.3.9: the ASCII-only `\W` trimmer, applied asymmetrically

Default index pipeline: `trimmer → stopWordFilter → stemmer`. Default search pipeline: `stemmer` only.
`lunr.trimmer` runs `s.replace(/^\W+/, '').replace(/\W+$/, '')`. Without the `u` flag, `\W` means "not `[A-Za-z0-9_]`".
The step that breaks words is therefore the trimmer, and only on the indexing side:

| token | after tokenizer | after trimmer (index side) | query side (no trimmer) |
|---|---|---|---|
| `कितने` (Hindi) | `कितने` | `""` | `कितने` |
| `Привет` | `привет` | `""` | `привет` |
| `مرحبا` | `مرحبا` | `""` | `مرحبا` |
| `สวัสดีครับ` | `สวัสดีครับ` | `""` | `สวัสดีครับ` |
| `café` | `café` | `caf` | `café` |
| `élan` | `élan` | `lan` | `élan` |
| `naïve` | `naïve` | `naïve` (an interior non-ASCII letter survives) | `naïve` |

```js
const lunr = require('lunr'); // 2.3.9
const idx = lunr(function () { this.ref('id'); this.field('text');
  ['मधुमेह के रोगी', 'un café noir', 'Привет мир'].forEach((text, id) => this.add({ id, text })); });
idx.search('मधुमेह');            // []   (the indexed term is "")
idx.search('café');             // []   (indexed "caf", queried "café")
idx.search('caf');              // [ '1' ]
Object.keys(idx.invertedIndex); // [ '', 'un', 'caf', 'noir', 'mean', 'word' ] (the whole Hindi and Russian docs collapse to "")
```

Effect at scale: in survival.tsv, `lunr_match` is 0.000 for every one of the 77 non-Latin-script tasks. All their tokens become the empty string, while the query keeps its letters.
For Latin-script languages it is 0.92 on average. The misses are words that begin or end with a non-ASCII letter (é, ñ, ā, ə, ŋ, ...) plus English stop words.
lunr's tokenizer also splits only on `/[\s\-]+/`, so Thai, Lao, Khmer, Burmese and CJK would become one huge token even without the trimmer.

Assessment:
- **Trimmer: acknowledged LIMITATION, arguably a BUG.** The maintainer explained in olivernn/lunr.js#275 (Arabic/Chinese, closed) that the trimmer "uses a regex to find non word characters that unfortunately does not play nicely with non-latin languages", and directed users to lunr-languages: https://github.com/olivernn/lunr.js/issues/275
- **Index/query asymmetry: open BUG report.** The trimmer runs at index time but not in the search pipeline, so `café`, `élan` and every non-Latin word can never match: https://github.com/olivernn/lunr.js/issues/532 (open). Accent questions: https://github.com/olivernn/lunr.js/issues/269
- **Stop words and stemmer: documented, English-only.** Example: `among` is a stop word and returns []. `parts` is stemmed to `part`, which then ranks other docs above the relevant one. This is why lunr-default gets less than 1.0 on eng_Latn.
- **lunr-languages: no generic option.** `lunr.multiLanguage('en','ru',...)` only chains the pipelines of named languages, and there is no Unicode-generic mode. Its plugins cover 32 of the 204 FLORES codes; see `results/runs/lunr-default/CONFIG.md`.

## 2. MiniSearch 7.2.0: no word segmentation, otherwise Unicode-correct

Default `tokenize = s.split(/[\n\r\p{Z}\p{P}]+/u)` and `processTerm = toLowerCase`. Combining marks stay inside tokens, so every space-delimited script works: survival `match` is 1.00 for Devanagari, Arabic, Cyrillic, Ethiopic, Tamil and others.
There are two failure mechanisms:
1. **Scripts written without spaces** (Thai, Lao, Khmer, Burmese, Chinese, Japanese; Tibetan uses the tsheg). A whole clause becomes one token, so a word query never equals an indexed term. Survival `match` is 0.03 to 0.06, and that small fraction is single-word clauses.
   ```js
   const ms = new MiniSearch({ fields: ['text'] });
   ms.addAll([{ id: 0, text: 'ฉันชอบกินข้าวผัด' }, { id: 1, text: '我喜欢吃炒饭' }]);
   ms.search('ข้าว'); // []      MiniSearch.getDefault('tokenize')('ฉันชอบกินข้าวผัด') → ['ฉันชอบกินข้าวผัด']
   ms.search('炒饭'); // []
   ```
2. **Symbols (`\p{S}`) are not separators.** In taq_Tfng (Tamasheq, Tifinagh), the FLORES text uses `<` (U+003C) as an apostrophe-like joiner. `ⵜ<ⵔⵎⴰⵙ` therefore stays one token and the query `ⵔⵎⴰⵙ` misses it (survival 0.54 against 1.00 for the fix tokenizer). This is minor and corpus-specific.

Assessment: **LIMITATION.** The README documents `tokenize` as the extension point. The maintainer's position in lucaong/minisearch#201 (open) is that "MiniSearch should be able to work with any language... it might be necessary to tweak some options". Community comments in that issue suggest Intl.Segmenter or jieba: https://github.com/lucaong/minisearch/issues/201

## 3. FlexSearch 0.8.212: the default Encoder splits words at combining marks

`new Index()` uses `encoder = Charset.Default` (= `Charset.Normalize` = `new Encoder({})`). Its pipeline (src/encoder.js) has three steps that matter:
1. `normalize: true` → `str.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()`
2. `split` defaults to `/[^\p{L}\p{N}]+/u`, so **every `\p{M}` character is a word separator**.
3. `dedupe: true` collapses repeated characters.

NFKD makes this worse: it decomposes precomposed nukta letters (क़ ख़ ग़ ज़ ड़ ढ़ फ़ य़) into base + U+093C, and then the nukta becomes a separator too. Only Latin combining diacritics (U+0300–U+036F) are stripped; every other script's marks become split points.

```js
import { Index, Encoder } from 'flexsearch'; // 0.8.212
new Encoder().encode('कितने');   // ['क','तन']      (vowel signs ि and े are \p{M})
new Encoder().encode('मधुमेह');  // ['मध','म','ह']
new Encoder().encode('बाज़ार');   // ['ब','ज','र']   (NFKD splits off the nukta, then ा and ़ separate)
new Encoder().encode('தமிழ்');   // ['தம','ழ']
new Encoder().encode('می‌خواهم'); // ['می','خواهم'] (ZWNJ U+200C is \p{Cf}, so Persian words split)
```

A query is encoded the same way and its fragments are intersected (AND). Recall is therefore not zero, but each word becomes a bag of one- and two-letter fragments, and precision and ranking collapse.
Real example from hin_Deva: the query `पालतू` ("pet") becomes `['प','लत']`. The top hit is doc 822, which has no form of the word, only `प्रभावशीलता` → `प|रभ|वश|लत`.
Across the hin_Deva run, **85.5 % of returned documents do not contain the query word at all**. survival.tsv: `flexsearch_frag` = 0.90 (Devanagari), 0.94 (Bengali), 0.96–0.98 (Kannada, Malayalam, Tamil, Telugu), 0.78 (Tibetan), 0.91 (Burmese), 0.15 (Arabic script: harakat and ZWNJ). Scripts without combining marks (Cyrillic, Greek, Hebrew, Ethiopic, Georgian, Armenian, Hangul) are unaffected.
There is a second, Latin-side effect: NFKD plus stripping U+0300–U+036F folds Vietnamese tone and vowel diacritics, so `ma má mà mả mã mạ` all become `ma` and `tiếng` becomes `tieng`. Combined with `dedupe`, this merges many distinct Vietnamese syllables into one term. vie_Latn recall falls to 0.78, against 1.00 for minisearch-default and the fix. That folding is a documented choice (LIMITATION), but it is costly for tonal Latin orthographies.
It also does no segmentation for Thai, Lao, Khmer or CJK. The built-in `Charset.CJK` preset is opt-in and splits into characters.

Assessment: **BUG.** The default split class omits `\p{M}`. The source keeps a commented-out alternative right beside it, `// /[\p{Z}\p{S}\p{P}\p{C}]+/u`, which would keep marks inside words. Leaving out marks breaks the basic orthography of the largest non-Latin script group, which contradicts the README's "Universal Charset" framing of `Charset.Default`.
No existing report found: `gh issue list -R nextapps-de/flexsearch --search` for hindi, devanagari, indic, combining, marks, NFKD, tamil and bengali turned up nothing relevant. Older Persian/Arabic questions predate the 0.8 encoder: #112 https://github.com/nextapps-de/flexsearch/issues/112 and #129 https://github.com/nextapps-de/flexsearch/issues/129. It looks reportable.

## 4. Orama 3.1.18: a per-language ASCII-range splitter, and the default language is English

`create({schema:{text:'string'}})` uses `createTokenizer()`, which sets `language: 'english'`. Tokenizing is `input.toLowerCase().split(SPLITTERS.english)`, where
`SPLITTERS.english = /[^A-Za-zàèéìòóù0-9_'-]+/gim`. **Every letter outside that whitelist is a separator.** Non-Latin text yields no tokens, and Latin letters outside the list cut words in two:

```js
import { tokenizer } from '@orama/orama/components';
const t = tokenizer.createTokenizer();
t.tokenize('कितने');  // []
t.tokenize('Привет'); // []
t.tokenize('für');    // ['f','r']
t.tokenize('straße'); // ['stra','e']
t.tokenize('tiếng');  // ['ti','ng']
t.tokenize('naïve');  // ['na','ve']
t.tokenize('año');    // ['a','o']
```

In the benchmark, a non-Latin query tokenizes to nothing and returns 0 hits (zero-hit rate 1.0). survival.tsv: `orama_empty` = 1.00 for all non-Latin tasks, and `orama_frag` = 0.14 on average for Latin-script tasks (0.35–0.67 for Nuer, Azerbaijani, Latvian, Kikuyu, Turkish, Czech, Icelandic, Vietnamese and Yoruba).

The language-specific splitters you get after configuring the "right" language are broken in the same way:
- `indian`/`nepali`: `/[^a-z0-9अ-ह]+/`. `अ-ह` is U+0905–U+0939 and excludes every matra, virama, anusvara and nukta: `'कितने मधुमेह'` → `['क','तन','मध','म','ह']`. Hindi and Nepali still fragment.
- `tamil`: `/[^a-z0-9அ-ஹ]+/` excludes the vowel signs: `'தமிழ்'` → `['தம','ழ']`.
- `arabic`: `/[^a-z0-9أ-ي]+/` excludes آ, ء, harakat and the Persian/Urdu letters پ چ ژ ک گ ی: `'مُحَمَّد'` → `['م','ح','د']`, `'پرچم گربه'` → `['ر','م','ربه']`.
- `serbian`: `/[^a-z0-9čćžšđČĆŽŠĐ]+/` is Latin only, so Serbian Cyrillic (srp_Cyrl, the FLORES script) yields nothing.
- `sanskrit`: an IAST-Latin whitelist only, so Devanagari Sanskrit yields nothing.

Assessment: **BUG.** These are hand-written code-point ranges for languages the library advertises as supported.
- The Arabic/Persian part is already reported and open: https://github.com/oramasearch/orama/issues/1043
- Related, closed: https://github.com/oramasearch/orama/issues/510 (Danish æøå), https://github.com/oramasearch/orama/issues/1032 (language-support drift tracking), https://github.com/oramasearch/orama/issues/162 (Tamil support, closed "rewarded", yet the shipped Tamil splitter still drops vowel signs).
- No report found for the Hindi/Nepali (`indian`), Tamil, Serbian-Cyrillic or Sanskrit splitters (searched hindi, nepali, indian, devanagari, matra, tamil).
- The default-English behavior for non-Latin text is a design choice (LIMITATION), but its `english` splitter also breaks ü, ß, ñ, ï and ế. That damages German, Spanish and Vietnamese under defaults, which is closer to a bug.

## 5. Fuse.js 7.5.0: location-anchored fuzzy matching (script-neutral)

Fuse performs Bitap approximate matching of the whole query against the whole field string. There is no tokenization. Defaults: `location: 0, distance: 100, threshold: 0.6, ignoreLocation: false`.
The score adds a proximity penalty of `|matchPos − location| / distance`, so with the defaults a match more than about 60 characters from the start of the string cannot pass the threshold. That is the documented "Scoring theory" (https://www.fusejs.io/concepts/scoring-theory.html).

```js
const pad = 'x '.repeat(60);
new Fuse([{text:'meaning at the start'}, {text: pad+'meaning far away'}, {text:'x '.repeat(20)+'meaning mid'}], {keys:['text']})
  .search('meaning');          // finds doc 0 and doc 2 only; the word at offset 120 is invisible
// with { ignoreLocation: true } the far match is found
```

Measured recall by the character offset of the relevant word (eng_Latn / hin_Deva):

| offset (chars) | 0–24 | 25–49 | 50–74 | 75+ |
|---|---|---|---|---|
| eng | 73/73 | 42/68 | 5/59 | 0/218 |
| hin | 90/90 | 60/72 | 6/43 | 0/120 |

Assessment: **LIMITATION** (documented). Fuse is a fuzzy string matcher, not a word index. The failure is roughly script-independent: sentences are long in every language, and recall falls to about 0.3 even for English. Fuzzy threshold 0.6 also floods the results with near-matches.

## 6. Pagefind 1.6.0: works, with residual segmentation issues

The indexer (Rust) uses `language` (ISO 639-1) to choose stemming and segmentation. Our adapter passes the canonical BCP-47 language subtag.
The search runtime runs in Node after one shim, because Node's `fetch` cannot read `file:` URLs; see `run.mjs`.
Pagefind is the best default in this family: recall 0.990 on Latin and 0.966 on other spaced scripts. It still fails on several scripts:

| code | recall@10 |
|---|---|
| yue_Hant (language `yue`) | 0.062 |
| bod_Tibt (`bo`) | 0.085 |
| khm_Khmr (`km`) | 0.108 |
| shn_Mymr (`shn`) | 0.129 |
| lao_Laoo (`lo`) | 0.164 |
| dzo_Tibt (`dz`) | 0.257 |
| mya_Mymr (`my`) | 0.576 |
| tha_Thai (`th`) | 0.842 |

By contrast zho_Hans, zho_Hant and jpn_Jpan (`zh`/`ja`) work. The pattern fits Pagefind's documented design: specialized segmentation exists only for a fixed set of languages (Chinese, Japanese, and Thai since #728, https://github.com/Pagefind/pagefind/issues/728), and every other language falls back to whitespace/punctuation splitting. Cantonese tagged `yue` therefore does not get the Chinese segmenter, and Tibetan, Khmer, Lao and Burmese get none.
This is inferred from the results and the docs. I did not trace the Rust indexer, so treat the exact cause per language as unconfirmed.
Assessment: **LIMITATION** (segmentation is language-gated). A `yue` → Chinese segmenter mapping would be a cheap fix. No issue found for Khmer, Lao, Burmese or Tibetan (searched khmer, burmese, lao, tibetan).

Related reports:
- Thai phrase search: index-time segmentation and query-time `Intl.Segmenter` segmentation disagree, https://github.com/Pagefind/pagefind/issues/1379 (closed)
- The same class of problem for Japanese, https://github.com/Pagefind/pagefind/issues/1237 (closed)
- Android Chinese segmentation, https://github.com/Pagefind/pagefind/issues/1455 (open)

## Summary of defects

| library | broken step | scripts hit | class | existing report |
|---|---|---|---|---|
| lunr | `trimmer` ASCII `\W`, index side only | all non-Latin; Latin words with non-ASCII first or last letter | acknowledged limitation / asymmetry bug | #275 (closed), #532 (open) |
| lunr | whitespace-only tokenizer | Thai, Lao, Khmer, Burmese, CJK | limitation | #173, #476 |
| MiniSearch | no segmentation | Thai, Lao, Khmer, Burmese, CJK, (Tibetan) | limitation | #201 (open) |
| FlexSearch | default split `[^\p{L}\p{N}]` + NFKD | all abugidas (Indic, Tibetan, Burmese, Khmer, Thai/Lao marks), Arabic harakat, ZWNJ | **bug** | none found |
| Orama | `english` splitter whitelist | all non-Latin; Latin letters outside àèéìòóù | bug (default) | #510 (Danish) |
| Orama | `indian`/`nepali`/`tamil`/`arabic`/`serbian`/`sanskrit` splitters | Hindi, Nepali, Tamil, Arabic/Persian/Urdu, Serbian Cyrillic, Sanskrit | **bug** | Arabic: #1043 (open); others none found |
| Fuse.js | location/distance proximity penalty | all (script-neutral) | documented limitation | — |
