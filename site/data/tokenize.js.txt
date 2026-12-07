// Search Parity "concrete open fix": a tiny, dependency-free, script-agnostic tokenizer.
//
// (a) tokenizeUnicode  — ICU-independent baseline. NFC, lowercase, then maximal runs of
//     letters, combining marks, numbers, connector punctuation, ZWNJ (U+200C) and ZWJ (U+200D).
//     Keeping \p{M} inside tokens is what makes Indic/Southeast-Asian abugidas survive; keeping
//     ZWNJ/ZWJ preserves Persian, Kurdish and Indic orthographic joiners.
// (b) tokenizeSegmenter — NFC, lowercase, Intl.Segmenter word segments with isWordLike.
//     Adds dictionary-based segmentation for Thai, Lao, Khmer, Burmese and CJK.
//     CAVEAT: the benchmark's gold queries were derived with Intl.Segmenter, so this variant
//     has a circularity advantage; always report (a) alongside it.

const WORD_RUN = /[\p{L}\p{M}\p{N}\p{Pc}‌‍]+/gu;

export function tokenizeUnicode(text) {
  return String(text).normalize('NFC').toLowerCase().match(WORD_RUN) || [];
}

let segmenter = null;
export function tokenizeSegmenter(text) {
  segmenter ??= new Intl.Segmenter(undefined, { granularity: 'word' });
  const out = [];
  for (const s of segmenter.segment(String(text).normalize('NFC').toLowerCase())) {
    if (s.isWordLike) out.push(s.segment);
  }
  return out;
}

export default { tokenizeUnicode, tokenizeSegmenter };
