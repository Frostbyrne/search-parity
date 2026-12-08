# yellowmist-seg

FIX variant. Word segmentation with [YellowMIST](https://pypi.org/project/yellowmist/) 0.1.27
(`yellowmist.segment`, model `olaverse/YellowMIST-Segment-1.0-SEA`, revision pinned by the package
manifest, ONNX Runtime 1.32.0 on CPU, `precision="auto"`), with a plain inverted index on top.
Apache-2.0. Only meaningful for unspaced South-East Asian scripts; run on `tha_Thai`, `lao_Laoo`,
`khm_Khmr` and `mya_Mymr`.

Tokenizer (same for docs and queries): `yellowmist.segment(text, lang)`, then each segment goes through
the bench's fix tokenizer (NFC, `casefold()`, runs of `\p{L}\p{M}\p{N}\p{Pc}` + ZWNJ/ZWJ). That
drops punctuation such as `။`. `segment()` removes spaces before segmenting Lao, Khmer and Myanmar text
(that is how the model was trained), while Thai keeps its spaces as word breaks.

Language: `build()` does not get the task code, so the adapter picks the model language from the
majority script of the docs. Any other script falls back to the fix tokenizer alone.

Retrieval:
1. Exact words: AND over the inverted index, so a doc must contain every token of the segmented
   query. Matches are ranked by `rank_bm25` 0.2.2 `BM25Okapi` (default k1=1.5, b=0.75), ties by doc id.
2. Fallback, only when step 1 finds nothing: docs with an indexed word that contains the query string
   (NFC + casefold), in doc id order. YellowMIST's word boundaries can be coarser than ICU's
   (e.g. ภาษาไทย is one word), so an ICU-sized query can be part of one bigger word. Without this step,
   recall@10 is tha 0.500, lao 0.652, khm 0.743, mya 0.613.

No result either way gives `[]`. One fresh index per language, doc id = array index, each query
string passed verbatim.

Shan (`shn_Mymr`) is not included: YellowMIST has no Shan model, and segmenting Shan with the Burmese
model gave recall@10 0.114 (exact words only).

Harness: `bench/py/run.py` (adapter in `bench/py/yellowmist_seg.py`, registered in `engines.py`),
CPython 3.11.10, run as
`nice -n 19 taskset -c 0,1 .venv/bin/python run.py yellowmist-seg --langs tha_Thai,lao_Laoo,khm_Khmr,mya_Mymr`.
