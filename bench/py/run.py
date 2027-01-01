"""Run Search Parity adapters.

usage: nice -n 19 taskset -c 6 .venv/bin/python run.py ENGINE [ENGINE...] [--langs a,b] [--out DIR]
       ENGINE may be 'all'.
"""
import argparse
import glob
import json
import os
import sys
import time
import traceback
import warnings

warnings.filterwarnings("ignore")
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, HERE)
from engines import ENGINES  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("engines", nargs="+")
    ap.add_argument("--langs", default="")
    ap.add_argument("--out", default=os.path.join(ROOT, "results", "runs"))
    a = ap.parse_args()
    # optional engines need an extra package and a model download; run them by name
    optional = {"yellowmist-seg"}
    names = [e for e in ENGINES if e not in optional] if a.engines == ["all"] else a.engines
    files = sorted(glob.glob(os.path.join(ROOT, "data", "tasks", "*.json")))
    if a.langs:
        want = set(a.langs.split(","))
        files = [f for f in files if os.path.basename(f)[:-5] in want]
    for name in names:
        t0 = time.time()
        odir = os.path.join(a.out, name)
        os.makedirs(odir, exist_ok=True)
        nerr = nzero = nq = 0
        errs = {}
        for f in files:
            task = json.load(open(f, encoding="utf-8"))
            eng = ENGINES[name]()
            eng.build(task["docs"])
            top10 = []
            for qq in task["queries"]:
                try:
                    r = list(eng.search(qq["q"]))[:10]
                except Exception as e:  # query error => []
                    r = []
                    nerr += 1
                    k = type(e).__name__ + ": " + str(e).splitlines()[0][:80] if str(e) else type(e).__name__
                    errs.setdefault(k, []).append(f"{task['code']}:{qq['q']}")
                nq += 1
                nzero += not r
                top10.append([int(x) for x in r])
            json.dump({"engine": name, "code": task["code"], "top10": top10},
                      open(os.path.join(odir, task["code"] + ".json"), "w", encoding="utf-8"))
        print(f"{name}: {len(files)} langs, {nq} queries, {nerr} errors, {nzero} empty, "
              f"{time.time()-t0:.0f}s", flush=True)
        if errs:
            json.dump(errs, open(os.path.join(HERE, "errors", f"{name}.json"), "w",
                                 encoding="utf-8"), ensure_ascii=False, indent=1) \
                if os.makedirs(os.path.join(HERE, "errors"), exist_ok=True) is None else None
            for k, v in sorted(errs.items(), key=lambda kv: -len(kv[1]))[:5]:
                print(f"   {len(v):5d} x {k}  e.g. {v[:3]}", flush=True)


if __name__ == "__main__":
    main()
