# legs_mf.py: the start frame for the legs of Zmierzchnica, her: his, with slim thighs, round hips and narrower boots; her head without the streaming hair; trunk and arm green
from lib import *
import shade, her_mm
from legs_mm import ramp, GREEN
H3=dic(load('mf-h3.png')); FIN=dic(load('mm-fin.png'))
cut=lambda D,pts:{v:D[v] for v in poly(pts) if v in D}
def boots(D): return {v:c for v,c in D.items() if v in poly([(47,97),(60,96),(62,99),(80,98.6),(80,110),(83,118),(83,126),(46,126)]) and abs(c[0]-c[2])<24 and (v[1]>=99 or v[0]<62) and not c[0]>c[2]+14 and v[0]>=51}
def slim(B,k=.90,cx=69):
    near={v:c for v,c in B.items() if v[0]>=62}; far={v:c for v,c in B.items() if v[0]<62}
    return {**far,**place(near,(cx,110),(cx-.6,110),k,1.0,soft=False)}
def build():
    C=cut(H3,[(57,17),(76,17),(77,38),(84,42),(84,51),(74,50),(64,51),(50,53),(43,52),(44,40),(56,38),(57,30)])
    C={v:c for v,c in C.items() if not (v[0]<58 and v[1]<38)}
    T=her_mm.trunk(2)
    for v,c in T.items():
        if v[1]<70 and v not in C and v[1]>48: C[v]=ramp(GREEN,min(1,lum(c)/115)) if lum(c)>6 else K
    D={}; dark=['010005','05030f','0d0a1e','1b1239','241942','2d205a','3e2c69','4a3c75','5a4f86']; V=shade.VIO
    shade.tube(D,(70.6,69),(75.6,92.6),5.4,3.6,dark,.3,.85); shade.tube(D,(76,92),(75.2,98),3.0,2.7,dark,.3,.9)
    shade.tube(D,(65.8,70),(68.6,94),8.0,4.4,V,.30,1,streak=(.20,.78)); shade.tube(D,(69.6,94.6),(69.6,99),3.6,3.3,V,.3,1.1)
    C.update({v:c for v,c in D.items() if v[1]>=69 and v not in C}); C.update(slim(boots(FIN)))
    A=cut(FIN,[(55,50),(65,50),(65,64),(67,75),(70,80),(70,88),(59,88),(57,68),(55,68)]); A=place(A,(60.6,52),(60.8,52),.90,1.0,soft=False)
    C.update({v:ramp(GREEN,min(1,lum(c)/125)) if lum(c)>8 else K for v,c in A.items() if v[1]>=52})
    for v in [v for v in C if v[1]<22 and C[v][0]>150]: C[v]=H('2d2343')
    return C
if __name__=='__main__':
    im=pic(build()); specks(im,12); im.save('out/mf-legs-start.png'); import subprocess; subprocess.run(['python3','view.py','out/v1.png','9','out/mf-legs-start.png:30,10,94,126','mf-h3.png:14,10,94,126'])
