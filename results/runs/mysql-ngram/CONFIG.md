# mysql-ngram

MySQL 8.4.13 (official image mysql:8.4), all server defaults: innodb_ft_min_token_size=3, innodb_ft_max_token_size=84, ngram_token_size=2, innodb_ft_enable_stopword=1 (built-in INNODB_FT_DEFAULT_STOPWORD list, 36 English words), character_set_server=utf8mb4, collation_server=utf8mb4_0900_ai_ci. Table docs(id int, text TEXT, FULLTEXT KEY (text) WITH PARSER ngram) ENGINE=InnoDB. Query: `MATCH(text) AGAINST(q IN NATURAL LANGUAGE MODE)` ordered by score desc, id, LIMIT 10.

Adapter: bench/server/run.py (container: bench/server/containers.sh). Run date 2026-12-07. Query errors: 0.
