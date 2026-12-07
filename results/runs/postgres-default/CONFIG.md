# postgres-default

PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5) on x86_64-pc-linux-gnu, compiled by gcc (Debian 14.2.0-19) 14.2.0, 64-bit (official image postgres:18). Text search config: server default_text_search_config = `pg_catalog.english` (set by initdb from the image's en_US.utf8 locale). Table docs(id int, text text), tsvector precomputed once into column v = to_tsvector(text) (identical to computing it in the query); no index (1012 rows). Query: `WHERE to_tsvector(text) @@ plainto_tsquery(q) ORDER BY ts_rank(...) DESC, id LIMIT 10`.

Adapter: bench/server/run.py (container: bench/server/containers.sh). Run date 2026-12-07. Query errors: 0.
