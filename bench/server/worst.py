"""Print the worst languages for an engine: python worst.py <engine> [n]"""
import json, glob, os, sys
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
eng = sys.argv[1]; n = int(sys.argv[2]) if len(sys.argv) > 2 else 25
rows = []
for f in glob.glob(f'{R}/results/runs/{eng}/*.json'):
    run = json.load(open(f)); Q = json.load(open(f'{R}/data/tasks/{run["code"]}.json'))['queries']
    rec = sum(len(set(t) & set(q['rel'])) / len(q['rel']) for q, t in zip(Q, run['top10'])) / len(Q)
    zero = sum(not t for t in run['top10']) / len(Q)
    rows.append((rec, zero, run['code']))
rows.sort()
print(eng, 'mean', round(sum(r[0] for r in rows) / len(rows), 3), 'n', len(rows))
print(' '.join(f'{c}:{r:.2f}/z{z:.2f}' for r, z, c in rows[:n]))
