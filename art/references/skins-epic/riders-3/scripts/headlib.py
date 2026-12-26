# headlib.py: the last masked pass of every new rider: head of the walk at 0.84, the walk's own pixels as a pattern, on the body that /resize made; and the finish: hair tips or feathers from the walk's own pixels, edges, crumbs, reins, sheets, film
from sitlib import *
sys.path[:0]=[S+'wrath2',S+'ride3',S+'ride2',S+'even',S+'art3']
from grid import grid
def hard(f):
    im=Image.open(f).convert('RGBA') if isinstance(f,str) else f.copy(); p=im.load()
    for y in range(im.height):
        for x in range(im.width): p[x,y]=p[x,y][:3]+(255,) if p[x,y][3]>=128 else CL
    return im
def poly96(P): 
    from finish3 import inside
    return {(x,y) for y in range(104) for x in range(96) if inside(P,x+.5,y+.5)}
def votes(src,box,off=OFF,need=.42,n=7,s=SCALE):
    """the walk's own pixels at the rider's size"""
    p=src.load(); out={}
    for y in range(box[1],box[3]):
        for x in range(box[0],box[2]):
            C={}
            for i in range(n):
                for j in range(n):
                    u=int((x-off[0]+(i+.5)/n)/s); v=int((y-off[1]+(j+.5)/n)/s)
                    if 0<=u<src.width and 0<=v<src.height and p[u,v][3]: C[p[u,v]]=C.get(p[u,v],0)+1
            if sum(C.values())>=need*n*n: out[x,y]=max(C,key=lambda c:C[c]*(1.2 if lum(c)>150 else 1))
    return out
def specks(p,least=6,w=96,h=104):
    left={(x,y) for y in range(h) for x in range(w) if p[x,y][3]}
    while left:
        q=left.pop(); G={q}; Q=[q]
        while Q:
            x,y=Q.pop()
            for a,b in N8:
                u=(x+a,y+b)
                if u in left: left.remove(u); G.add(u); Q.append(u)
        if len(G)<least:
            for v in G: p[v]=CL
def reins(p,x,y):
    for i,(a,b) in enumerate(((0,0),(1,0),(2,1),(3,1),(4,2),(5,2),(-1,2),(0,3),(1,3),(2,4),(3,4),(4,5))):
        if not p[x+a,y+b][3]: p[x+a,y+b]=H(('6b4430','4a2d1f')[i%2])
def face_line(p,rows,x0=40,x1=54,top=92,warm=4):
    """the black line before the face, as on the walks"""
    for y in rows:
        X=[x for x in range(x0,x1) if p[x,y][3] and not (p[x,y][2]>p[x,y][0]+warm)]; x=max(X) if X else None
        if x and x<x1-1 and (not p[x+1,y][3] or lum(p[x+1,y])<8):
            if lum(p[x,y])<top: p[x,y]=K
            elif not p[x+1,y][3]: p[x+1,y]=K
def sizes(im,eye):
    p=im.load(); sole=max(y for y in range(104) for x in range(50,70) if p[x,y][3]); print('eye to seat',67-eye[1],'(33.5-35.5) eye to sole',sole-eye[1],'(58.5-61.5) half-clear',sum(im.getchannel('A').histogram()[1:255]),'box',im.getchannel('A').getbbox())

def fill_holes(p,col,most=60,w=96,h=104,box=(0,0,96,104)):
    """gaps that open on no side (between arm, back and cloak) take the dark inside of the cloak"""
    seen={(0,0)}; Q=[(0,0)]
    while Q:
        x,y=Q.pop()
        for a,b in N4:
            v=(x+a,y+b)
            if 0<=v[0]<w and 0<=v[1]<h and v not in seen and not p[v][3]: seen.add(v); Q.append(v)
    left={(x,y) for y in range(box[1],box[3]) for x in range(box[0],box[2]) if not p[x,y][3]}-seen; n=0
    while left:
        q=left.pop(); G=[q]
        for x,y in G:
            for a,b in N4:
                u=(x+a,y+b)
                if u in left: left.remove(u); G.append(u)
        if len(G)<=most:
            for v in G: p[v]=H(col); n+=1
    return n
