import json, sys, os
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE); os.chdir(os.path.join(HERE,'..','..'))
from recolour import recolour
from targets import T
from PIL import Image
c=json.load(open('site/assets/catalog.json'))
out='site/img/products/preview'; os.makedirs(out,exist_ok=True)
made=0
for d in c['designs']:
    if not d['active']: continue
    p=d['photos'][0]; n=int(p['src'].split('fb')[1].split('.')[0])
    for code,t in T.items():
        if code==p['colour']: continue
        im=recolour(n,t,code,p['colour'])
        im.save(f"{out}/{d['code']}-{code}.jpg",quality=84,optimize=True,progressive=True)
        im.resize((520,520),Image.LANCZOS).save(f"{out}/{d['code']}-{code}-sm.jpg",quality=78,optimize=True,progressive=True)
        made+=1
print('made',made)
