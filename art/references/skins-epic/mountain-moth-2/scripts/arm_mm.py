# arm_mm.py: the near arm of Zmierzchnica, him, as a hint: upper arm, elbow cup, long bracer with golden edges, closed gauntlet
from lib import *
import shade
def arm(dx=0,dy=0):
    U,F={},{}; V=shade.VIO
    shade.tube(U,(61,48),(59.4,62),4.9,4.1,V,.30,1.0,streak=(.42,.80))
    shade.tube(F,(59.4,65.5),(62.8,76.4),4.5,3.4,V,.34,1.05,cap=False,streak=(.12,.86))
    for v in seg([(55,65),(59,64),(63,65)]): F[v]=H('d4ba94')
    for v in seg([(59,77),(63,77),(66,75)]): F[v]=H('d4ba94')
    H_={}; shade.tube(H_,(63.4,79.4),(64.2,82.4),3.9,3.6,V,.25,.9)
    for x,y0 in ((62,81),(64,82),(66,82)):        # fingers
        for y in range(y0,y0+3):
            if (x,y) in H_: H_[x,y]=H('1b1239')
    F={**H_,**F}
    E={}; shade.tube(E,(59,63),(59,63.8),3.7,3.7,V,.2,1.1)
    mv=lambda D:{(x+dx,y+dy):c for (x,y),c in D.items()}
    return mv(U),mv(F),mv(E)
if __name__=='__main__':
    B=load('out/skin2-moth-male-bare.png'); p=B.load(); U,F,E=arm()
    for D in (F,U,E): lay(p,D)
    B.save('out/arm-try.png'); import subprocess; subprocess.run(['python3','view.py','out/v1.png','9','out/arm-try.png:8,0,92,126','mm-a3.png:8,0,92,126'])
