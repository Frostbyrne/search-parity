"""Print the worst languages for an engine (scored by tools/evaluate.py): python worst.py <engine> [n]"""
import json, glob, os, sys
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
os.chdir(R); sys.path.insert(0, os.path.join(R, 'tools'))
from evaluate import score
eng = sys.argv[1]; n = int(sys.argv[2]) if len(sys.argv) > 2 else 25
rows = []
for f in glob.glob(f'results/runs/{eng}/*.json'):
    run = json.load(open(f)); r, z = score(run['code'], run['top10']); rows.append((r, z, run['code']))
rows.sort()
print(eng, 'mean', round(sum(r[0] for r in rows) / len(rows), 3), 'n', len(rows))
print(' '.join(f'{c}:{r:.2f}/z{z:.2f}' for r, z, c in rows[:n]))
