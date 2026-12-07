"""Screen documented one-line unicode61 configs over all 204 languages.
Picks the config used for `sqlite-fts5-unicode61-categories`."""
import glob
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, HERE)
from engines import SqliteFTS  # noqa: E402

VARIANTS = {
    "default": "fts5(text)",
    "rd0": "fts5(text, tokenize='unicode61 remove_diacritics 0')",
    "rd2": "fts5(text, tokenize='unicode61 remove_diacritics 2')",
    "cat_LMNCo": "fts5(text, tokenize=\"unicode61 categories 'L* M* N* Co'\")",
    "cat_LMNCo_rd0": "fts5(text, tokenize=\"unicode61 remove_diacritics 0 categories 'L* M* N* Co'\")",
    "cat_LMNCo_rd2": "fts5(text, tokenize=\"unicode61 remove_diacritics 2 categories 'L* M* N* Co'\")",
    "cat_LMNCoCf": "fts5(text, tokenize=\"unicode61 categories 'L* M* N* Co Cf'\")",
    "cat_LMNCoCf_rd0": "fts5(text, tokenize=\"unicode61 remove_diacritics 0 categories 'L* M* N* Co Cf'\")",
    "cat_LMcNCo": "fts5(text, tokenize=\"unicode61 categories 'L* Mc N* Co'\")",
}

files = sorted(glob.glob(os.path.join(ROOT, "data", "tasks", "*.json")))
res = {v: {} for v in VARIANTS}
for f in files:
    t = json.load(open(f, encoding="utf-8"))
    for v, create in VARIANTS.items():
        e = SqliteFTS(create)
        e.build(t["docs"])
        rec = 0.0
        for q in t["queries"]:
            try:
                r = e.search(q["q"])
            except Exception:
                r = []
            rec += len(set(r) & set(q["rel"])) / len(q["rel"])
        res[v][t["code"]] = rec / len(t["queries"])
base = res["default"]
for v, r in res.items():
    vals = list(r.values())
    better = sum(r[c] > base[c] + 1e-9 for c in r)
    worse = sum(r[c] < base[c] - 1e-9 for c in r)
    print(f"{v:18} mean={sum(vals)/len(vals):.4f} min={min(vals):.3f} "
          f"better={better:3d} worse={worse:3d} eng={r['eng_Latn']:.3f}")
json.dump(res, open(os.path.join(HERE, "screen_categories.json"), "w"), indent=0)
