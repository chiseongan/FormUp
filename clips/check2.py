import sys, importlib, numpy as np
from PIL import Image
from engine import body, line_frame
mod, nm = sys.argv[1], sys.argv[2]; ts=[float(x) for x in sys.argv[3:]]
s=importlib.import_module(mod).SKILLS[nm]; tiles=[]
for t in ts:
    for v,cam in s['cams'].items():
        cam.at(t); J=body(s['params'](t)); b=s['ball'](t) if s.get('ball') else None
        pr=s['props'](t,J) if s.get('props') else ()
        im=line_frame(J,cam,None if b is None else np.array(b,float),[np.array(c,float) for c in s.get('cones',())],None,False,pr)
        tiles.append(im.crop((0,150,720,850)).resize((216,210)))
n=len(tiles); cols=min(n,8); rows=(n+cols-1)//cols
out=Image.new('RGB',(216*cols,210*rows))
for i,im in enumerate(tiles): out.paste(im,((i%cols)*216,(i//cols)*210))
out.save(f'/tmp/c_{nm}.png'); print(out.size)
