# Outreach log

| Date | Item | URL | Status |
|---|---|---|---|
| 2026-12-07 | PCRE2: UCP `\w` omits Mc/Me/ZWJ, unlike Perl (contradicts ChangeLog 10.43 #32). Minimal pcre2test repro and impact data. New issue; no existing report found. | https://github.com/PCRE2Project/pcre2/issues/1145 | filed |
| 2026-12-07 | CPython `re` `\w` vs UTS#18 (open since 2011). Added measured impact across 204 languages as a comment on the existing issue (not a duplicate). | https://github.com/python/cpython/issues/56940#issuecomment-7473239965 | commented |
| 2026-12-07 | FlexSearch 0.8: default Encoder splits at `\p{M}` (after NFKD), so Indic words fragment and 85.5% of Hindi hits are irrelevant. New issue; none existing. | https://github.com/nextapps-de/flexsearch/issues/559 | filed |
| 2026-12-07 | Orama 3.1: `indian`/`nepali`/`tamil`/`serbian`/`sanskrit` and default `english` splitters drop vowel signs and non-ASCII letters. New issue (Arabic part already in #1043). | https://github.com/oramasearch/orama/issues/1061 | filed |
| 2026-12-07 | lunr: impact data (0.00 recall for all 77 non-Latin languages) added to the existing open trimmer-asymmetry issue. | https://github.com/olivernn/lunr.js/issues/532#issuecomment-7474107189 | commented |
