#!/usr/bin/env python3
"""Search Parity adapters for server engines (run in Docker; see containers.sh).

Usage: python run.py <engine> [lang_code ...]
Per language: create index/table -> index 1012 docs -> run 200 queries -> drop.
Writes results/runs/<engine>/<code>.json. Start the container first.
"""
import glob, json, os, sys, time
import requests

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
TASKS = os.path.join(ROOT, 'data', 'tasks')
S = requests.Session()


def wait_http(url, timeout=180, **kw):
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            r = S.get(url, timeout=5, **kw)
            if r.status_code < 500:
                return r
        except requests.RequestException:
            pass
        time.sleep(1)
    raise RuntimeError(f'{url} not up')


# ---------------------------------------------------------------- Elasticsearch
class Elastic:
    URL = 'http://127.0.0.1:19200'

    def __init__(self, analyzer=None):
        self.analyzer = analyzer  # None = default (standard)
        wait_http(self.URL + '/_cluster/health?wait_for_status=yellow&timeout=60s')
        self.version = S.get(self.URL).json()['version']['number']

    def setup(self, docs):
        S.delete(self.URL + '/sp', timeout=60)
        field = {'type': 'text'}
        if self.analyzer:
            field['analyzer'] = self.analyzer
        r = S.put(self.URL + '/sp', json={'mappings': {'properties': {'text': field}}}, timeout=60)
        r.raise_for_status()
        lines = []
        for i, d in enumerate(docs):
            lines.append(json.dumps({'index': {'_id': str(i)}}))
            lines.append(json.dumps({'text': d}, ensure_ascii=False))
        r = S.post(self.URL + '/sp/_bulk?refresh=true', data=('\n'.join(lines) + '\n').encode(),
                   headers={'Content-Type': 'application/x-ndjson'}, timeout=300)
        r.raise_for_status()
        assert not r.json()['errors'], r.text[:500]

    def search(self, q):
        r = S.post(self.URL + '/sp/_search', json={'query': {'match': {'text': q}}, 'size': 10,
                                                    '_source': False}, timeout=60)
        r.raise_for_status()
        return [int(h['_id']) for h in r.json()['hits']['hits']]

    def teardown(self):
        S.delete(self.URL + '/sp', timeout=60)

    def config(self):
        return (f"Elasticsearch {self.version} (official image docker.elastic.co/elasticsearch/elasticsearch:9.5.7"
                f"{' + analysis-icu plugin' if self.analyzer else ''}), single-node, xpack.security disabled, heap 1g, "
                f"1 primary shard (default). Mapping: `text` field type `text`"
                f"{', analyzer `' + self.analyzer + '`' if self.analyzer else ' (default `standard` analyzer)'}. "
                f"Bulk-indexed with refresh=true. Query: `{{\"match\": {{\"text\": q}}}}`, size 10 (default OR operator, BM25).")


# ---------------------------------------------------------------- Meilisearch
class Meili:
    URL = 'http://127.0.0.1:17700'

    def __init__(self):
        wait_http(self.URL + '/health')
        self.version = S.get(self.URL + '/version').json()['pkgVersion']

    def _wait(self, r):
        r.raise_for_status()
        uid = r.json()['taskUid']
        while True:
            t = S.get(f'{self.URL}/tasks/{uid}').json()
            if t['status'] in ('succeeded', 'failed', 'canceled'):
                if t['status'] != 'succeeded':
                    raise RuntimeError(t)
                return t
            time.sleep(0.2)

    def setup(self, docs):
        S.delete(self.URL + '/indexes/sp')
        self._wait(S.post(self.URL + '/indexes', json={'uid': 'sp', 'primaryKey': 'id'}))
        self._wait(S.post(self.URL + '/indexes/sp/documents',
                          json=[{'id': i, 'text': d} for i, d in enumerate(docs)], timeout=300))

    def search(self, q):
        r = S.post(self.URL + '/indexes/sp/search', json={'q': q, 'limit': 10,
                                                          'attributesToRetrieve': ['id']}, timeout=60)
        r.raise_for_status()
        return [int(h['id']) for h in r.json()['hits']]

    def teardown(self):
        try:
            self._wait(S.delete(self.URL + '/indexes/sp'))
        except Exception:
            pass

    def config(self):
        return (f"Meilisearch {self.version} (getmeili/meilisearch:latest), default settings (no localizedAttributes, "
                f"no custom dictionary/separators; MEILI_NO_ANALYTICS=true only disables telemetry). Index `sp`, "
                f"primaryKey `id`, documents {{id, text}}. Query: POST /indexes/sp/search {{q, limit: 10}}. "
                f"Tokenization by charabia with automatic script/language detection.")


# ---------------------------------------------------------------- Typesense
class Typesense:
    URL = 'http://127.0.0.1:18108'
    H = {'X-TYPESENSE-API-KEY': 'spkey'}

    def __init__(self):
        t0 = time.time()
        while True:
            try:
                if S.get(self.URL + '/health', timeout=5).json().get('ok'):
                    break
            except Exception:
                pass
            if time.time() - t0 > 120:
                raise RuntimeError('typesense not up')
            time.sleep(1)
        self.version = S.get(self.URL + '/debug', headers=self.H).json().get('version')

    def setup(self, docs):
        S.delete(self.URL + '/collections/sp', headers=self.H)
        r = S.post(self.URL + '/collections', headers=self.H,
                   json={'name': 'sp', 'fields': [{'name': 'text', 'type': 'string'}]})
        r.raise_for_status()
        body = '\n'.join(json.dumps({'id': str(i), 'text': d}, ensure_ascii=False) for i, d in enumerate(docs))
        r = S.post(self.URL + '/collections/sp/documents/import?action=create', headers=self.H,
                   data=body.encode(), timeout=300)
        r.raise_for_status()
        bad = [l for l in r.text.splitlines() if '"success":true' not in l]
        assert not bad, bad[:3]

    def search(self, q):
        r = S.get(self.URL + '/collections/sp/documents/search', headers=self.H,
                  params={'q': q, 'query_by': 'text', 'per_page': 10, 'include_fields': 'id'}, timeout=60)
        r.raise_for_status()
        return [int(h['document']['id']) for h in r.json()['hits']]

    def teardown(self):
        S.delete(self.URL + '/collections/sp', headers=self.H)

    def config(self):
        return (f"Typesense {self.version} (typesense/typesense:30.2, latest stable tag at run time), default server "
                f"flags. Collection `sp` with one field {{name: text, type: string}} (no `locale`), doc id = string "
                f"index. Query: GET /collections/sp/documents/search?q=<q>&query_by=text&per_page=10 (defaults kept: "
                f"num_typos=2, prefix=true, typo tolerance on).")


# ---------------------------------------------------------------- PostgreSQL
class Postgres:
    DSN = 'host=127.0.0.1 port=15432 user=postgres password=sp dbname=postgres'

    def __init__(self, cfg=None):
        import psycopg
        t0 = time.time()
        while True:
            try:
                self.c = psycopg.connect(self.DSN, autocommit=True)
                break
            except Exception:
                if time.time() - t0 > 120:
                    raise
                time.sleep(1)
        self.cfg = cfg  # None = server default_text_search_config
        self.version = self.c.execute('select version()').fetchone()[0]
        self.default_cfg = self.c.execute('show default_text_search_config').fetchone()[0]

    def setup(self, docs):
        self.c.execute('drop table if exists docs')
        self.c.execute('create table docs (id int primary key, text text)')
        with self.c.cursor() as cur:
            with cur.copy('copy docs (id, text) from stdin') as cp:
                for i, d in enumerate(docs):
                    cp.write_row((i, d))
        # precompute the tsvector once (same expression as in the query; avoids re-parsing per query)
        self.c.execute('alter table docs add column v tsvector')
        if self.cfg:
            self.c.execute('update docs set v = to_tsvector(%s::regconfig, text)', (self.cfg,))
        else:
            self.c.execute('update docs set v = to_tsvector(text)')

    def search(self, q):
        if self.cfg:
            sql = ("select id from docs, plainto_tsquery(%(c)s::regconfig, %(q)s) tq where v @@ tq "
                   "order by ts_rank(v, tq) desc, id limit 10")
            args = {'c': self.cfg, 'q': q}
        else:
            sql = ("select id from docs, plainto_tsquery(%(q)s) tq where v @@ tq "
                   "order by ts_rank(v, tq) desc, id limit 10")
            args = {'q': q}
        return [r[0] for r in self.c.execute(sql, args).fetchall()]

    def teardown(self):
        self.c.execute('drop table if exists docs')

    def config(self):
        c = f"'{self.cfg}' (explicit regconfig argument)" if self.cfg else \
            f"server default_text_search_config = `{self.default_cfg}` (set by initdb from the image's en_US.utf8 locale)"
        return (f"{self.version} (official image postgres:18). Text search config: {c}. Table docs(id int, text text), "
                f"tsvector precomputed once into column v = to_tsvector({'cfg, ' if self.cfg else ''}text) (identical to computing it in the query); no index (1012 rows). Query: "
                f"`WHERE to_tsvector({'cfg, ' if self.cfg else ''}text) @@ plainto_tsquery({'cfg, ' if self.cfg else ''}q) "
                f"ORDER BY ts_rank(...) DESC, id LIMIT 10`.")


# ---------------------------------------------------------------- MySQL
class MySQL:
    def __init__(self, parser=None):
        import pymysql
        t0 = time.time()
        while True:
            try:
                self.c = pymysql.connect(host='127.0.0.1', port=13306, user='root', password='sp', database='sp',
                                         charset='utf8mb4', autocommit=True)
                break
            except Exception:
                if time.time() - t0 > 180:
                    raise
                time.sleep(2)
        self.parser = parser
        cur = self.c.cursor()
        cur.execute("select version(), @@innodb_ft_min_token_size, @@innodb_ft_max_token_size, @@ngram_token_size, "
                    "@@innodb_ft_enable_stopword, @@character_set_server, @@collation_server")
        self.vars = cur.fetchone()

    def setup(self, docs):
        cur = self.c.cursor()
        cur.execute('drop table if exists docs')
        p = ' WITH PARSER ngram' if self.parser == 'ngram' else ''
        cur.execute(f'create table docs (id int primary key, text text, fulltext key ft (text){p}) engine=InnoDB')
        cur.executemany('insert into docs (id, text) values (%s, %s)', list(enumerate(docs)))

    def search(self, q):
        cur = self.c.cursor()
        cur.execute('select id, match(text) against (%s in natural language mode) as s from docs '
                    'where match(text) against (%s in natural language mode) order by s desc, id limit 10', (q, q))
        return [r[0] for r in cur.fetchall()]

    def teardown(self):
        self.c.cursor().execute('drop table if exists docs')

    def config(self):
        v = self.vars
        return (f"MySQL {v[0]} (official image mysql:8.4), all server defaults: innodb_ft_min_token_size={v[1]}, "
                f"innodb_ft_max_token_size={v[2]}, ngram_token_size={v[3]}, innodb_ft_enable_stopword={v[4]} "
                f"(built-in INNODB_FT_DEFAULT_STOPWORD list, 36 English words), character_set_server={v[5]}, "
                f"collation_server={v[6]}. Table docs(id int, text TEXT, FULLTEXT KEY (text)"
                f"{' WITH PARSER ngram' if self.parser else ''}) ENGINE=InnoDB. Query: "
                f"`MATCH(text) AGAINST(q IN NATURAL LANGUAGE MODE)` ordered by score desc, id, LIMIT 10.")


ENGINES = {
    'elasticsearch-default': lambda: Elastic(),
    'elasticsearch-icu': lambda: Elastic('icu_analyzer'),
    'meilisearch-default': Meili,
    'typesense-default': Typesense,
    'postgres-default': lambda: Postgres(),
    'postgres-simple': lambda: Postgres('simple'),
    'mysql-default': lambda: MySQL(),
    'mysql-ngram': lambda: MySQL('ngram'),
}


def main():
    eng = sys.argv[1]
    codes = sys.argv[2:] or sorted(os.path.basename(f)[:-5] for f in glob.glob(TASKS + '/*.json'))
    a = ENGINES[eng]()
    out = os.path.join(ROOT, 'results', 'runs', eng)
    os.makedirs(out, exist_ok=True)
    nerr = 0
    for k, code in enumerate(codes):
        dst = os.path.join(out, f'{code}.json')
        if os.environ.get('SP_RESUME') and os.path.exists(dst) and os.path.getsize(dst) > 0:
            continue
        t = json.load(open(os.path.join(TASKS, f'{code}.json')))
        t0 = time.time()
        a.setup(t['docs'])
        top = []
        for q in t['queries']:
            try:
                top.append(a.search(q['q'])[:10])
            except Exception as e:
                nerr += 1
                print(f'  query error {code} {q["q"]!r}: {str(e)[:200]}', file=sys.stderr)
                top.append([])
        a.teardown()
        with open(dst + '.tmp', 'w') as f:
            json.dump({'engine': eng, 'code': code, 'top10': top}, f)
        os.replace(dst + '.tmp', dst)
        rec = sum(len(set(x) & set(q['rel'])) / len(q['rel']) for x, q in zip(top, t['queries'])) / len(top)
        print(f'[{k+1}/{len(codes)}] {code} recall10={rec:.3f} {time.time()-t0:.1f}s', flush=True)
    with open(os.path.join(out, 'CONFIG.md'), 'w') as f:
        f.write(f'# {eng}\n\n{a.config()}\n\nAdapter: bench/server/run.py (container: bench/server/containers.sh). '
                f'Run date {time.strftime("%Y-%m-%d")}. Query errors: {nerr}.\n')


if __name__ == '__main__':
    main()
