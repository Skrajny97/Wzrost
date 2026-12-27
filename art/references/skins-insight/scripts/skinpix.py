# skinpix.py: the four walks as strips and the four riders into the game's folders, and which of their pixels are skin (tools/walk-tones.json, tools/rider-tones.json): the layers say it, colours only part skin from hair, gold and lips
import json,re,sys
from lib import *
import nmwalk,nwwalk,smwalk,swwalk
from walklib import RISE
R='../../../../'; ART=R+'src/client/art/'
NAME=dict(nm='skin-narrator-male',nw='skin-narrator-female',sm='skin-system-male',sw='skin-system-female'); MOD=dict(nm=nmwalk,nw=nwwalk,sm=smwalk,sw=swwalk)
red=lambda c:c[0]-c[1]; blue=lambda c:c[0]-c[2]
hand=lambda c:red(c)>=16 and blue(c)>=22 and lum(c)>30 and HX(c) not in ('6b4430','4a2d1f','6b432f')
FACE=dict(nm=([(70,26),(80,26),(80,42.6),(70,42.6)],lambda c:red(c)>=37 and lum(c)>45 or HX(c)=='5c3f2e'),
          nw=([(71,26),(80,26),(80,40.8),(70,40.8),(70,31)],lambda c:(red(c)>=44 and blue(c)<90 and c[0]>150 or HX(c) in ('836a54','675037','c8b49b')) and HX(c)!='9f584b'),
          sm=([(63,27),(79,27),(79,42),(66,42),(62,37)],lambda c:red(c)>=38 and lum(c)>80),
          sw=([(70,31),(78,31),(78,40),(70,40)],lambda c:red(c)>=38 and lum(c)>80 and HX(c) not in ('c4746a','b65c58','dc8a7a')))
RFACE=dict(nm=([(45,29),(54,29),(54,43),(45,43)],lambda c:red(c)>=37 and lum(c)>45),
           nw=([(44.6,28.6),(54,28.6),(54,41),(44.6,41)],lambda c:red(c)>=40 and c[0]>=0x90 and HX(c) not in ('b28149','9d6c3e','c08c56','d19f66','dba963','d89c67','dc9684')),
           sm=([(38,31),(54,31),(54,43),(38,43)],lambda c:red(c)>=36 and lum(c)>70),
           sw=([(43,34),(53,34),(53,42),(43,42)],lambda c:red(c)>=36 and lum(c)>80 and not (c[1]<120 and c[0]>170)))
RHAND=dict(nm=[(50.6,54),(59.4,54),(59.4,65),(50.6,65)],nw=[(50,53),(59,53),(59,61),(50,61)])
def walk(k):
    m=MOD[k]; strip=Image.new('RGBA',(1024,128),CL); out={}; P,ok=FACE[k]
    for f in range(8):
        im=m.frame(f); strip.paste(im,(f*128,0)); p=im.load(); T=m.TAG[f]; dy=RISE[f]; face={(x,y+dy) for x,y in poly(P)}
        S={v for v in face if p[v][3] and T.get(v) in ('head','throat') and ok(p[v])}
        if k=='nw': S|={(x,y+dy) for x,y in ((71,38),(72,38),(71,39),(75,29))}      # the shade under her jaw, a point of the brow
        if k in ('nm','nw'): S|={v for v,t in T.items() if t in ('near-arm','far-arm') and p[v][3] and hand(p[v])}
        out[str(f)]=[list(v) for v in sorted(S)]
    return strip,out
def ride(k):
    from rcompose import rider
    im=rider(k); p=im.load(); P,ok=RFACE[k]; S={v for v in poly(P) if p[v][3] and ok(p[v])}
    if k=='nw': S-={(51,37)}                       # her lips keep their colour
    if k in RHAND: S|={v for v in poly(RHAND[k]) if p[v][3] and hand(p[v])}
    return im,{'0':[list(v) for v in sorted(S)]}
if __name__=='__main__':
    only=sys.argv[1].split(',') if len(sys.argv)>1 else list(NAME)
    for path,make,folder in ((R+'tools/walk-tones.json',walk,'walkers'),(R+'tools/rider-tones.json',ride,'riders')):
        t=open(path,encoding='utf8').read(); L=[l.rstrip().rstrip(',') for l in t.rstrip().rstrip('}').rstrip().split('\n')]
        for k in only:
            im,px=make(k); im.save(f'{ART}{folder}/{NAME[k]}.png'); e={"only":[[0,0,1,1]],"span":[-0.35,0.6],"pixels":px}
            if folder=='riders' and k in RHAND: e['rims_below']=.85                     # the reins stay leather
            L=[l for l in L if not l.startswith(f'  {json.dumps(NAME[k])}:')]+[f'  {json.dumps(NAME[k])}: {json.dumps(e)}']; print(folder,k,[len(v) for v in px.values()])
        t2=L[0]+'\n'+',\n'.join(L[1:])+'\n}\n'; json.loads(t2); open(path,'w',encoding='utf8').write(t2)
