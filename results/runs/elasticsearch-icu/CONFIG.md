# elasticsearch-icu

Elasticsearch 9.5.7 (official image docker.elastic.co/elasticsearch/elasticsearch:9.5.7 + analysis-icu plugin), single-node, xpack.security disabled, heap 1g, 1 primary shard (default). Mapping: `text` field type `text`, analyzer `icu_analyzer`. Bulk-indexed with refresh=true. Query: `{"match": {"text": q}}`, size 10 (default OR operator, BM25).

Adapter: bench/server/run.py (container: bench/server/containers.sh). Run date 2026-12-07. Query errors: 0.
