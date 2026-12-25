# heads3.py: the last masked pass: the rider's true body (PixelLab's /resize of the walk's own frame) with a pattern of the head at 0.85 of the walk, softly reduced, and the mask in which PixelLab draws the head anew
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art3']
from PIL import Image
from finish3 import inside
CL=(0,0,0,0); H=lambda h:tuple(int(h[i:i+2],16) for i in (0,2,4))+(255,)
def poly(P,w=96,h=104): return {(x,y) for y in range(h) for x in range(w) if inside(P,x+.5,y+.5)}
def layer(f,P,size): 
    im=Image.open(f).convert('RGBA'); p=im.load(); S=poly(P,*size); o=Image.new('RGBA',im.size,CL); q=o.load()
    for v in S:
        if p[v][3]>=128: q[v]=p[v][:3]+(255,)
    return o
def soft_at(im,s,src,dst,size=(96,104)):
    """`im` reduced by s with averaged colours, its point src on dst."""
    k=8; a=im; pm=Image.new('RGBA',a.size); q=pm.load(); p=a.load()
    for y in range(a.height):
        for x in range(a.width): r,g,b,t=p[x,y]; q[x,y]=(r*t//255,g*t//255,b*t//255,t)
    t=pm.transform(size,Image.AFFINE,(1/s,0,src[0]-dst[0]/s,0,1/s,src[1]-dst[1]/s),Image.BILINEAR); q=t.load(); o=Image.new('RGBA',size,CL); u=o.load()
    for y in range(size[1]):
        for x in range(size[0]):
            r,g,b,a_=q[x,y]
            if a_>=128: u[x,y]=(min(255,r*255//a_),min(255,g*255//a_),min(255,b*255//a_),255)
    return o
def grow(S,n,box=(96,104)):
    for _ in range(n): S=S|{(x+a,y+b) for x,y in S for a in (-1,0,1) for b in (-1,0,1)}
    return {v for v in S if 0<=v[0]<box[0] and 0<=v[1]<box[1]}
SET={
 'gm':dict(L=[('../ride2/w-gm-4.png',(128,128),[(43.6,27.6),(56,27.6),(60,24.6),(68,24.6),(67,28),(64,30),(63,34),(60,35.4),(50,33.4),(43.6,33)],(70.5,38)),('hd-male-2.png',(96,104),[(34.6,15),(51,15),(51,40),(48.6,43.2),(45,43.2),(42,41.6),(39,39.4),(37,36.6),(37.4,34),(41.4,33),(42.4,30),(34.6,30)],(46.5,43))],b=(45,38),s=.85,
   old=[(31,14),(50,14),(50,27),(48.4,30),(48.4,37),(46,38.2),(42,38),(39.4,36),(38,35),(35,34),(24,34.6),(24,30),(33,29.6),(34,27),(31,22)],collar=[(20,34.4),(27,34.2),(33,34.8),(38,35.4),(41,38),(46,38),(48,36.8),(53,42),(53,52),(18,52)]),
 'gf':dict(L=[('../ride2/w-gf-4.png',(128,128),[(53.6,35),(56,28),(59,25.6),(68,25.6),(67.4,30),(66.6,33),(66.6,39),(69,42),(70,46),(67.6,46),(64,41),(61,36.4),(56,36)],(71.4,39)),('hd-female-2.png',(96,104),[(30.6,12),(46.4,12),(46.4,38),(44.4,41.8),(40.6,42),(38.4,41),(36.8,38.6),(37.6,33),(40,31.4),(40.4,30),(30.6,30)],(43,41.6))],b=(43.6,38.8),s=.85,
   old=[(30,14),(50,14),(50,27),(48.4,30),(48.4,37),(45.6,39.4),(42,39.4),(41.4,43),(39.6,43),(37,39),(35,37),(32,36.4),(31.6,33),(33,29),(30,24)],collar=[(20,34),(32,33.4),(32.4,36.4),(36,37),(38,40),(40,43),(43,44),(43.6,40),(46,39.2),(49,38.8),(53,44),(53,52),(18,52)]),
 'dm':dict(L=[('epic-full-dm-a.png',(128,128),[(59.4,20),(63,17.6),(73,17.6),(78,21),(78,31),(80,38),(80,47),(78.6,53.6),(75,53.6),(71,48),(70.6,40.4),(66,37),(61,32),(58.4,30),(58.4,25)],(70.6,40.4))],b=(41.6,40.4),s=.82,
   old=[(33.6,28),(37,23.6),(45,23.6),(48.4,26.4),(48.4,37),(50,40),(50,48),(48.6,51.4),(45,51.4),(42.4,46),(41.8,41),(39,38.4),(36,35),(33,33)],collar=[(20,20),(33.4,20),(33.4,33),(36,34.6),(41.6,40.6),(42.6,46.6),(45,52),(48,60),(20,60)]),
}
HINT={  # only hints for PixelLab: four straight upright rays on their band, and where the eye is
 'gm':dict(rays=((34,19),(38,17),(42,16),(46,14)),band=(34,48,24),px={(42,28):'6b7280',(43,28):'6b7280',(44,28):'6b7280',(45,28):'6b7280',(42,30):'3b2016',(43,30):'3b2016',(44,30):'3b2016',(45,30):'3b2016',(43,31):'ffffff',(44,31):'e0a21c',(45,31):'eab087',(42,31):'cb8e71'}),
 'gf':dict(rays=((33,18),(37,17),(41,15),(45,13)),band=(33,47,25),px={(41,30):'6b7280',(42,30):'6b7280',(43,30):'6b7280',(41,32):'120a08',(42,32):'120a08',(43,32):'120a08',(44,32):'120a08',(42,33):'ffffff',(43,33):'e0a21c',(44,33):'eab087',(41,33):'cb8e71',(43,36):'c83a46',(44,36):'c83a46',(43,37):'a81e2a',(44,37):'a81e2a'}),
}
def hint(p,n):
    if n not in HINT: return set()
    F=HINT[n]; x0,x1,y0=F['band']; S=set()
    for y in range(8,y0+3):                       # the soft crown goes, a crisp one stands in its place
        for x in range(x0-3,x1+4):
            c=p[x,y]
            if c[3] and (y<y0-2 or (c[0]>150 and c[0]>c[2]+40) or c[2]>c[0]+30): p[x,y]=CL
    for x in range(x0,x1):
        for k,h in ((0,'fdd84a'),(1,'fff3b4' if x%3 else 'fde77e'),(2,'a0701c')): p[x,y0+k]=H(h); S.add((x,y0+k))
    for x in range(x0+2,x1-3):
        for y in (y0-2,y0-1):
            if y==y0-1 or x0+3<x<x1-5: p[x,y]=H('c9ccd6' if y==y0-1 else '8d909c'); S.add((x,y))
    for a,top in F['rays']:
        for y in range(top,y0): p[a,y]=H('f0b83a' if y%5==4 else 'fdd84a'); p[a+1,y]=H('fffde8' if y<top+6 else 'fff3b4'); S|={(a,y),(a+1,y)}
    for x in range(x0-1,x1+1):                    # no second band under the first
        c=p[x,y0+3]
        if c[3] and c[0]>c[2]+60 and x<x0+7: p[x,y0+3]=H('9a9da8')
        elif c[3] and c[0]>c[2]+60: p[x,y0+3]=H('cb8e71')
    for v,h in F['px'].items(): p[v]=H(h); S.add(v)
    return S
def make(n,body):
    F=SET[n]; im=Image.open(body).convert('RGBA'); p=im.load(); old=poly(F['old']); col=poly(F['collar']); L=Image.new('RGBA',(96,104),CL); [L.alpha_composite(soft_at(layer(f,P,z),F['s'],a,F['b'])) for f,z,P,a in F['L']]; q=L.load(); new={(x,y) for y in range(104) for x in range(96) if q[x,y][3]}
    keep={v for v in col if p[v][3] and v not in new and not (p[v][0]>120 and p[v][0]>p[v][2]+25)}
    for v in old:
        if v not in keep: p[v]=CL
    for v in new: p[v]=q[v]
    new|=hint(p,n)
    M=grow(old|new,1)-keep; M={v for v in M if v not in keep}; return im,M
if __name__=='__main__':
    J=[('gm','97a-1'),('gm','97b-1'),('gf','97a-1'),('gf','97b-2'),('dm','97a-1'),('dm','97b-2')]; z=11; W=Image.new('RGB',(6*(40*z+4),2*(44*z+4)),(90,90,90))
    for i,(n,t) in enumerate(J):
        im,M=make(n,f'p-{n}-{t}.png'); m=Image.new('L',im.size,0)
        for v in M: m.putpixel(v,255)
        im.save(f'epic-face-{n}-{t[2]}.png'); m.save(f'epic-face-{n}-{t[2]}-mask.png'); g=Image.new('RGBA',im.size,(58,66,50,255)); g.alpha_composite(im); g=g.convert('RGB'); W.paste(g.crop((16,12,56,56)).resize((40*z,44*z),0),(i*(40*z+4),0)); u=g.copy()
        for v in M: u.putpixel(v,(255,0,200))
        W.paste(u.crop((16,12,56,56)).resize((40*z,44*z),0),(i*(40*z+4),44*z+4))
    W.save('v1.png'); print(W.size)
