# lunr-default

Runner: bench/js/run.mjs (`nice -n 19 taskset -c 6 node run.mjs lunr-default`). Node v22.23.4, ICU 78.3, Unicode 17.0.

- lunr 2.3.9
- Quick-start setup: `lunr(function(){ this.ref("id"); this.field("text"); docs.forEach(d => this.add(d)) })`; default pipeline (trimmer, stopWordFilter, stemmer [English Porter]); default searchPipeline (stemmer); default tokenizer (split on /[\s\-]+/, lowercase).
- Query: `idx.search(q)` with q verbatim (lunr query-string syntax); top 10 refs.
- lunr-languages (v1.24.0, checked, not benchmarked): `lunr.multi` / `lunr.multiLanguage(...)` only chains the pipelines of explicitly named languages (every token is stemmed by every listed stemmer); there is no generic/Unicode-wide option. Per-language plugins exist for 30 languages, covering these FLORES codes: arb_Arab, dan_Latn, deu_Latn, ell_Grek, fin_Latn, fra_Latn, heb_Hebr, hin_Deva, hun_Latn, hye_Armn, ita_Latn, jpn_Jpan, kan_Knda, kor_Hang, nld_Latn, nob_Latn, pes_Arab, pol_Latn, por_Latn, ron_Latn, rus_Cyrl, san_Deva, spa_Latn, swe_Latn, tam_Taml, tel_Telu, tha_Thai, tur_Latn, vie_Latn, zho_Hans, zho_Hant (31 codes) + eng_Latn in lunr core = 32 of 204. Arguably also usable (same language, no dedicated plugin): Arabic varieties acm/acq/aeb/ajp/apc/ars/ary/arz_Arab, Dari prs_Arab (fa), Nynorsk nno_Latn (no). The remaining ~160 languages have no lunr-languages plugin.

Doc id = array index. Queries passed verbatim; errors or empty results => []. Query errors in last run: 0.
Last run: 2026-12-07T06:13:20.517Z (204 languages, 399.7 s).
