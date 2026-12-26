import sys
from lib import *
from join_mm import join
import arm_mm
im=join(2,3,1); im.save('mm-c1.png'); p=im.load(); U,F,E=arm_mm.arm(); fur=lambda c:c[0]>c[2]+18 and lum(c)>60; A={**F,**U,**E}; SRC=dic(im)
A={v:c for v,c in A.items() if v[1]>=50 and not (v[1]<53 and v in SRC and fur(SRC[v]))}
lay(p,A); M={(x+a,y+b) for x,y in A for a in (-1,0,1) for b in (-1,0,1)}; M={v for v in M if v[1]>=50 and not (v[1]<54 and v in SRC and fur(SRC[v]))}
im.save('out/skin2-moth-male-arm.png'); save_mask(M,'out/skin2-moth-male-arm-mask.png'); show_mask(im,M,'out/show-arm.png')
