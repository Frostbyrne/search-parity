#!/bin/sh
# Runs engines over all 204 languages, sequentially, on one core (core 6).
# Override the list with ENGINES="a b c" ./run_all.sh
cd /home/frost/searchparity/bench/js || exit 1
mkdir -p logs
ALL="lunr-default lunr-fix lunr-fix-seg minisearch-default minisearch-fix minisearch-fix-seg
     flexsearch-default flexsearch-fix flexsearch-fix-seg orama-default pagefind-default fuse-default"
for e in ${ENGINES:-$ALL}; do
  nice -n 19 taskset -c 6 node run.mjs "$e" > "logs/$e.log" 2>&1 || echo "FAILED $e" >> logs/FAILED
done
echo done > logs/ALLDONE
