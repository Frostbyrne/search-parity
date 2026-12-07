import sys, os, re
D = sys.argv[1]
try:
    import regex
except ImportError:
    regex = None
pats = {'python-re \\w': re.compile(r'\w+')}
if regex: pats['python-regex \\w'] = regex.compile(r'\w+')
for f in sorted(os.listdir(D)):
    ws = open(os.path.join(D, f), encoding='utf-8').read().split('\n')[:-1]
    for name, p in pats.items():
        print(f[:-4], name, sum(1 for w in ws if p.fullmatch(w)), len(ws), sep='\t')
