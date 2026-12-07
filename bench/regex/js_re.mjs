import fs from 'fs';
const D = process.argv[2];
const pats = { 'js \\w (u flag)': /^\w+$/u, 'js [\\p{L}\\p{N}_] (common idiom)': /^[\p{L}\p{N}_]+$/u, 'js [\\p{L}\\p{M}\\p{N}_]': /^[\p{L}\p{M}\p{N}_]+$/u };
for (const f of fs.readdirSync(D).sort()) {
  const ws = fs.readFileSync(`${D}/${f}`, 'utf8').split('\n').slice(0, -1);
  for (const [n, p] of Object.entries(pats)) console.log([f.slice(0, -4), n, ws.filter(w => p.test(w)).length, ws.length].join('\t'));
}
