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
# engines submitted for a few languages only: never mixed into the 204-language tables
NO_FALLBACK = {'yellowmist-seg': {'tha_Thai': 0.500, 'lao_Laoo': 0.652, 'khm_Khmr': 0.743, 'mya_Mymr': 0.613}}  # from its CONFIG.md
partial = {e: r for e, r in M.items() if r and len(r) < 204}
if partial:
    P = ['tha_Thai', 'lao_Laoo', 'khm_Khmr', 'mya_Mymr']
    out += '\n**Partial coverage (Thai, Lao, Khmer, Burmese only)**\n\n| Engine (config) | ' + ' | '.join(c.split('_')[0] for c in P) + ' |\n|---|' + '---|' * len(P) + '\n'
    for e, r in sorted(partial.items()):
        out += f"| `{e}` | " + ' | '.join(f"{r[c]['recall10']:.2f}" for c in P) + ' |\n'
        if e in NO_FALLBACK:
            out += f"| `{e}`, without its substring fallback | " + ' | '.join(f"{NO_FALLBACK[e][c]:.2f}" for c in P) + ' |\n'
    out += "| `elasticsearch-icu`, for comparison | " + ' | '.join(f"{M['elasticsearch-icu'][c]['recall10']:.2f}" for c in P) + ' |\n'
    out += ("\n`yellowmist-seg` was contributed by the YellowMIST maintainer (#1). When no document has every word of the query, it falls back to substring matching, unlike `elasticsearch-icu` "
            "and the `-seg` configurations. Relevance in these languages is also defined by substring, so the fallback favours it; compare the row without it. The scores were recomputed from the submitted "
            "run files; the adapter was not independently re-run.\n")
nd = len(defaults); fail_unsp = sum(1 for x in defaults if x[3] < 0.5)
head = f"{fail_unsp} of {nd} default configurations score below 0.5 on average across the unspaced scripts (Thai, Lao, Khmer, Burmese, Shan, Chinese, Cantonese, Japanese)."
s = open('README.md').read()
s = re.sub(r'<!-- TABLES:START -->.*<!-- TABLES:END -->', '<!-- TABLES:START -->\n' + head + '\n' + out + '<!-- TABLES:END -->', s, flags=re.S)
open('README.md', 'w').write(s)
print(head)
