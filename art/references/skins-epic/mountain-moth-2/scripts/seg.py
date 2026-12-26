# seg.py <module> <src pattern> <out>: how the leg outlines cut the frames: near leg as it is, far leg red, left over yellow
import sys,importlib
from lib import *
w=importlib.import_module(sys.argv[1]); pat=sys.argv[2]; z=6; W=Image.new('RGB',(4*(80*z+4),2*(60*z+4)),(90,90,90))
for k in range(8):
    p=dic(load(pat%(k+1))); N=poly(w.LEGS[k]['near'][0]); F=poly(w.LEGS[k]['far'][0]) if 'far' in w.LEGS[k] else set(); im=Image.new('RGB',(128,128),(40,48,34)); q=im.load()
    for v,c in p.items():
        if v[1]<66: continue
        a,b=v in N,v in F; q[v]=c[:3] if a and not b else (min(255,c[0]+90),c[1],c[2]) if b and not a else (0,200,255) if a and b else (255,255,0)
    W.paste(im.crop((20,66,100,126)).resize((80*z,60*z),0),((k%4)*(80*z+4),(k//4)*(60*z+4)))
W.save(sys.argv[3]); print(W.size)
