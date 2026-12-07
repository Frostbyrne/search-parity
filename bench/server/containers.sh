#!/usr/bin/env bash
# Start/stop the single Docker container for one engine.
# Usage: containers.sh start|stop <engine>
# Resource rules: one container at a time, CPU 7 only, 3 GB RAM, ES heap 1 GB.
set -euo pipefail
ACTION=$1; ENGINE=$2
LIM=(--cpuset-cpus=7 --memory=3g)
ES_IMG=docker.elastic.co/elasticsearch/elasticsearch:9.5.7
case "$ENGINE" in
  elasticsearch-default) NAME=sp-elasticsearch ;;
  elasticsearch-icu)     NAME=sp-elasticsearch-icu ;;
  meilisearch-default)   NAME=sp-meilisearch ;;
  typesense-default)     NAME=sp-typesense ;;
  postgres-default|postgres-simple) NAME=sp-postgres ;;
  mysql-default|mysql-ngram) NAME=sp-mysql ;;
  *) echo "unknown engine $ENGINE" >&2; exit 2 ;;
esac

if [[ $ACTION == stop ]]; then docker rm -f -v "$NAME" >/dev/null 2>&1 || true; exit 0; fi

# refuse to start if another sp-* container from this bench is running
for n in sp-elasticsearch sp-elasticsearch-icu sp-meilisearch sp-typesense sp-postgres sp-mysql; do
  if [[ $n != "$NAME" ]] && docker ps -q -f "name=^${n}$" | grep -q .; then
    echo "container $n still running; stop it first" >&2; exit 1; fi
done
docker rm -f -v "$NAME" >/dev/null 2>&1 || true

ES_ENV=(-e discovery.type=single-node -e xpack.security.enabled=false -e "ES_JAVA_OPTS=-Xms1g -Xmx1g")
case "$ENGINE" in
  elasticsearch-default)
    docker run -d --name "$NAME" "${LIM[@]}" -p 127.0.0.1:19200:9200 "${ES_ENV[@]}" $ES_IMG ;;
  elasticsearch-icu)
    if ! docker image inspect sp-es-icu:9.5.7 >/dev/null 2>&1; then
      printf 'FROM %s\nRUN bin/elasticsearch-plugin install --batch analysis-icu\n' $ES_IMG |
        docker build -t sp-es-icu:9.5.7 -
    fi
    docker run -d --name "$NAME" "${LIM[@]}" -p 127.0.0.1:19200:9200 "${ES_ENV[@]}" sp-es-icu:9.5.7 ;;
  meilisearch-default)
    docker run -d --name "$NAME" "${LIM[@]}" -p 127.0.0.1:17700:7700 -e MEILI_NO_ANALYTICS=true \
      getmeili/meilisearch:latest ;;
  typesense-default)
    docker run -d --name "$NAME" "${LIM[@]}" -p 127.0.0.1:18108:8108 typesense/typesense:30.2 \
      --data-dir /tmp --api-key=spkey ;;
  postgres-*)
    docker run -d --name "$NAME" "${LIM[@]}" -p 127.0.0.1:15432:5432 -e POSTGRES_PASSWORD=sp postgres:18 ;;
  mysql-*)
    docker run -d --name "$NAME" "${LIM[@]}" -p 127.0.0.1:13306:3306 -e MYSQL_ROOT_PASSWORD=sp \
      -e MYSQL_DATABASE=sp mysql:8.4 ;;
esac >/dev/null
echo "started $NAME"
