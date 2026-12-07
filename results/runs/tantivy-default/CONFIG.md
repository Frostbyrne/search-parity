# tantivy-default

tantivy-py 0.27.0: `SchemaBuilder().add_text_field('text')` (tokenizer_name='default' = SimpleTokenizer [split on non-`char::is_alphanumeric`] + RemoveLongFilter(40 bytes) + LowerCaser; positions indexed), a stored integer `id` field, in-RAM `Index(schema)`, writer(num_threads=1). Query: `index.parse_query(q, ['text'])`, `searcher.search(query, 10)`. Queries that the query parser rejects (e.g. containing an apostrophe, `field:`-like colon, `^`, a lone leading `-`) raise ValueError and are recorded as `[]`; none of the 40,800 benchmark queries triggers this (0 parse errors).

Harness: `bench/py/run.py` (adapter code in `bench/py/engines.py`), CPython 3.14.6, run as
`nice -n 19 taskset -c 6 .venv/bin/python run.py <engine>`. One fresh in-memory index per language,
doc id = array index, each query string passed verbatim. Query exceptions => `[]`.

Mechanism notes: `bench/py/MECHANISMS.md`.
