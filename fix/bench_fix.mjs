import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(new URL('../bench/js/package.json', import.meta.url));
const MiniSearch = require('minisearch');
import { miniSearchOptions } from './js/index.js';
const E = 'minisearch-fixpkg'; fs.mkdirSync(`results/runs/${E}`, { recursive: true });
for (const f of fs.readdirSync('data/tasks').sort()) {
  const t = JSON.parse(fs.readFileSync('data/tasks/' + f, 'utf8'));
  const ms = new MiniSearch({ fields: ['text'], ...miniSearchOptions });
  ms.addAll(t.docs.map((text, id) => ({ id, text })));
  const top10 = t.queries.map(q => ms.search(q.q).slice(0, 10).map(r => r.id));
  fs.writeFileSync(`results/runs/${E}/${t.code}.json`, JSON.stringify({ engine: E, code: t.code, top10 }));
}
fs.writeFileSync(`results/runs/${E}/CONFIG.md`, `MiniSearch ${JSON.parse(fs.readFileSync('bench/js/node_modules/minisearch/package.json','utf8')).version} with fix/js (search-parity-tokenize 1.0.0) via miniSearchOptions.\n`);
