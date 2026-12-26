# legs_mm.py: the start frame for the legs of Zmierzchnica, him: no wings, no antennae, no hip plates; long violet thighs up to the belt; arm and trunk green (they are cut out of the frames)
from lib import *
import shade, arm_mm
B=dic(load('mm-fin.png')); T1=dic(load('mm-c1.png')); GREEN=[(0,'020a04'),(.3,'0c3a18'),(.6,'1f7a34'),(1,'54c868')]
def ramp(R,t):
    t=max(0,min(1,t))
    for (a,ca),(b,cb) in zip(R,R[1:]):
        if t<=b: k=(t-a)/(b-a); A,B_=H(ca),H(cb); return tuple(round(A[i]+(B_[i]-A[i])*k) for i in range(3))+(255,)
    return H(R[-1][1])
def build():
    C={}
    head=poly([(38,34),(48,30),(54,30),(56,18),(70,17),(78,22),(78,38),(83,42),(83,52),(74,51),(62,53),(50,53),(38,52)]); C.update({v:c for v,c in B.items() if v in head})
    trunk=poly([(57,48),(80,48),(79,60),(77,70),(59,70),(58,60)]); T={v:c for v,c in T1.items() if v in trunk and v not in C}
    for v,c in T.items(): C[v]=ramp(GREEN,min(1,lum(c)/115))
    D={}; dark=['010005','05030f','0d0a1e','1b1239','241942','2d205a','3e2c69','4a3c75','5a4f86']; V=shade.VIO
    shade.tube(D,(70.6,68),(76.4,92.6),5.6,4.2,dark,.3,.85); shade.tube(D,(77,92),(76.4,98),3.4,3.1,dark,.3,.9)
    shade.tube(D,(65.6,68),(68.6,94),8.2,5.4,V,.30,1,streak=(.20,.78)); shade.tube(D,(70.4,94.6),(70.4,99),4.2,3.9,V,.3,1.1)
    C.update({v:c for v,c in D.items() if v[1]>=69 and v not in C})
    boots={v:c for v,c in B.items() if v in poly([(47,97),(60,96),(62,99),(80,98),(80,110),(82,118),(82,126),(46,126)]) and abs(c[0]-c[2])<24 and (v[1]>=99 or v[0]<62) and not (c[0]>c[2]+14)}
    wing={v for v in boots if v[0]<48 or v[0]<62 and v[1]<98 and c is None}; boots={v:c for v,c in boots.items() if v not in wing}; C.update(boots)
    for v in [v for v in C if v[1]>95 and v[0]<56 and (C[v][0]>C[v][1]+7 or v[0]<51 and lum(C[v])<8 and v[1]>104) or v[1]<19 and v[0]<72 and C[v][0]>150 or v[0]>=74 and v[1]<22 and C[v][0]>150]: C.pop(v)
    for v in [v for v in C if v[0]<51 and v[1]>95]: C.pop(v)
    U,F,E=arm_mm.arm()
    for A in (F,U,E):
        for v,c in A.items():
            if v[1]>=50 and not (v[1]<53 and v in head): C[v]=ramp(GREEN,min(1,lum(c)/115)) if c[:3]!=(1,0,5) else K
    return C
if __name__=='__main__':
    im=pic(build()); specks(im,40); im.save('out/mm-legs-start.png'); import subprocess; subprocess.run(['python3','view.py','out/v1.png','9','out/mm-legs-start.png:8,0,92,126','mm-c1.png:8,0,92,126'])
