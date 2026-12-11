"""Refresh the menu/phrase embedding index (--encode) or assemble the offline app."""
import argparse,json,os,re
from pathlib import Path
ROOT=Path(__file__).resolve().parent
def read(filename):
    return json.loads((ROOT/filename).read_text(encoding='utf-8'))
def build(refresh=False,include_map_key=False):
    tastes=read('data/tastes.json')
    kakao=read('data/kakao.json')
    if refresh:
        from semantic import encode
        vectors={'menus':{m['id']:encode(m['cuisine']+' · '+m['dish']+' · '+m['name']+' · '+m['desc']) for p in kakao['places'] for m in p['menus']},
                 'tastes':{t['label']:encode(t['text']) for t in tastes}}
        (ROOT/'data/vectors.json').write_text(json.dumps(vectors,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    data={'kakao':kakao,'campus':read('data/campus.json'),'nearby':read('data/nearby.json'),'vectors':read('data/vectors.json'),'tastes':tastes}
    page=(ROOT/'interface.html').read_text(encoding='utf-8')
    if include_map_key:
        key=os.environ.get('KAKAO_MAP_JS_KEY','').strip()
        if not re.fullmatch(r'[A-Fa-f0-9]{32}',key):
            raise SystemExit('KAKAO_MAP_JS_KEY에 본인 앱의 JavaScript 키를 설정하세요.')
        page=page.replace('name="kakao-map-key" content=""',f'name="kakao-map-key" content="{key}"')
    for name in ('style.css','walking.js','engine.js','map.js','ui.js'):
        page=page.replace('/* '+name+' */',(ROOT/name).read_text(encoding='utf-8'))
    encoded=json.dumps(data,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')
    (ROOT/'index.html').write_text(page.replace('/* DATA */',encoded),encoding='utf-8')
if __name__=='__main__':
    args=argparse.ArgumentParser()
    args.add_argument('--encode',action='store_true')
    args.add_argument('--kakao',action='store_true',help='Include your domain-registered public JavaScript key for web hosting')
    options=args.parse_args()
    build(options.encode,options.kakao)
