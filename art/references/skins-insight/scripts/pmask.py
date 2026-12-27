# pmask.py: the masks of the four portraits (tools/portrait-masks): skin by the hue inside the face and the hands, brows and eyes and lips by place
import importlib.util,sys
from lib import *
R='../../../../'; sp=importlib.util.spec_from_file_location('pt',R+'tools/portrait-tones.py'); T=importlib.util.module_from_spec(sp); sp.loader.exec_module(T)
warm=lambda c,lo=30:c[0]>c[2]+16 and c[0]>c[1]+8 and lum(c)>lo
D={
 'skin-narrator-male':dict(skin=[([(46,16.6),(54,16.6),(54,24),(46,24)],44),([(45,13),(54,13),(55,17),(55,24),(45,24)],36),([(17,24),(29,24),(30,36),(17,36)],50),([(65,65.6),(72,65.6),(72,74),(65,74)],50)],
      drop=[(x,y) for y in range(13,24) for x in range(51,56) if y<15 or x>=54]+[(52,15),(53,15),(45,17),(45,18)],lips=[(48,21),(49,21),(50,21)],k=[(45,14),(46,14),(47,15),(45,15),(46,15),(51,15),(52,16),(47,16)]),
 'skin-narrator-female':dict(skin=[([(45,17),(47,15.6),(52,15.6),(54,18),(54,26),(52,28),(48,28.4),(46,26),(45,23)],62),([(49.6,27),(52,27),(52,30),(50,30)],62),([(17,30),(29.6,30),(29.6,40),(18,40)],60),([(63,64.6),(71,64.6),(71,73),(63,73)],60)],
      drop=[(45,16),(46,16),(45,17),(45,18),(46,18),(45,19),(45,24),(45,25),(46,25),(53,25),(54,25),(46,26),(53,26),(50,27),(51,27),(52,27)],lips=[(47,24),(48,24),(49,24),(48,25),(49,25)],k=[(45,19),(46,19),(47,19),(50,19),(51,19),(52,19),(47,20)]),
 'skin-system-male':dict(skin=[([(46,22.6),(50,22.6),(50,28),(46,28)],40)],drop=[],lips=[],k=[]),
 'skin-system-female':dict(skin=[([(43,25.6),(50,25.6),(50,32),(43,32)],40)],drop=[(44,30)],lips=[(45,29),(46,29),(47,29)],k=[]),
}
for n,d in D.items():
    p=Image.open(f'{R}src/client/art/portraits/{n}.png').convert('RGBA').load(); S=set()
    for P,lo in d['skin']: S|={v for v in poly(P) if v[0]<96 and p[v][3] and warm(p[v],lo)}
    S-=set(d['drop'])|set(d['lips'])|set(d['k']); T.write_mask(n,{'s':S,'l':set(d['lips']),'k':{v for v in d['k'] if p[v][3]},'t':set()},{'shade':.82} if n=='skin-narrator-male' else {}); print(n,len(S))
