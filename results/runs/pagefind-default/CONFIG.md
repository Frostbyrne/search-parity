# pagefind-default

Runner: bench/js/run.mjs (`nice -n 19 taskset -c 6 node run.mjs pagefind-default`). Node v22.23.4, ICU 78.3, Unicode 17.0.

- pagefind 1.6.0 (Node indexing API + browser search runtime pagefind.js/wasm executed in Node)
- Indexing: `const { index } = await pagefind.createIndex({})`, `index.addCustomRecord({ url: '/<id>/', content: doc, language })`, `index.writeFiles({ outputPath })`. `language` is required ("expects an ISO 639-1 code"); we pass the canonical BCP-47 language subtag of the FLORES code (Intl.getCanonicalLocales: hin->hi, zho->zh, tgl->fil, prs->fa; languages without a 639-1 code keep the 639-3 code), as a site's <html lang> would.
- Search: `import(<bundle>/pagefind.js)`, `options({ basePath })`, `init()`, `search(q)`, first 10 results' `data().url`. Node's fetch lacks file: URL support, so globalThis.fetch is shimmed to read bundle files from disk; the web worker path is disabled automatically when `window` is undefined (main-thread wasm). Otherwise default search options.

Doc id = array index. Queries passed verbatim; errors or empty results => []. Query errors in last run: 0.
Last run: 2026-12-07T07:12:30.440Z (204 languages, 2203.4 s).
