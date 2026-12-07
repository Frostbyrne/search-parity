"""Central scoring. Spaced scripts: relevant = docs whose ICU word segmentation contains the query word.
Unspaced scripts (Thai, Lao, Khmer, Myanmar, Han, Japanese): relevant = docs containing the query as a substring
(so an ICU-based tokenizer gets no advantage from the gold construction). recall@10 = |rel ∩ top10| / min(|rel|, 10)."""
import json, glob, os
UNSPACED = ('_Thai', '_Laoo', '_Khmr', '_Mymr', '_Hans', '_Hant', '_Jpan')
_tasks = {}
def task(code):
    if code not in _tasks:
        t = json.load(open(f'data/tasks/{code}.json'))
        if code.endswith(UNSPACED):
            docs = [d.lower() for d in t['docs']]
            for q in t['queries']:
                q['rel'] = [i for i, d in enumerate(docs) if q['q'] in d]
        _tasks[code] = t['queries']
    return _tasks[code]
def score(code, top10):
    Q = task(code); assert len(Q) == len(top10)
    rec = sum(len(set(t[:10]) & set(q['rel'])) / min(len(q['rel']), 10) for q, t in zip(Q, top10)) / len(Q)
    zero = sum(1 for t in top10 if not t) / len(Q)
    return rec, zero
if __name__ == '__main__':
    out = {}
    for d in sorted(glob.glob('results/runs/*/')):
        eng = os.path.basename(d.rstrip('/')); res = {}
        for f in sorted(glob.glob(d + '*.json')):
            try: run = json.load(open(f))
            except ValueError:
                print('WARNING: unreadable run file (skipped):', f); continue
            r, z = score(run['code'], run['top10'])
            res[run['code']] = {'recall10': r, 'zero': z}
        out[eng] = res
        if res:
            v = [x['recall10'] for x in res.values()]
            print(f"{eng:34} langs={len(res):3} mean={sum(v)/len(v):.3f} min={min(v):.3f} <0.5:{sum(x<0.5 for x in v):3} eng={res.get('eng_Latn',{}).get('recall10',float('nan')):.3f} tha={res.get('tha_Thai',{}).get('recall10',float('nan')):.3f} zho={res.get('zho_Hans',{}).get('recall10',float('nan')):.3f}")
    json.dump(out, open('results/metrics.json', 'w'))
