# guide2.py: a calm guide for round two: the trunk, roots and stone of round one's second version under four full clouds of round clumps, each in its colour
import glob,math
from PIL import Image
RAMP={'amber':['3a1c04','7a3d06','b8640a','e8921a','ffb930','ffe07a'],'blue':['0c1f4a','1a4488','2a6cc4','4796ec','7cc4ff','c4ebff'],'olive':['1c2a08','3c560e','5f7f17','86a826','b2d040','dcf07c'],'brick':['360808','6e120e','a32318','d23c26','f06a42','ffa878']}
RGB={k:[tuple(int(h[i:i+2],16) for i in (0,2,4)) for h in v] for k,v in RAMP.items()}; N8=[(a,b) for a in (-1,0,1) for b in (-1,0,1) if a or b]
CLOUDS=[('amber',[(22,18,12),(36,12,12),(49,18,11),(14,30,10),(29,27,13),(44,30,12),(53,40,8),(33,41,9)]),
        ('blue',[(94,18,12),(80,12,12),(67,18,11),(102,30,10),(87,27,13),(72,30,12),(63,41,8),(83,41,9)]),
        ('olive',[(12,48,10),(26,50,10),(9,62,9),(21,64,12),(36,60,9),(15,75,8),(29,75,9)]),
        ('brick',[(104,48,10),(90,50,10),(107,62,9),(95,64,12),(80,60,9),(101,75,8),(87,75,9)])]
def cloud(name,C):
    out={}
    for i,(cx,cy,r) in enumerate(C):
        for y in range(int(cy-r)-2,int(cy+r)+3):
            for x in range(int(cx-r)-2,int(cx+r)+3):
                a=math.atan2(y-cy,x-cx); R=r*(1+.07*math.sin(6*a+i*1.7)+.05*math.sin(11*a+i)); d=math.hypot(x-cx,(y-cy)*1.06)
                if d>R: continue
                nx,ny=(x-cx)/R,(y-cy)/R; l=-.55*nx-.83*ny; t=2.6+2.3*l-(1.3 if d>R-1.4 and l<.2 else 0)-(.6 if d>R-2.6 and l<-.1 else 0); out[x,y]=(*RGB[name][max(0,min(5,round(t)))],255)
    return out
def tree():
    im=Image.open(sorted(glob.glob('drafts/oak-1-*-1.png'))[0]).convert('RGBA'); im=im.crop(im.getchannel('A').getbbox()); p=im.load(); W=Image.new('RGBA',(120,118),(0,0,0,0)); q=W.load(); dx,dy=2,10
    for y in range(im.height):
        for x in range(im.width):
            c=p[x,y]
            if not c[3]: continue
            leaf=c[2]>c[0]+12 or c[1]>c[0]+4 and y<72 or c[0]>c[2]+95 or (c[0]>c[1]+70 and y<72) or min(c[:3])>150 and y<72
            if leaf: continue
            if y<72 or not (46<=x<=76 and y>=84): c=tuple(min(255,int(v*k)) for v,k in zip(c[:3],(1.32,1.2,1.12)))+(255,)
            q[x+dx,y+dy]=c
    H=lambda h:(*(int(h[i:i+2],16) for i in (0,2,4)),255); disc=lambda cx,cy,rx,ry:{(x,y) for y in range(int(cy-ry)-1,int(cy+ry)+2) for x in range(int(cx-rx)-1,int(cx+rx)+2) if ((x-cx)/rx)**2+((y-cy)/ry)**2<=1}
    for cx,cy,rx,ry,h in ((60,107.5,17.5,5.2,3),(60,99.5,12.5,4.4,5)):        # a clear pale stone on its step
        top=disc(cx,cy,rx,ry); body={(x,y+k) for x,y in top for k in range(h+1)}
        for x,y in body:
            for u,v in N8:
                if (x+u,y+v) not in body and 0<=y+v<118: q[x+u,y+v]=H('0c0a0a')
        for x,y in body: q[x,y]=H('c9c6b8' if (x,y) in top and x+y*2<cx+cy*2-6 else 'aaa79b' if (x,y) in top else '7d7a72' if x<cx-4 else '5f5c58' if x<cx+7 else '45423f')
    for y,row in enumerate(('.kkkkkkkkkkkkk.','kPPPPPPkPPPPPPk','kPppppPkPppppPk','kPPPPPPkPPPPPPk','kccccccKcccccck','.kkkkkkkkkkkkk.')):
        for x,ch in enumerate(row):
            if ch!='.': q[53+x,96+y]=H({'k':'20120c','K':'20120c','P':'fff6de','p':'c9b48e','c':'8a3a1e'}[ch])
    for n,C in CLOUDS:
        L=cloud(n,[(x+1,y+1,r) for x,y,r in C])
        for (x,y),c in L.items():
            for a,b in N8:
                if (x+a,y+b) not in L and 0<=x+a<120 and 0<=y+b<116: q[x+a,y+b]=(20,10,8,255)
        for (x,y),c in L.items():
            if 0<=x<120 and 0<=y<116: q[x,y]=c
    return W
if __name__=='__main__':
    im=tree(); im.save('oak-guide-2.png'); print(im.getchannel('A').getbbox()); z=7; g=Image.new('RGBA',im.size,(52,128,46,255)); g.alpha_composite(im); g.convert('RGB').resize((120*z,116*z),0).save('v1.png')
