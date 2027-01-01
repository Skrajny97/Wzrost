# layers.py: what is one drawing in all eight frames, each cut from PixelLab's own pictures: the head (mask, face, the hair over the brow), the long hair, the trunk with the shoulder's cap, beads, bandages and rope, the coat with its fire, the rope ends
from first import *
from where import D
FI=first(); f=FI.load(); AD=Image.open(D+'epic15-death-her-armless-1107892055-0.png').convert('RGBA'); a=AD.load()
OLD={'3f2e29':'4a2c1e','f5c6a5':'f0bc96','c28161':'b47a5c','86543e':'88624d','040609':'030304'}
bone=lambda c:c[3] and lum(c)>58 and red(c)<26 and c[0]>=c[2]-2; isskin=lambda c:c[3] and H6(c) in set(SKIN.values()) and lum(c)>44
def A(v): c=a[v]; return HX(OLD[H6(c)]) if H6(c) in OLD else c
# the last column of the hair in every row (behind the mask, the neck, the shoulder and the trunk)
RB={21:67,22:68,23:68,24:69,25:69,26:69,27:70,28:70,29:70,30:69,31:69,32:69,33:69,34:69,35:68,36:68,37:67,38:67,39:67,40:66,41:64,42:64,43:60,44:59,45:58,46:57,47:57,48:57,49:57,50:58,51:63,52:62,53:62,54:63,55:63,56:64,57:64,58:65,59:65,60:64,61:61,62:60,63:59,64:57,65:56,66:55,67:55,68:54,69:53,70:52,71:51,72:49,73:48,74:46,75:46}
HAIR={(x,y):A((x,y)) for y,r in RB.items() for x in range(24,r+1) if a[x,y][3]}
HEADP=poly([(65.6,17),(82,17),(83,30),(82,36.6),(79,39),(78,41),(72.6,41),(70.6,38.4),(69,37),(69,35),(69.9,33),(69.9,24),(68.6,22),(67,21.9),(66,21),(65.6,20)])
HEAD={v:f[v] for v in HEADP if f[v][3] and v not in HAIR}
BELT0,BELT1=64,70
def trunk():
    T={}
    for y in range(37,72):
        for x in range(56,80):
            v=(x,y); c=a[v]
            if not c[3] or v in HEAD or v in HAIR: continue
            if y>=70 and not (bone(c) and x>=72 or lum(c)<20 and x<=70 and y==70): continue
            if y>=68 and x<62 and bone(c): continue
            if y>=59 and x<61 or y>=68 and x<64 and lum(c)<20 and (x-61)<(y-66)*.0+1: continue      # lines of the hair and of the coat
            T[v]=A(v)
    return T
TRUNK=trunk()
def coat():
    C={}
    for y in range(68,111):
        for x in range(20,74):
            v=(x,y); c=a[v]
            if not c[3] or v in HAIR or v in TRUNK: continue
            C[v]=A(v)
    return C
# right of the cloth and of the fire the trousers begin: where they do in every row
CR={68:63,69:66,70:68,71:72,72:71,73:71,74:70,75:70,76:69,77:69,78:69,79:68,80:68,81:67,82:67,83:66,84:65,85:65,86:65,87:64,88:63,89:63,90:62,91:62,92:61,93:60,94:59,95:58,96:58,97:57,98:56,99:54,100:54,101:54,102:53,103:53,104:52,105:51,106:50,107:46,108:45,109:33,110:32}
COAT={v:c for v,c in coat().items() if v[0]<=CR.get(v[1],0) and not (100<=v[1] and v[0]>=40 and red(c)<14 and v[0]<=45 and v[1]>=104)}
ENDP=poly([(69.6,70.6),(75,70.6),(75,69),(78,69),(79,66.6),(82,66.6),(82,71.6),(83.4,71.6),(83.4,82.4),(78,84.6),(71,83.6)])
ENDS={v:f[v] for v in ENDP if bone(f[v]) and v not in TRUNK}
def paint(D,im=None):
    o=im or Image.new('RGBA',(128,128),CL); q=o.load()
    for v,c in D.items(): q[v]=c
    return o
