# ridelines.py: where the lines of the two birds (effects/bird.py) lie on their rides, by the same steps that made the rides
import sys,math,os
sys.path.insert(0,'/tmp/claude-0/s/948221237035/scratchpad/ptakwt/art/references/skins-epic/effects'); os.environ['SKINS']='/tmp/claude-0/s/948221237035/scratchpad/skins'
import bird as EF
from sitlib import *
import bird_m as BM, bird_w as BW
import bird_m_head as MH, bird_w_head as WH
fin=lambda x,y:(x*SCALE+OFF[0],y*SCALE+OFF[1])
def rnd(L): return [(round(x,1),round(y,1)) for x,y in L]
def thin(L,n): return rnd([L[round(i*(len(L)-1)/n)] for i in range(n+1)])
def quills(M,F,root,at,sx,sy,extra):
    B=M.B; k=2; out=[]
    for name,curve,half,spot in F:
        pts=[(x,y) for x,y,_ in EF.bent(curve,60)]; top=50; tip=B.TIP[name] if not isinstance(B.TIP[name],(tuple,list)) else B.TIP[name][1]; lag=B.LAG[name]; dy=B.RISE[int(k-round(lag*.9))%8]
        lean=lambda y:-round(B.AMP[name]*max(0,(y-top)/(tip-top))**1.25*B.swing(k,lag))
        P=[(x+lean(y)+B.OFF[0],y+B.OFF[1]+dy) for x,y in pts]; P=[(at[0]+(x-root[0])*sx,at[1]+(y-root[1])*sy) for x,y in P]; P=[fin(x,y) for x,y in P]; out.append((name,thin(P,8),round(half*(sx+sy)/2*SCALE,1),spot))
    return out
print('HIS',quills(BM,EF.HIS,BM.ROOT,BM.AT,BM.FAN,BM.FAN,None))
r=(BW.ROOT[0],BW.ROOT[1]+BW.oy); print('HERS',quills(BW,EF.HERS,r,BW.AT,BW.FX,BW.FY,None))
def flowed(lines,f): return [[(x+f(x,y)[0],y+f(x,y)[1]) for x,y in L] for L in lines]
def grabbed(B,name,k):
    """the flow function inside plume(k) or hair(k)"""
    keep=B.flow,B.tidy; got=[]; B.flow=lambda S_,f,*a,**b:(got.append(f),{})[1]; B.tidy=lambda s,*a,**b:s
    try: getattr(B,name)(k)
    finally: B.flow,B.tidy=keep
    return got[0]
head=lambda M,x,y:(M.B_[0]+(x-M.A_[0])*M.SC,M.B_[1]+(y-M.A_[1])*M.SC)
ox,oy=BM.ox,BM.oy; print('PLUMES',[rnd([head(MH,x+ox+BM.hx,y+oy+BM.hy+BM.U) for x,y in L]) for L in flowed(EF.PLUMES,grabbed(BM.B,'plume',5))])
ox,oy=BW.ox,BW.oy; print('CREST',[rnd([head(WH,x+ox,y+oy+BW.U+1) for x,y in L]) for L in flowed(EF.CREST,grabbed(BW.B,'plume',0))])
root=(BW.HR[0]+ox,BW.HR[1]+oy+BW.U); rr=head(WH,*root); print('LOCKS',[rnd([(rr[0]+(x-BW.HR[0])*WH.HX_,rr[1]+(y-BW.HR[1])*WH.HY_) for x,y in L]) for L in flowed(EF.LOCKS,grabbed(BW.B,'hair',0))])
print('FRONT',[rnd([head(WH,x+ox,y+oy+BW.U) for x,y in L]) for L in EF.FRONT]); print('BEHIND',[rnd([head(WH,x+ox,y+oy+BW.U) for x,y in L]) for L in EF.BEHIND])
from PIL import Image
for f,b in (('ptak-z-wyraju-on',(40,28,64,66)),('ptak-z-wyraju-ona',(40,28,64,62))):
    p=Image.open(f'../jezdzcy3/{f}.png').convert('RGBA').load(); print(f)
    for y in list(range(b[1],47))+list(range(52,b[3])):
        print(y,' '.join('%02x%02x%02x'%p[x,y][:3] if p[x,y][3] else '......' for x in range(b[0],b[2])))
