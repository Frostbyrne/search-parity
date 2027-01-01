#!/usr/bin/env bash
# Copy the Search Parity results into site/data/ for the static site.
# Usage: site/sync.sh            (run from anywhere; regenerate metrics first with
#                                  `python3 tools/evaluate.py` from the repo root)
set -euo pipefail
SITE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SITE/.." && pwd)"
DATA="$SITE/data"
LANGS_SRC="${LANGS_SRC:-$HOME/smstax/results/summary.json}"
mkdir -p "$DATA"

# 1. metrics (engine -> lang -> {recall10, zero}); engines with no results are dropped
python3 -I - "$ROOT/results/metrics.json" "$DATA/metrics.json" <<'PY'
import json, sys
m = json.load(open(sys.argv[1], encoding="utf-8"))
out = {e: {k: {"recall10": round(v["recall10"], 5), "zero": round(v.get("zero", 0), 5)}
           for k, v in sorted(d.items())} for e, d in sorted(m.items()) if len(d) >= 204}  # partial-coverage engines are in the README only
json.dump(out, open(sys.argv[2], "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(f"metrics: {len(out)} engines with results")
PY

# 2. languages: code/name/script/speakers subset
if [[ -f "$LANGS_SRC" ]]; then
python3 -I - "$LANGS_SRC" "$DATA/langs.json" <<'PY'
import json, sys
s = json.load(open(sys.argv[1], encoding="utf-8"))
out = [{k: x.get(k) for k in ("code", "name", "script", "speakers")} for x in s]
out.sort(key=lambda x: x["code"])
json.dump(out, open(sys.argv[2], "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(f"langs: {len(out)}")
PY
else
  echo "warning: $LANGS_SRC missing; keeping existing data/langs.json" >&2
fi

# 3. regex word-integrity table
if [[ -f "$ROOT/bench/regex/results.tsv" ]]; then
  cp "$ROOT/bench/regex/results.tsv" "$DATA/regex.tsv"
  echo "regex: $(wc -l < "$DATA/regex.tsv") rows"
fi

# 4. mechanism write-ups -> HTML fragments (missing files are skipped; stale fragments removed)
MANIFEST=()
for part in js py server; do
  src="$ROOT/bench/$part/MECHANISMS.md"
  dst="$DATA/mech-$part.html"
  if [[ -f "$src" ]]; then
    # drop unfilled template placeholders such as __RESULTS__ or RESULTS_TABLE
    grep -Ev '^[[:space:]]*(__[A-Z_]+__|[A-Z]+_TABLE)[[:space:]]*$' "$src" \
      | pandoc -f gfm -t html5 --shift-heading-level-by=1 --id-prefix="mech-$part-" -o "$dst"
    MANIFEST+=("\"$part\"")
    echo "mechanisms: $part"
  else
    rm -f "$dst"
  fi
done
(IFS=,; echo "{\"mechanisms\":[${MANIFEST[*]}],\"synced\":\"$(date -u +%Y-%m-%dT%H:%MZ)\"}") > "$DATA/manifest.json"

# 5. the fix tokenizer, shown verbatim in "How to fix it"
if [[ -f "$ROOT/bench/js/fix/tokenize.js" ]]; then
  cp "$ROOT/bench/js/fix/tokenize.js" "$DATA/tokenize.js.txt"
fi
echo "done -> $DATA"
