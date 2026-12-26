# locks.py: her five locks: read off the still hair (WALK), carried by the walk's own wave at frame 0 and the rider's scale to the ride (RIDE); both shown on the drawings
import sys,os,math
from PIL import Image,ImageDraw
S='/tmp/claude-0/s/948221237035/scratchpad/skins/'
WALK=[
 [(63,29),(58,28.6),(53,27.6),(49,27.4),(46,28.4),(43.4,30),(41.2,31.9),(38.8,33.7),(36.6,35.5),(34.4,37),(31,38.3),(28,37.7),(25,36.3),(21,35.2),(17,34.8),(13,35.7),(10.6,36.6),(8.4,38.6)],
 [(63,30.6),(58,30.8),(54,30.9),(50,31.4),(47,32.3),(44.6,33.7),(42.6,35.2),(41,37.2),(39.4,39.6),(37.2,41.6),(33.4,43),(29.6,42.7),(26.4,41.2),(22,40.1),(17,39.9),(13,40.8),(10,42),(8.4,43.8),(6.8,45.8),(5.7,47.6),(5.5,49.4)],
 [(63,32.2),(58,33.3),(52,34),(48.6,34.9),(46.6,36.4),(45,38.4),(43.6,40.4),(42,42.6),(40,44.8),(37,46.6),(33,47.6),(29,47.2),(25,45.9),(21,44.9),(17,45.5),(14.6,46.5),(13,48.2),(11.6,50.4)],
 [(63,34),(57,35.6),(51,36.8),(48,38.8),(46.6,41.2),(45.4,43.8),(44.4,46.2),(42.6,48.4),(40,50.2),(36.6,51.7),(32.6,52.2),(28.6,51.8),(24.6,50.4),(20.4,49.6),(17,50.2),(15.2,51.4),(14,53),(13.4,54.6),(13.8,56.2),(15.4,56.7)],
 [(63,36),(57,38),(51,39.8),(49,42.6),(48,45.8),(47,49),(45.6,51.8),(43.4,53.7),(40.4,55.4),(36.6,56.6),(32.6,57.2),(28.6,57),(24,56.2),(20.6,56.7),(19.3,57.9),(18.5,59.6)]]
sys.path.insert(0,S+'ride6'); os.chdir(S+'ride6'); sys.argv=['x']
import glass_w_head as H
W=H.GW.B; SC=H.SC if hasattr(H,'SC') else None
def wave(x,y,k=0):
    R=W.RISE; u=max(0,min(1.0,((61-x)*.80+(y-30)*.55)/52)); late=W.rise(k-1.7*u)*(1-.15*u)-R[k]; w=3.0*u**1.15*math.sin(2*math.pi*k/8-3.9*u+.6); return 1.3*u**1.4*math.cos(2*math.pi*k/8-3.0*u),late+w
def at(x,y):
    X,Y=x,y
    for _ in range(12): d=wave(X,Y); X,Y=x+d[0],y+d[1]
    root=(H.GW.HR[0],H.GW.HR[1]+H.GW.U); rr=(H.B_[0]+(root[0]-H.A_[0])*H.SC,H.B_[1]+(root[1]-H.A_[1])*H.SC)
    return rr[0]+(X-H.GW.HR[0])*H.HX_,rr[1]+(Y-H.GW.HR[1])*H.HY_
RIDE=[[tuple(round(v,1) for v in at(*q)) for q in L] for L in WALK]
if __name__=='__main__':
    for n,L in (('WALK',WALK),('RIDE',RIDE)): print(n,'= ['); [print('   ',str(l).replace('.0,',',').replace('.0)',')')+',') for l in L]; print(']')
    for f,L,b,o,z in ((S+'mapy/gher/P.hair.png',WALK,(3,24,66,62),'m1.png',22),(S+'jezdzcy3/zywy-witraz-ona.png',RIDE,(0,28,46,58),'m2.png',28)):
        im=Image.open(f).convert('RGBA'); p=im.load(); T=Image.new('RGB',(b[2]-b[0],b[3]-b[1])); q=T.load()
        for y in range(b[1],b[3]):
            for x in range(b[0],b[2]): c=p[x,y]; q[x-b[0],y-b[1]]=tuple(min(255,int(v*1.7+8)) for v in c[:3]) if c[3] else (74,80,76)
        T=T.resize((T.width*z,T.height*z),0); d=ImageDraw.Draw(T); cols=[(255,60,60),(60,255,60),(255,230,0),(255,0,255),(255,150,0)]
        for l,c in zip(L,cols): d.line([((x-b[0])*z,(y-b[1])*z) for x,y in l],fill=c,width=3)
        T.save(S+'mapy/'+o); print(T.size)
