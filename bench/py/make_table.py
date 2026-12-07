"""Build the results table for MECHANISMS.md from results/runs/<engine>/ for our engines."""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, HERE)
from engines import ENGINES  # noqa: E402

LANGS = ["eng_Latn", "vie_Latn", "hin_Deva", "tam_Taml", "bod_Tibt", "arb_Arab", "tha_Thai", "mya_Mymr",
         "khm_Khmr", "zho_Hans", "jpn_Jpan", "fra_Latn"]
Q = {}


def stats(eng, code):
    p = os.path.join(ROOT, "results", "runs", eng, code + ".json")
    if not os.path.exists(p):
        return None
    if code not in Q:
        Q[code] = json.load(open(os.path.join(ROOT, "data", "tasks", code + ".json")))["queries"]
    T = json.load(open(p))["top10"]
    r = sum(len(set(t) & set(q["rel"])) / len(q["rel"]) for q, t in zip(Q[code], T)) / len(T)
    return r, sum(not t for t in T) / len(T)


codes = sorted(f[:-5] for f in os.listdir(os.path.join(ROOT, "data", "tasks")))
print("| engine | mean | min | zero-hit | " + " | ".join(c.split("_")[0] for c in LANGS) + " |")
print("|---" * (4 + len(LANGS)) + "|")
for e in ENGINES:
    allr = [stats(e, c) for c in codes]
    if any(x is None for x in allr):
        print(f"| {e} | (incomplete) |")
        continue
    rs = [x[0] for x in allr]
    zs = [x[1] for x in allr]
    cells = [f"{stats(e, c)[0]:.3f}" for c in LANGS]
    print(f"| `{e}` | {sum(rs)/len(rs):.3f} | {min(rs):.3f} | {sum(zs)/len(zs):.3f} | " + " | ".join(cells) + " |")
