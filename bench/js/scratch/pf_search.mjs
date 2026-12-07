import fs from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
const realFetch = globalThis.fetch;
globalThis.fetch = async (u, opts) => {
  const s = String(u);
  if (s.startsWith('file:')) { const b = fs.readFileSync(fileURLToPath(s.split('?')[0])); return new Response(b); }
  return realFetch(u, opts);
};
const pf = await import(pathToFileURL(process.argv[2] + '/pagefind.js').href);
await pf.options({ basePath: pathToFileURL(process.argv[2] + '/').href });
await pf.init();
const r = await pf.search(process.argv[3]);
console.log(r.results.length, (await Promise.all(r.results.slice(0,10).map(x=>x.data()))).map(d=>d.url));
