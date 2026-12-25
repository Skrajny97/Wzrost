# base9.py: the parts of the women's first drafts put together: the woman's body of one draft under the head and the hair of another
import glob,sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art3']
from PIL import Image
from finish3 import inside
S='/tmp/claude-0/s/948221237035/scratchpad/'; O=S+'invwt/art/inputs/skins/'
rgb=lambda h:(*(int(h[i:i+2],16) for i in (0,2,4)),255); HX=lambda c:'%02x%02x%02x'%c[:3]
lum=lambda c:.3*c[0]+.59*c[1]+.11*c[2]; sat=lambda c:max(c[:3])-min(c[:3]); CL=(0,0,0,0)
N4=((1,0),(-1,0),(0,1),(0,-1)); N8=[(a,c) for a in (-1,0,1) for c in (-1,0,1) if a or c]
g=lambda i,k:Image.open(sorted(glob.glob(f'drafts/{i}-2026*.png'))[k]).convert('RGBA')
def poly(P): return {(x,y) for y in range(128) for x in range(96) if inside(P,x+.5,y+.5)}
def bird(head,k,dx,hair):
    """The body of bird-woman-a 2; her own dark hair and the antennae go, another head with its hair comes."""
    im=g('epic9-bird-woman-a',2); p=im.load(); q=g(head,k).load()
    old=poly([(32,4),(64,4),(64,14),(74,20),(80,30),(84,46),(80,54),(70,52),(69,42),(70,32),(63,30),(57,32),(56,41),(54,44),(52,37),(50,34),(44,34),(43,40),(40,38),(40,18),(34,12)])
    for v in old:
        c=p[v]
        if c[3] and not (c[1]>c[0]+30 and c[1]>c[2]+8 and v[1]>30 and 57<v[0]<71): p[v]=CL
    for v in poly(hair):
        u=(v[0]-dx,v[1])
        if 0<=u[0]<96 and q[u][3]: p[v]=q[u]
    return im
A=dict(head='epic9-bird-woman-a',k=1,dx=2,hair=[(42,13),(60,13),(68,21),(77,25),(82,34),(82,44),(85,47),(84,51),(81,56),(74,55),(77,47),(75,37),(68,32),(59,29),(58,33),(57,44),(54,42),(52,38),(50,36),(46,36),(44,40),(41,38),(41,24)])
B=dict(head='epic9-bird-woman-b',k=0,dx=1,hair=[(41,6),(70,6),(70,14),(62,20),(63,28),(76,31),(83,40),(84,62),(86,66),(84,71),(78,71),(73,62),(71,44),(66,38),(58,34),(58,48),(54,50),(52,40),(50,38),(47,38),(45,42),(41,45),(38,44),(40,36),(41,30)])
MAN=Image.open(S+'skins/ocena7/lucznik-A-gra.png').convert('RGBA').load()
def mask_man(im,dx,dy):
    """The accepted man's falcon mask, pixel by pixel, on her face."""
    p=im.load()
    for y in range(20,29):
        for x in range(44,56):
            c=MAN[x,y]
            if y==28 and c[0]>140 and c[1]>100 and x in (47,): continue
            if y==28 and x in (52,54): continue
            p[x+dx,y+dy]=c
def crest_man(im,dx,dy):
    p=im.load()
    for x,y in poly([(43,5),(66,5),(78,13),(87,29),(87,43),(76,43),(73,36),(68,26),(62,21.4),(57,21.4),(56,19.6),(52,21),(50,23),(47,21),(43,19.4)]):
        u=(x+dx,y+dy)
        if MAN[x,y][3] and 0<=u[0]<96: p[u]=MAN[x,y]
GREEN={'d96f43':'46a16b','9b4128':'1b7a5c','99351d':'176b57','701f0d':'0f4a42','5c150e':'0b342a'}
def emerald(im):
    p=im.load()
    for y in range(18,72):
        for x in range(36,90):
            c=p[x,y]
            if c[3] and HX(c) in GREEN: p[x,y]=rgb(GREEN[HX(c)])
            elif c[3] and c[0]>c[1]*1.7 and c[0]>90 and (x<46 or x>53): p[x,y]=rgb('46a16b' if lum(c)>110 else '1b7a5c' if lum(c)>60 else '0f4a42')
def bird_a():
    im=bird(**B); emerald(im); p=im.load()
    for v in poly([(40,4),(72,4),(72,14),(60,21),(41,21)]): p[v]=CL
    crest_man(im,-1,2); mask_man(im,-1,2)
    for x,c in ((47,'b23c40'),(48,'b23c40'),(49,'cc5a5c')): p[x,32]=rgb(c)
    for x,c in ((47,'e08a7a'),(48,'cc5a5c')): p[x,33]=rgb(c)
    return im
def bird_b():
    im=bird(**B); mask_man(im,-1,2); p=im.load()
    for x,c in ((47,'b23c40'),(48,'b23c40'),(49,'cc5a5c')): p[x,32]=rgb(c)
    for x,c in ((47,'e08a7a'),(48,'cc5a5c')): p[x,33]=rgb(c)
    return im
if __name__=='__main__':
    for n,f in (('bird-A',bird_a),('bird-B',bird_b)): im=f(); im.save(f'b-{n}.png'); print(n,im.getbbox())
