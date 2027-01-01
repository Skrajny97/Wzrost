# layers.py <folder>: every layer of the walk whole, in all eight pictures (<name>-8.png, 1024 x 128, what other layers cover is there too), and the one drawing each is made of (part-<name>.png)
import sys
from walk import *
ORDER=('far-arm','far-leg','near-leg','fire','coat','trunk','far-rope-end','near-rope-end','knot','mane','near-arm','neck','beads','mask')       # from the back to the front
if __name__=='__main__':
    to=sys.argv[1]+'/'; A=[]
    for k in range(8): o={}; frame(k,out=o); A.append(o)
    for n in ORDER:
        F=[]
        for o in A:
            S={}
            for m in ([m for m in o if m.startswith('bead-')] if n=='beads' else [n]): S.update(o.get(m,{}))
            F.append(pic(S))
        sheet(F).save(f'{to}{n}-8.png',optimize=True)
    k,a,b=P['tassels']; beads={}
    for q in P['beads']: beads.update(q)
    for n,S in dict(mask=P['mask'],neck=P['neck'],beads=beads,trunk=P['trunk'],knot=k,**{'near-rope-end':a,'far-rope-end':b},coat=P['coat'],fire=P['fire'],mane=P['mane'],**{'near-arm':P['arm'],'far-arm':P['far']},boot=move(l.BOOT,54,122)).items(): pic({v:c[:3]+(255,) for v,c in S.items()}).save(f'{to}part-{n}.png',optimize=True)
    print(len(ORDER),'layers')
