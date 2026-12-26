# fin.py: his rider finished: PixelLab's body (resize), head and bolt from their masks; only edges, crumbs, the hair's thin tips (from the walk's own strands) and the short reins are set here, no feature of the face
import os,sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/ride3','/tmp/claude-0/s/948221237035/scratchpad/skins/ride2','/tmp/claude-0/s/948221237035/scratchpad/skins/wrath2']
from PIL import Image
from heads3 import poly
from grid import grid
CL=(0,0,0,0); K=(0,1,6,255); H=lambda h:tuple(int(h[i:i+2],16) for i in (0,2,4))+(255,); N4=((1,0),(-1,0),(0,1),(0,-1)); N8=[(a,b) for a in (-1,0,1) for b in (-1,0,1) if a or b]
lum=lambda c:(3*c[0]+6*c[1]+c[2])/10; S=.7578; OFF=(-7,8)
def hard(f):
    im=Image.open(f).convert('RGBA'); p=im.load()
    for y in range(im.height):
        for x in range(im.width): p[x,y]=p[x,y][:3]+(255,) if p[x,y][3]>=128 else CL
    return im
def votes(src,box,need=.42,n=7):
    """The walk's own pixels at the rider's size: every place takes the colour that fills most of it."""
    p=src.load(); out={}
    for y in range(box[1],box[3]):
        for x in range(box[0],box[2]):
            C={}
            for i in range(n):
                for j in range(n):
                    u=int((x-OFF[0]+(i+.5)/n)/S); v=int((y-OFF[1]+(j+.5)/n)/S)
                    if 0<=u<128 and 0<=v<128 and p[u,v][3]: C[p[u,v]]=C.get(p[u,v],0)+1
            if sum(C.values())>=need*n*n: out[x,y]=max(C,key=lambda c:C[c]*(1.15 if lum(c)>150 else 1))
    return out
def finish(face,bolt,drop=1):
    im=hard('p-wm.png'); p=im.load(); w=hard('full-wm-3.png')
    # the bolt with its cloth
    m=Image.open('epic-wm-bolt-mask.png').load(); b=hard(bolt).load()
    for y in range(104):
        for x in range(96):
            if m[x,y]: p[x,y]=b[x,y]
    # the hair's tips
    T=votes(w,(0,20,17,52))
    for y in range(20,52):
        for x in range(0,17): p[x,y]=T.get((x,y),CL)
    # head: drawn a pixel too high for the rule of the riders, so the whole block goes down under the collar's edge
    h=hard(face).load(); mh=Image.open('epic-wm-head-mask.png').load(); body=im.copy().load(); M={(x,y) for y in range(104) for x in range(96) if mh[x,y]}
    for v in M: p[v]=CL
    for x,y in M:
        if h[x,y][3] and y+drop<104: p[x,y+drop]=h[x,y]
    collar=poly([(22,35),(31,35),(39,35.4),(42,39.6),(46,44),(48,46),(50,50),(22,50)])
    for v in collar:
        c=body[v]
        if c[3] and not (c[0]>120 and c[0]>c[2]+25) and v[0]<45 and (lum(p[v])<1 or not p[v][3] or v[1]>=42): p[v]=c
    return im
def polish(im):
    p=im.load()
    for y in range(27,31):                        # the forehead stays clean: two stray lights
        for x in range(43,49):
            c=p[x,y]
            if c[3] and c[0]>235 and c[1]>200 and c[0]-c[2]>40: p[x,y]=p[x+1,y] if p[x+1,y][0]<240 else H('eab087')
    for y in range(28,41):                        # the black line before the face, as on the walk
        X=[x for x in range(40,54) if p[x,y][3] and not (p[x,y][2]>p[x,y][0]+4)]
        x=max(X) if X else None
        if x and x<52 and (not p[x+1,y][3] or lum(p[x+1,y])<8):
            if lum(p[x,y])<92: p[x,y]=K
            elif not p[x+1,y][3]: p[x+1,y]=K
    for v,hx in {(49,48):'a9abb4',(49,49):'8e90a0',(32,80):'7a7c88'}.items():
        if p[v][3]: p[v]=H(hx)
    for x in range(8,20):                          # crumbs under the cloud
        if p[x,91][3] and lum(p[x,91])>60 and not p[x,92][3]: p[x,91]=K
    for y in range(47,53):                        # the embroidery in the walk's own gold
        for x in range(42,51):
            c=p[x,y]
            if c[3] and c[0]>c[2]+22 and lum(c)>80: p[x,y]=H('ffd25e' if lum(c)>205 else 'f0b83a' if lum(c)>160 else 'b27a24')
    left={(x,y) for y in range(104) for x in range(96) if p[x,y][3]}
    while left:
        q=left.pop(); G={q}; Q=[q]
        while Q:
            x,y=Q.pop()
            for a,b in N8:
                u=(x+a,y+b)
                if u in left: left.remove(u); G.add(u); Q.append(u)
        if len(G)<6:
            for v in G: p[v]=CL
    x,y=62,55
    for i,(a,b) in enumerate(((0,0),(1,0),(2,1),(3,1),(4,2),(5,2),(-1,2),(0,3),(1,3),(2,4),(3,4),(4,5))):      # the reins, as the accepted riders hold them
        if not p[x+a,y+b][3]: p[x+a,y+b]=H(('6b4430','4a2d1f')[i%2])
    return im
if __name__=='__main__':
    F=sys.argv[1:] or ['epic-wm-head.png','epic-wm-bolt.png']; im=polish(finish(F[0],F[1])); im.save('z-wm.png'); print(im.getchannel('A').getbbox(),'colours',len(set(im.get_flattened_data())))
    print(grid(['z-wm.png','p-wm.png'],(0,6,70,98),13,'v1.png',2))
