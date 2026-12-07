"""Query-side tokenizer diagnostics: for each tokenizer, the share of the 40,800
queries (all 204 languages) that do not survive as exactly one token, i.e. are split,
emptied or altered. Also lists the languages hit hardest."""
import collections
import glob
import json
import os
import re
import unicodedata

import regex

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
SK = re.compile(r"(?u)\b\w\w+\b")
WH = re.compile(r"\w+(\.?\w+)*")
FIX = regex.compile(r"[\p{L}\p{M}\p{N}\p{Pc}‌‍]+")

toks = {
    "re_w": lambda q: re.findall(r"\w+", q.lower()),
    "sklearn": lambda q: SK.findall(q.lower()),
    "fix": lambda q: FIX.findall(unicodedata.normalize("NFC", q).casefold()),
}
tot = collections.Counter()
per = collections.defaultdict(collections.Counter)
nq = 0
for f in sorted(glob.glob(os.path.join(ROOT, "data", "tasks", "*.json"))):
    t = json.load(open(f, encoding="utf-8"))
    for q in t["queries"]:
        s = q["q"]
        nq += 1
        per[t["code"]]["n"] += 1
        has_m = any(unicodedata.category(c).startswith("M") for c in s)
        tot["has_mark"] += has_m
        for name, fn in toks.items():
            r = fn(s)
            if r == []:
                tot[name + "_empty"] += 1
                per[t["code"]][name + "_empty"] += 1
            elif len(r) > 1:
                tot[name + "_split"] += 1
                per[t["code"]][name + "_split"] += 1
        if len(s) == 1:
            tot["len1"] += 1
        if len(s) < 3:
            tot["len_lt3"] += 1
            per[t["code"]]["len_lt3"] += 1
        if "'" in s or "’" in s:
            tot["apostrophe"] += 1
print(f"queries={nq}")
for k, v in sorted(tot.items()):
    print(f"  {k:16} {v:6d} ({v/nq:.1%})")
for k in ["re_w_split", "sklearn_empty", "len_lt3"]:
    worst = sorted(per, key=lambda c: -per[c][k])[:10]
    print(k, [(c, per[c][k]) for c in worst])
