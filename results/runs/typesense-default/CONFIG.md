# typesense-default

Typesense 30.2 (typesense/typesense:30.2, latest stable tag at run time), default server flags. Collection `sp` with one field {name: text, type: string} (no `locale`), doc id = string index. Query: GET /collections/sp/documents/search?q=<q>&query_by=text&per_page=10 (defaults kept: num_typos=2, prefix=true, typo tolerance on).

Adapter: bench/server/run.py (container: bench/server/containers.sh). Run date 2026-12-07. Query errors: 0.
