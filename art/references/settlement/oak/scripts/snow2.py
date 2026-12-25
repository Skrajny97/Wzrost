# snow2.py: paints a plain snow guide over the summer oak and makes the mask PixelLab may draw in
import math
from PIL import Image
from snow import load,clouds,H,N4,N8,lum,sat,OX,OY,SIZE
SN={'W':H('ffffff'),'L':H('dcecfb'),'M':H('b9d2f0'),'D':H('8fa9d2'),'E':H('5d719e'),'O':H('22304a')}
SHAPE={'amber':(33,22,29,22,9.5,2,-.10),'blue':(79,24,23,21,9,1,-.12),'olive':(20.5,54,21,16.5,8.5,3,-.16),'brick':(91,54,21,17,8.5,2,-.16)}
WOOD_NO=[(44,84),(79,84),(79,110),(44,110)]
def cap(C,k):
    """The snow on one cloud: from two pixels over its outline down to a rounded, hanging edge a little above its middle."""
    cx,cy,rx,ry,w,x0,v=SHAPE[k]; own={q for q,n in C.items() if n==k}; S={}
    for x in range(int(cx-rx),int(cx+rx)+1):
        col=[y for (a,y) in own if a==x]
        if not col: continue
        top=min(col); u=(x-cx)/rx; e=cy+ry*(v-.50*u*u*abs(u)**.4)+3.4*abs(math.sin(math.pi*(x-x0)/w))-1.2
        if e-top<2: continue
        t=top-(2 if abs(u)<.72 else 1)
        for y in range(t,int(round(e))+1): S[x,y]=(e-y,u)
    return S,own
def paint():
    im=load(); C=clouds(im); W=Image.new('RGBA',SIZE,(0,0,0,0)); W.paste(im,(OX,OY)); q=W.load(); mask=set(); snow={}
    order=['amber','blue','olive','brick']
    for k in order:
        S,own=cap(C,k)
        for (x,y),(d,u) in S.items():
            o=C.get((x,y))
            if o and o!=k and order.index(o)>order.index(k): continue                       # a cloud in front stays in front
            if not o and (x,y) in {(a,b) for a,b in ()}: continue
            snow[x,y]=k
        for (x,y) in [v for v in snow if snow[v]==k]:
            d,u=S[x,y]; t='M' if d<1.2 else 'L' if d<3.2+1.6*max(0,u) or u>.62 and d<7 else 'W'; q[x+OX,y+OY]=SN[t]
    edge={}
    for (x,y),k in snow.items():
        for a,b in N8:
            v=(x+a,y+b)
            if v not in snow and v not in C and not q[v[0]+OX,v[1]+OY][3]: edge[v]=1
    for x,y in edge: q[x+OX,y+OY]=SN['O']
    p=im.load(); thin={}
    from join import poly
    ST=poly([(42,85.4),(51,86),(69,86),(78,88),(78,111),(42,111)]); 
    for y in range(1,im.height):                                                        # boughs and roots: the snow lies under their upper outline
        for x in range(im.width):
            if not p[x,y][3] or (x,y) in C or (x,y) in ST: continue
            if p[x,y-1][3] or lum(p[x,y])>=40: continue
            if (x,y-1) in snow: continue
            left=(x-1,y) in C or x>0 and not p[x-1,y][3]; run=sum(p[x+i,y-1][3]==0 for i in (-1,1) if 0<=x+i<im.width)
            if run<1: continue
            for i,t in ((1,'W'),(2,'L')):
                if y+i<im.height and p[x,y+i][3] and lum(p[x,y+i])>=(26 if i==1 else 40) and (x,y+i) not in C: thin[x,y+i]=t
    for (x,y),t in thin.items(): q[x+OX,y+OY]=SN[t]
    for x,y in ST:                                                                       # the stone: its table round the book and the ring of its step
        if not (0<=x<im.width and y<im.height and p[x,y][3]): continue
        c=p[x,y]; book=53<=x<=66 and y<=95
        if not book and lum(c)>150 and sat(c)<80: q[x+OX,y+OY]=SN['W' if lum(c)>185 or x<58 else 'L']; thin[x,y]='W'
    for v in snow:
        for a in range(-2,3):
            for b in range(-4,4): mask.add((v[0]+a,v[1]+b))
    for v in thin:
        for a in range(-1,2):
            for b in range(-1,2): mask.add((v[0]+a,v[1]+b))
    keep={v for v in C if C[v]}; M=Image.new('L',SIZE,0); m=M.load()
    for x,y in mask:
        if 0<=x+OX<SIZE[0] and 0<=y+OY<SIZE[1]:
            if (x,y) in ST and 53<=x<=66 and 87<=y<=94: continue                           # the book stays
            m[x+OX,y+OY]=255
    return W,M,snow,thin
if __name__=='__main__':
    W,M,snow,thin=paint(); W.save('winter-guide.png'); M.save('winter-mask.png'); print('snow',len(snow),'thin',len(thin),'mask',sum(1 for v in M.get_flattened_data() if v)); z=7
    A=Image.new('RGB',(2*(128*z+6),124*z),(90,90,90)); g=Image.new('RGBA',SIZE,(214,234,250,255)); g.alpha_composite(W); A.paste(g.convert('RGB').resize((128*z,128*z),0),(0,0)); s=Image.new('RGBA',SIZE,(214,234,250,255)); s.alpha_composite(W); t=s.load(); m=M.load()
    for y in range(128):
        for x in range(128):
            if m[x,y]: t[x,y]=(255,0,200,255)
    A.paste(s.convert('RGB').resize((128*z,128*z),0),(128*z+6,0)); A.save('v1.png')
