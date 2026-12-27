# syshead.py: patterns of the System's heads in profile, his and hers: black hair, a steel visor over brow and nose with the line of light, a cheek guard, bare mouth and chin
from sysdye import *
HAIR=['05070a','0b1116','121a20','1b252c','28343c']; HERH=['04080b','08131a','0d2129','14353c','1f5559','2e7f80']
STEEL=[(0,'1a2329'),(.3,'2f3942'),(.55,'4a5660'),(.78,'6b7a84'),(1,'9aa9b0')]
SK=dict(l='e5ac93',m='d4a18e',d='b28272',s='8b5945')
def lock(p,P,cols,w=1.0,only=None):
    for i,(x,y) in enumerate(seg(P)):
        if only and (x,y) not in only: continue
        p[x,y]=H(cols[min(len(cols)-1,int(i/ max(1,len(seg(P)))*len(cols)))])
def face(p,dx=0,dy=0,her=False):
    q=lambda P:[(x+dx,y+dy) for x,y in P]
    F=poly(q([(70,28),(78,28),(80.4,30),(78.2,31.4),(79,32.6),(78.4,33.6),(79,34.6),(77.6,35.6),(77.8,37.4),(76,39),(72.4,38.6),(69.4,36.4),(68,33)] if not her else [(70,28),(78,28),(80,30),(78,31.2),(79,32.4),(78.2,33.2),(78.8,34.2),(77.4,35),(77.4,36.6),(75.6,38),(72.4,37.4),(69.4,35.4),(68,33)]))
    for x,y in F: p[x,y]=H(SK['l'] if x-dx>74 and y-dy<37 else SK['m'] if x-dx>71 else SK['d'])
    for v in q([(76,33),(77,33),(78,33)]): p[v]=H(SK['s'] if not her else 'a34f49')
    if her: p[77+dx,34+dy]=H('c9756b')
    p[79+dx,31+dy]=p[78+dx,31+dy]=H(SK['d']); return F
def visor(p,dx=0,dy=0,band=True):
    q=lambda P:[(x+dx,y+dy) for x,y in P]
    V=poly(q([(72.4,18),(75,17.4),(77.6,19.6),(78.8,23),(79.6,26.6),(81.4,29.8),(80,31),(77.4,31),(75,30),(72.6,29.4),(70.6,26.6),(70,23),(70.8,20)]))
    for x,y in V: p[x,y]=ramp(STEEL,.62+.03*(x-dx-74)-.035*(y-dy-22))
    C=poly(q([(70.4,26),(73.4,28.6),(74.4,31),(74,35),(72,38.4),(69.8,37),(68.8,33),(69,29)]))
    for x,y in C: p[x,y]=ramp(STEEL,.50+.06*(x-dx-71)-.02*(y-dy-31))
    if band:
        B=poly(q([(61,24.6),(66,23.6),(70.6,23),(70.8,26),(66,26.6),(61,27.4)]))
        for x,y in B: p[x,y]=ramp(STEEL,.46+.03*(x-dx-66)-.12*(y-dy-25))
    for v in seg(q([(70,20),(69,23),(69,28)])): p[v]=H('0d171c')
    for v in seg(q([(74,30),(75,33),(74,36),(72,39)])): p[v]=H('10191e')
    # the eye: a dark hollow, the light in it
    for v in poly(q([(73.4,25.4),(78.2,25.6),(78.4,28.4),(74.6,28.8),(73,27.2)])): p[v]=H('06090c')
    for i,c in enumerate(('40c0b7','a5fbea','ecfffe')): p[74+i+dx,27+dy]=H(c)
    p[76+dx,26+dy]=H('40c0b7')
    # the line of light down the brow to the nose
    L=q([(75,17),(76,18),(77,19),(77,20),(78,21),(78,22),(78,23),(78,24)])
    for i,v in enumerate(L): p[v]=H(('52d6ce','77f8df','a5fbea','ecfffe','ecfffe','a5fbea','77f8df','52d6ce')[i]); u=(v[0]-1,v[1]); p[u]=H('2e6f70')
    for v in q([(79,28),(80,29)]): p[v]=H('9aa9b0')
    return V|C
def his(p,dx=0,dy=0):
    q=lambda P:[(x+dx,y+dy) for x,y in P]
    N=poly(q([(62.4,31),(70,31),(71,37.4),(62,36.4)]))
    for x,y in N: p[x,y]=H(SK['d'] if x-dx>66 else SK['s'])
    D=poly(q([(60.4,27),(60.8,22),(63,18),(66.4,15.6),(70.6,14.8),(75,16),(77,18.6),(73,19.4),(70.6,21),(69.6,26),(69,31),(66,33.6),(62.6,34.4),(61,31)]))
    for x,y in D:
        u=((x-dx-67.5)*.8+(y-dy-19)*1.0); t=.55-.05*u+.28*(((x-dx)*7+(y-dy)*5+((x-dx)//2)*3)%5/4-.5); p[x,y]=H(HAIR[max(0,min(4,round(t*4)))])
    F=face(p,dx,dy); V=visor(p,dx,dy)
    for v,c in {(66,28):'d4a18e',(67,28):'e5ac93',(68,28):'d4a18e',(66,29):'b28272',(67,29):'8b5945',(68,29):'d4a18e',(66,30):'b28272',(67,30):'d4a18e',(67,31):'b28272'}.items(): p[v[0]+dx,v[1]+dy]=H(c)
    return D|F|V|N
if __name__=='__main__':
    im=load('sm-b1.png'); p=im.load()
    for v in poly([(59.6,13),(83,13),(83,39),(72,40),(68,37),(63,34.6),(59.6,33)]): p[v]=CL
    for v in poly([(64,35),(71,35),(77,38.6),(76,41),(68,41)]): p[v]=H('101e25')
    M=his(p)
    for v in seg([(64,36),(69,39),(75,40)]): p[v]=H('2ea9a5')
    for v in ((30,31),(31,31),(31,32),(32,32)): p[v]=CL
    for g in groups(p)[1:]:
        for v in g: p[v]=CL
    for x,y in M:
        for a,b in N4:
            v=(x+a,y+b)
            if v not in M and not p[v][3]: p[v]=K
    im.save('sm-p2.png')
    from grid import grid
    print(grid(['sm-b1.png',im],(56,10,86,44),'b.png',26))
