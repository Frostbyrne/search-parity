#!/bin/sh
# Runs every engine over all 204 languages, sequentially, on one core (core 6).
cd /home/frost/searchparity/bench/js || exit 1
mkdir -p logs
for e in lunr-default lunr-fix lunr-fix-seg minisearch-default minisearch-fix minisearch-fix-seg \
         flexsearch-default flexsearch-fix flexsearch-fix-seg orama-default pagefind-default fuse-default; do
  nice -n 19 taskset -c 6 node run.mjs "$e" > "logs/$e.log" 2>&1 || echo "FAILED $e" >> logs/FAILED
done
echo done > logs/ALLDONE
