# skinwalk.py [nm,nw,sm,sw]: the four walks as strips into the game's folder, and which of their pixels are skin (tools/walk-tones.json): the layers and the drawing's own few skin colours say it
import json,os,sys
HERE=os.path.dirname(os.path.abspath(__file__)); os.chdir(os.path.join(HERE,'..','scripts')); sys.path[:0]=[os.getcwd(),HERE]
from lib import *
from walklib import RISE
import narr,syst
R='../../../../'; ART=R+'src/client/art/walkers/'; NAME=dict(nm='skin-narrator-male',nw='skin-narrator-female',sm='skin-system-male',sw='skin-system-female')
red=lambda c:c[0]-c[1]; blue=lambda c:c[0]-c[2]; hand=lambda c:red(c)>=16 and blue(c)>=22 and lum(c)>30
# in the drawing's own places: the face (his ear and neck), and its colours
FACE=dict(nm=([[(70,30),(78,30),(78,37),(71,37),(70,34)]],'dda587 c68c71 a77256 a16d59 8d5b44 5e3427'),
          nw=([[(69,31),(70,27.9),(71,23.9),(74,23.9),(76,25),(76,31),(78,32),(77.9,34),(77,37),(76,39),(71,39),(69,35)]],'dca581 b58163 9f7252 c0a276'),
          sm=([[(73,31),(79,31),(79,33),(78,33),(78,37),(73,37)],[(65,25),(68,25),(68,35),(64,35)]],'e9ad92 d19b83 c7907a a97965 c79d8b e0b7a3 6d4a38 71635b 4d3932 542c1e'),
          sw=([[(71,30),(78,30),(78,37),(72,37)]],'d4a18e af8a78 965d4a 8e6356 774e3e'))
LIPS=dict(sw={(75,34),(76,34)})      # lips keep their colour in every tone
def walk(k):
    n=(narr.Narrator if k in ('nm','nw') else syst.System)(k); strip=Image.new('RGBA',(1024,128),CL); out={}; P,cols=FACE[k]; cols=set(cols.split()); ox,oy=n.OFF; face=set().union(*map(poly,P))-LIPS.get(k,set())
    for f in range(8):
        im=n.frame(f); strip.paste(im,(f*128,0)); p=im.load(); T=n.TAG[f]
        S={(x+ox,y+oy+RISE[f]) for x,y in face}; S={v for v in S if T.get(v)=='head' and p[v][3] and HX(p[v]) in cols}
        if k in ('nm','nw'): S|={v for v,t in T.items() if t in ('near-arm','far-arm') and p[v][3] and hand(p[v])}
        out[str(f)]=[list(v) for v in sorted(S)]
    return strip,out
if __name__=='__main__':
    path=R+'tools/walk-tones.json'; t=open(path,encoding='utf8').read(); L=[l.rstrip().rstrip(',') for l in t.rstrip().rstrip('}').rstrip().split('\n')]
    for k in (sys.argv[1].split(',') if len(sys.argv)>1 else NAME):
        im,px=walk(k); im.save(f'{ART}{NAME[k]}.png'); e={"only":[[0,0,1,1]],"span":[-0.35,0.6],"pixels":px}
        L=[l for l in L if not l.startswith(f'  {json.dumps(NAME[k])}:')]+[f'  {json.dumps(NAME[k])}: {json.dumps(e)}']; print(k,[len(v) for v in px.values()])
    t2=L[0]+'\n'+',\n'.join(L[1:])+'\n}\n'; json.loads(t2); open(path,'w',encoding='utf8').write(t2)
