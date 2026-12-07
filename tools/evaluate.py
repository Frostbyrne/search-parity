import json, glob, os, sys
tasks = {}
out = {}
for d in sorted(glob.glob('results/runs/*/')):
    eng = os.path.basename(d.rstrip('/'))
    res = {}
    for f in sorted(glob.glob(d + '*.json')):
        run = json.load(open(f)); code = run['code']
        if code not in tasks: tasks[code] = json.load(open(f'data/tasks/{code}.json'))['queries']
        Q = tasks[code]; T = run['top10']
        assert len(T) == len(Q), (eng, code)
        rec = sum(len(set(t[:10]) & set(q['rel'])) / len(q['rel']) for q, t in zip(Q, T)) / len(Q)
        zero = sum(1 for t in T if not t) / len(Q)
        res[code] = {'recall10': rec, 'zero': zero}
    out[eng] = res
    if res:
        v = [r['recall10'] for r in res.values()]
        print(f"{eng:32} langs={len(res):3} mean_recall10={sum(v)/len(v):.3f} min={min(v):.3f} eng={res.get('eng_Latn',{}).get('recall10',float('nan')):.3f}")
json.dump(out, open('results/metrics.json', 'w'))
