# Search Parity

**Does search work in your language?** This project measures how well widely used search libraries, databases and regex engines handle the same content in **204 languages** (FLORES-200 parallel corpus), and publishes fixes.

Status: work in progress. Results are being added engine by engine.

## Regex `\w`: word integrity across 204 languages

For each language we take real word tokens (ICU UAX #29 segmentation of FLORES-200 devtest) and check whether `^\w+$` matches the whole word. Full table: [`bench/regex/results.tsv`](bench/regex/results.tsv).

| Engine | Hindi | Bengali | Tamil | Burmese | Thai | Languages < 90% |
|---|---|---|---|---|---|---|
| Perl `\w`, Python `regex`, Ruby `[[:word:]]`, Java `UNICODE_CHARACTER_CLASS`, `[\p{L}\p{M}\p{N}_]` | 100% | 100% | 100% | 100% | 100% | 0 |
| PCRE2 UCP `\w` (PHP `/u`, `grep -P`) | 42% | 15% | 12% | 50% | 100% | 24 |
| Python `re` `\w`, and the common idiom `[\p{L}\p{N}_]` (JS/Go/Java/PHP) | 12% | 8% | 4% | 8% | 39% | 32 |
| JS `\w`, Go `\w`, Java `\w`, Ruby `\w` (ASCII-only by design) | 2% | 2% | 3% | 1% | 3% | 147 |

**Fix:** use `[\p{L}\p{M}\p{N}\p{Pc}‌‍]` (or your engine's UTS #18 option). Never use `[\p{L}\p{N}]`: it drops combining vowel signs.

Upstream: [PCRE2Project/pcre2#1145](https://github.com/PCRE2Project/pcre2/issues/1145).

Data: FLORES-200 (CC BY-SA 4.0, NLLB Team). Code: MIT.
