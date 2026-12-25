# compose.py: the walk's own frame (near arm forward) made to sit, at the walk's full size. Everything the walk has stays its own pixels;
# the thigh, the raised forearm and the shorter ends are only a guide for PixelLab, which draws them in the mask
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art3','/tmp/claude-0/s/948221237035/scratchpad/skins/ride2']
from PIL import Image
from finish3 import inside
R2='/tmp/claude-0/s/948221237035/scratchpad/skins/ride2/'; CL=(0,0,0,0); K=(0,2,5,255); N4=((1,0),(-1,0),(0,1),(0,-1))
H=lambda h:tuple(int(h[i:i+2],16) for i in (0,2,4))+(255,)
poly=lambda P:{(x,y) for y in range(128) for x in range(128) if inside(P,x+.5,y+.5)}
def take(p,P): return {v:p[v] for v in poly(P) if p[v][3]}
def put(p,B,dx=0,dy=0):
    S=set()
    for (x,y),c in B.items():
        v=(x+dx,y+dy)
        if 0<=v[0]<128 and 0<=v[1]<128: p[v]=c; S.add(v)
    return S
def clear(p,P):
    for v in poly(P): p[v]=CL
def shade(p,P,light,mid,dark,lines=None):
    """A thigh: lighter above, darker below, black outline."""
    S=poly(P); 
    for x,y in S:
        up=min(d for d in range(1,60) if (x,y-d) not in S); dn=min(d for d in range(1,60) if (x,y+d) not in S); t=up/(up+dn); p[x,y]=H(light if t<.38 else mid if t<.72 else dark)
    for x,y in S:
        if any((x+a,y+b) not in S for a,b in N4): p[x,y]=K
    return S
def arm(p,src,P,x0,x1,up):
    """The forearm raised level: every column moved up, the farther the higher."""
    S=set()
    for (x,y),c in take(src,P).items():
        k=round(max(0,min(1,(x-x0)/(x1-x0)))*up); p[x,y-k]=c; S.add((x,y-k))
    return S
def grow(S,n):
    for _ in range(n): S=S|{(x+a,y+b) for x,y in S for a in (-1,0,1) for b in (-1,0,1)}
    return S
def only(B,f): return {v:c for v,c in B.items() if f(v,c)}
def trim(p,region,keep):
    """A cloak's end rounded off inside `region`: only what lies in `keep` stays, with a dark outline."""
    R=poly(region); Q=poly(keep)
    for v in R:
        if v not in Q: p[v]=CL
    for x,y in R&Q:
        if p[x,y][3] and any(not p[x+a,y+b][3] for a,b in N4): p[x,y]=K
def dm():
    im=Image.open(R2+'w-dm-4.png').convert('RGBA'); p=im.load(); src=im.copy().load(); clear(p,[(75,57),(82,57),(95,65),(95,77),(83,77),(80,70),(75,68)])
    hip=take(src,[(50,70),(67.5,70),(67.5,76),(60,86.6),(48,88),(47,83)]); leg=take(src,[(74,88),(83,88),(83,106),(94,116),(94,124),(70,124),(70,106),(65,105),(65,99),(68,94),(74,94)])
    blue=lambda v,c: c[2]>c[0]+8 or sum(c[:3])>560 or sum(c[:3])<30
    cape=only(take(src,[(41,83),(36,95),(33.4,107),(34,111),(31,112),(20,103),(20,94),(25,83)]),blue); inner=only(take(src,[(47,58),(53,62),(52,72),(50,84),(45.5,92),(35,96),(36.5,84),(40,74),(43.6,62)]),lambda v,c: c[2]>c[0]+20 or sum(c[:3])<30)
    clear(p,[(46,86),(67,71),(78,71),(100,88),(100,126),(20,126),(20,108),(34,97),(38,92)]); clear(p,[(20,72),(53,72),(53,112),(20,112)])
    put(p,take(src,[(20,72),(40.9,72),(36.6,83.0),(20,83)])); put(p,cape,4,-11); put(p,only(inner,lambda v,c: v[1]<92))
    M=shade(p,[(54,72),(66,70),(77,71.6),(87,74.6),(91,79),(91,87),(85,89.4),(60,90.4),(53,90),(50,87)],'5d694b','385335','1d2b1f'); put(p,hip); L=put(p,leg,9,-13)
    A=arm(p,src,[(75,57),(82,57),(95,65),(95,77),(83,77),(80,70),(75,68)],74,86,12)
    for v in list(A):
        if v[0]<89 and v[1]>[66,66,66,65,65,64,64,64,64,64,64,64,64,64][max(0,min(13,v[0]-75))]: p[v]=CL; A.discard(v)
    return im,M,A,L
def gm():
    im=Image.open(R2+'w-gm-4.png').convert('RGBA'); p=im.load(); src=im.copy().load(); clear(p,[(74,57.6),(82,60),(88,64),(94,66),(94,77),(82,77),(80,72),(74,68)])
    leg=take(src,[(66,96),(84,96),(84,106),(94,115),(94,124),(70,124),(70,106),(66,105)]); coat=take(src,[(50,69),(71,69),(71,71),(69.6,78),(65,86),(58,94),(50,102),(43,102),(38,96),(43,86)])
    clear(p,[(69.6,69),(100,69),(100,126),(20,126),(20,103),(33,100.6),(40,98),(44,103),(50,102),(58,94),(65,86),(69.6,78)])
    M=shade(p,[(60,73),(70,70),(80,71.6),(88,75),(91,80),(91,88),(86,90),(64,90.4),(56,90),(56,80)],'21304a','18253d','0e1930'); L=put(p,leg,9,-13); put(p,coat)
    A=arm(p,src,[(74,57.6),(82,60),(88,64),(94,66),(94,77),(82,77),(80,72),(74,68)],73,85,12)
    trim(p,[(4,68),(24,68),(24,104),(4,104)],[(30,60),(23,69),(17.4,71.4),(14,75),(13,80),(13.4,86),(14,91),(15,97),(17.6,103),(30,104)]); return im,M,A,L
def gf():
    im=Image.open(R2+'w-gf-4.png').convert('RGBA'); p=im.load(); src=im.copy().load(); clear(p,[(74,57.6),(82,60),(88,64),(94,66),(94,76),(82,76),(80,71),(74,67)])
    leg=only(take(src,[(71,92),(83,92),(83,107),(94,117),(94,124),(73,124),(72,108)]),lambda v,c: sum(c[:3])<300 or v[1]>106); up=[(50,70),(69,70),(68.4,78),(64.6,88),(41,88),(44,80)]; low=[(64.6,88),(60,108),(58,111),(36,111),(36,98),(41,98),(44,98),(61.6,98)]
    skirt=take(src,up); hem=take(src,[(61.6,98),(60,108),(58,111),(48,110),(40,101),(38,98)])
    clear(p,[(69,70),(100,70),(100,126),(20,126),(20,111),(27,110),(33,103),(41,88),(64.6,88),(68.4,78)])
    M=shade(p,[(60,73),(70,70.6),(80,72),(88,75),(91,80),(91,87),(86,89),(64,90),(56,90),(56,80)],'484a53','2d2c36','1f1f32'); L=put(p,leg,9,-13); put(p,skirt); put(p,hem,3,-10); end=[(12,99),(20,99),(26,102.4),(33,100),(38,96),(42,92),(44,112),(12,112)]; clear(p,end)
    for x,y in list(poly([(8,90),(44,90),(44,104),(8,104)])):
        if p[x,y][3] and any(not p[x+a,y+b][3] for a,b in N4): p[x,y]=K
    A=arm(p,src,[(74,57.6),(82,60),(88,64),(94,66),(94,76),(82,76),(80,71),(74,67)],73,85,11)
    trim(p,[(6,74),(24,74),(24,103),(6,103)],[(30,66),(22,76),(17,79.6),(14.4,83),(14,88),(15,92),(16,97),(19,101.4),(26,104),(30,104)]); return im,M,A,L
if __name__=='__main__':
    for n,f in (('dm',dm),('gm',gm),('gf',gf)): f()[0].save(f'g-{n}.png')
