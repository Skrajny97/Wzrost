# body.py: the walking body for PixelLab: start.png without mane, coat and hanging rope ends, the trousers as PixelLab drew them under the coat (epic14-death-nocoat 1065870876)
from parts import *
M={v:c for v,c in MANE.items() if v not in LINE}
from where import D as DR,INP
NC=Image.open(DR+'epic14-death-nocoat-1065870876-0.png').convert('RGBA'); NCM=Image.open(INP+'walks/epic14-death-nocoat-mask.png').convert('L')
bone=lambda c:c[3] and lum(c)>58 and red(c)<26
# the two rope ends and the front edge of the coat beside them: what hangs from the knot
HANGP=poly([(67.4,68.6),(72,68.6),(74.4,68),(77.6,68.6),(82,68.4),(86.6,80),(87,88),(83,88),(80,84.4),(76,84.4),(74.6,80),(73.4,84.6),(68,84.6),(67.4,80)])
HAND={(x,y) for y in range(64,81) for x in range(79,92) if p[x,y][3] and (skin(p[x,y]) or red(p[x,y])>6 and lum(p[x,y])<60)}; HAND|={(x+a,y+b) for x,y in HAND for a,b in N8 if p[x+a,y+b][3] and lum(p[x+a,y+b])<20}; HAND|=poly([(80,64.6),(87,64.6),(87,71),(83.6,71),(81,70)])      # the far hand and its bandage
def hanging():
    """bone pixels under the knot with their own dark line"""
    H={v:p[v] for v in HANGP if bone(p[v])}
    return H
def body2(hang=True):
    o=without(M,COAT); q=o.load(); n=NC.load()
    for y in range(128):
        for x in range(128):
            if NCM.getpixel((x,y)) and (x,y) not in ARM: q[x,y]=n[x,y] if n[x,y][3] else CL
    for v,c in ARM.items(): q[v]=c
    for y in range(66,74):                     # what was left of the white cloth under the rope
        for x in range(56,68):
            if bone(q[x,y]) and (x,y) not in ARM and y>=68: q[x,y]=HX('121215')
    if hang:
        H=hanging()
        src=88; X1=max(x for x in range(70,96) if p[x,src][3]); row={x:p[x,src] for x in range(64,X1+1)}      # the trousers go on behind the rope ends: the pleats below them led up to the rope, to the front edge of the cloth
        for y in range(69,src):
            xr=80.5+(X1-80.5)*(y-69)/(src-69); w=xr-65
            for x in range(65,90):
                if x>xr+.5 or (x,y) in ARM or (x,y) in HAND: continue
                u=65+round((x-65)*(X1-65)/w); q[x,y]=K if x>xr-.5 else row.get(min(u,X1-1),K)
        for x,y in H:
            if (x<65 or x>80) and y<90: q[x,y]=next((q[a,y] for a in range(x-1,x-8,-1) if q[a,y][3] and (a,y) not in H and lum(q[a,y])<40),K)
        for y in range(69,92):                     # crumbs of the coat's front edge beside the far hand
            for x in range(78,89):
                if (x,y) in HAND: continue
                if q[x,y][3] and bone(q[x,y]): q[x,y]=HX('121215')
    for v in [(x,y) for y in range(128) for x in range(128) if 0<q[x,y][3]<255]: q[v]=q[v][:3]+(255,)
    return o
