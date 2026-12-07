#!/usr/bin/env python3
"""Minimal mechanism probes. Usage: python probe.py es|meili|typesense
es: prints _analyze tokens for the standard and (if installed) icu_analyzer analyzers.
meili/typesense: index each probe sentence as a doc, then search for each expected word
(and report the hit / highlight), since these engines expose no analyzer API.
"""
import json, sys, time
import requests

PROBES = [  # (label, sentence, word that a user would search for)
    ('hin_Deva vowel signs', 'मैंने हिन्दी किताबें पढ़ीं', 'किताबें'),
    ('tha_Thai no spaces', 'ภาษาไทยง่ายนิดเดียว', 'ง่าย'),
    ('mya_Mymr no spaces', 'မြန်မာစာဖတ်တယ်', 'ဖတ်'),
    ('khm_Khmr no spaces', 'ខ្ញុំចូលចិត្តភាសាខ្មែរ', 'ភាសា'),
    ('lao_Laoo no spaces', 'ຂ້ອຍມັກພາສາລາວ', 'ພາສາ'),
    ('amh_Ethi', 'አማርኛ ቋንቋ ነው።', 'ቋንቋ'),
    ('yor_Latn tone marks', 'Àwọn ọmọ ilé ẹ̀kọ́ wọ̀nyí', 'ẹ̀kọ́'),
    ('jpn_Jpan', '東京大学で研究しています', '研究'),
    ('zho_Hans', '我们在北京大学学习', '北京'),
    ('kor_Hang digit+hangul', '다리의 길이는 378미터이며', '미터이며'),
    ('tur_Latn dotted I', 'İkinci dünya', 'i̇kinci'),
]


def es():
    u = 'http://127.0.0.1:19200'
    for an in ('standard', 'icu_analyzer'):
        for lab, s, w in PROBES:
            r = requests.post(u + '/_analyze', json={'analyzer': an, 'text': s})
            if r.status_code != 200:
                print(an, 'unavailable'); break
            print(f'{an:13} {lab:24} {s} -> {[t["token"] for t in r.json()["tokens"]]}')


def meili():
    u = 'http://127.0.0.1:17700'
    def wait(r):
        uid = r.json()['taskUid']
        while requests.get(f'{u}/tasks/{uid}').json()['status'] in ('enqueued', 'processing'):
            time.sleep(0.2)
    wait(requests.delete(u + '/indexes/probe'))
    wait(requests.post(u + '/indexes/probe/documents',
                       json=[{'id': i, 'text': s} for i, (_, s, _) in enumerate(PROBES)]))
    for i, (lab, s, w) in enumerate(PROBES):
        r = requests.post(u + '/indexes/probe/search', json={'q': w, 'limit': 3, 'showMatchesPosition': True,
                                                             'attributesToHighlight': ['text']}).json()
        hits = [(h['id'], h['_formatted']['text']) for h in r['hits']]
        print(f'{lab:24} q={w} -> {"HIT" if any(h[0] == i for h in hits) else "MISS"} {hits[:2]}')
    wait(requests.delete(u + '/indexes/probe'))


def typesense():
    u = 'http://127.0.0.1:18108'; H = {'X-TYPESENSE-API-KEY': 'spkey'}
    requests.delete(u + '/collections/probe', headers=H)
    requests.post(u + '/collections', headers=H, json={'name': 'probe', 'fields': [{'name': 'text', 'type': 'string'}]})
    body = '\n'.join(json.dumps({'id': str(i), 'text': s}, ensure_ascii=False) for i, (_, s, _) in enumerate(PROBES))
    requests.post(u + '/collections/probe/documents/import', headers=H, data=body.encode())
    for i, (lab, s, w) in enumerate(PROBES):
        for extra in ({}, {'num_typos': 0, 'prefix': 'false'}):
            r = requests.get(u + '/collections/probe/documents/search', headers=H,
                             params={'q': w, 'query_by': 'text', **extra}).json()
            hits = [(h['document']['id'], [x.get('matched_tokens') for x in h.get('highlights', [])]) for h in r['hits']]
            tag = 'default' if not extra else 'exact  '
            print(f'{lab:24} {tag} q={w} -> {"HIT" if any(h[0] == str(i) for h in hits) else "MISS"} {hits[:3]}')
    requests.delete(u + '/collections/probe', headers=H)


{'es': es, 'meili': meili, 'typesense': typesense}[sys.argv[1]]()
