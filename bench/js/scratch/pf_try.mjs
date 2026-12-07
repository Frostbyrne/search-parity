import * as pagefind from 'pagefind';
import fs from 'fs';
const t = JSON.parse(fs.readFileSync('../../data/tasks/hin_Deva.json','utf8'));
const { index, errors } = await pagefind.createIndex({});
console.log(errors);
for (let i=0;i<20;i++) await index.addCustomRecord({ url: `/${i}`, content: t.docs[i], language: 'hi' });
const out = await index.writeFiles({ outputPath: 'scratch/pf_out' });
console.log(out);
await pagefind.close();
