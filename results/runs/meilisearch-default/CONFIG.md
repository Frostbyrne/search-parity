# meilisearch-default

Meilisearch 1.59.0 (getmeili/meilisearch:latest), default settings (no localizedAttributes, no custom dictionary/separators; MEILI_NO_ANALYTICS=true only disables telemetry). Index `sp`, primaryKey `id`, documents {id, text}. Query: POST /indexes/sp/search {q, limit: 10}. Tokenization by charabia with automatic script/language detection.

Adapter: bench/server/run.py (container: bench/server/containers.sh). Run date 2026-12-07. Query errors: 0.
