import json, statistics, re
M = json.load(open('results/metrics.json'))
UNSP = ['tha_Thai', 'lao_Laoo', 'khm_Khmr', 'mya_Mymr', 'shn_Mymr', 'zho_Hans', 'zho_Hant', 'yue_Hant', 'jpn_Jpan']
FIX = ('-fix', '-fix-seg', '-fixpkg', '-icu', '-categories', '-unicode', '-ngram', '-simple')
L = ['eng_Latn', 'spa_Latn', 'vie_Latn', 'yor_Latn', 'hin_Deva', 'tam_Taml', 'amh_Ethi', 'arb_Arab', 'rus_Cyrl', 'tha_Thai', 'mya_Mymr', 'zho_Hans', 'jpn_Jpan']
rows = []
for e, r in M.items():
    if len(r) < 204: continue
    v = [x['recall10'] for x in r.values()]
    rows.append((e, statistics.mean(v), sum(x < 0.5 for x in v), statistics.mean(r[c]['recall10'] for c in UNSP), [r[c]['recall10'] for c in L]))
rows.sort(key=lambda x: -x[1])
def table(sel, title):
    s = f"\n**{title}**\n\n| Engine (config) | Mean recall@10 | Languages < 0.5 | Unspaced scripts | " + ' | '.join(c.split('_')[0] for c in L) + ' |\n|---|---|---|---|' + '---|' * len(L) + '\n'
    for e, m, b, u, vals in sel:
        s += f"| `{e}` | {m:.3f} | {b} | {u:.2f} | " + ' | '.join(f"{v:.2f}" for v in vals) + ' |\n'
    return s
defaults = [x for x in rows if not x[0].endswith(FIX)]
fixes = [x for x in rows if x[0].endswith(FIX)]
out = table(defaults, 'Out-of-the-box defaults') + table(fixes, 'Fixes and documented alternatives')
nd = len(defaults); fail_unsp = sum(1 for x in defaults if x[3] < 0.5)
head = f"{fail_unsp} of {nd} default configurations score below 0.5 on average across the unspaced scripts (Thai, Lao, Khmer, Burmese, Shan, Chinese, Cantonese, Japanese)."
s = open('README.md').read()
s = re.sub(r'<!-- TABLES:START -->.*<!-- TABLES:END -->', '<!-- TABLES:START -->\n' + head + '\n' + out + '<!-- TABLES:END -->', s, flags=re.S)
open('README.md', 'w').write(s)
print(head)
