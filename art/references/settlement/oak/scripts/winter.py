# winter.py: the winter oak: the summer one, PixelLab's snow (558206697) on the clouds and the stone, and the thin snow on boughs and roots laid upon the wood, which stays as it is
import glob
from PIL import Image
from join import poly,STONE
from snow import load,clouds,H,N4,N8,lum,sat,OX,OY,SIZE
from snow2 import SN,paint
OUT=H('22304a')
def build(seed='558206697'):
    im=load(); C=clouds(im); s=Image.new('RGBA',SIZE,(0,0,0,0)); s.paste(im,(OX,OY)); p=s.load(); w,mask,snow,thin=paint(); m=mask.load(); q=Image.open(glob.glob(f'drafts/osada-oak-snow-*-{seed}-0.png')[0]).convert('RGBA').load(); W=s.copy(); t=W.load(); stone=poly([(x+1,y+1) for x,y in STONE])
    crown=set()
    for x,y in snow:
        for a in range(-3,4):
            for b in range(-5,5): crown.add((x+a,y+b))
    for y in range(128):
        for x in range(128):
            v=(x-OX,y-OY)
            if not m[x,y]: continue
            wood=p[x,y][3] and v not in C and v not in snow
            if v in crown and not wood or v in stone and p[x,y][3]: t[x,y]=q[x,y]
    # boughs and roots: snow in place of their upper outline, a new outline above it, a little pale blue on the thick ones
    I=lambda v:0<=v[0]<128 and 0<=v[1]<128; new=[]
    for y in range(40,118):
        for x in range(OX,OX+im.width):
            v=(x-OX,y-OY)
            if 64<=v[0]<=69 and 60<=v[1]<=72: continue                # the trunk's own steep side
            if v in C or v in stone or v in snow or not p[x,y][3] or lum(p[x,y])>=40 or p[x,y-1][3] or t[x,y-1][3]: continue
            flat=sum(not p[x+a,y-1][3] for a in (-1,1)); side=sum(not p[x+a,y][3] for a in (-1,1)); under=0
            while p[x,y+1+under][3] and under<9: under+=1
            if side==2 or flat==0 or under<1: continue
            steep=not p[x-1,y][3] and p[x-1,y+1][3]==0 and p[x-1,y+2][3]==0 or not p[x+1,y][3] and p[x+1,y+1][3]==0 and p[x+1,y+2][3]==0
            if steep: continue
            new.append((x,y,under))
    for x,y,u in new: t[x,y]=SN['W']
    thick={(x,y) for x,y,u in new if u>=6 and lum(p[x,y+1])<150 and (x-OX,y+1-OY) not in C}
    for x,y in thick:
        if (x-1,y) in thick and (x+1,y) in thick: t[x,y+1]=SN['L']
    for x,y,u in new:
        for a,b in ((0,-1),(-1,0),(1,0),(-1,-1),(1,-1)):
            if I((x+a,y+b)) and not t[x+a,y+b][3]: t[x+a,y+b]=OUT
    for y in range(50,85):                         # no grey dots among the leaves
        for x in range(OX,OX+im.width):
            v=(x-OX,y-OY); c=t[x,y]
            if c[3] and C.get(v) and v not in snow and sat(c)<26 and lum(c)>90:
                n=[t[x+a,y+b] for a,b in N8 if t[x+a,y+b][3] and sat(t[x+a,y+b])>60]
                if len(n)>=4: t[x,y]=sorted(n,key=lum)[len(n)//2]
    snowy={SN[k] for k in SN}|{OUT}
    for y in range(128):                            # wood that is not under snow is the summer's own, pixel for pixel
        for x in range(128):
            v=(x-OX,y-OY)
            if p[x,y][3] and v not in C and v not in stone and t[x,y]!=p[x,y] and t[x,y] not in snowy: t[x,y]=p[x,y]
    return s,W,len(new)
if __name__=='__main__':
    s,W,n=build(); print('snowy steps on wood',n); a,b=s.getchannel('A').getbbox(),W.getchannel('A').getbbox(); box=(min(a[0],b[0]),min(a[1],b[1]),max(a[2],b[2]),max(a[3],b[3])); print(a,b,box); s.crop(box).save('oak-summer.png'); W.crop(box).save('oak-winter.png')
    p,q=s.load(),W.load(); print('pixels that differ from summer',sum(p[x,y]!=q[x,y] for y in range(128) for x in range(128)))
    z=8; A=Image.new('RGB',(2*(116*z+6),116*z),(90,90,90))
    for i,(f,bg) in enumerate((('oak-summer.png',(52,128,46,255)),('oak-winter.png',(214,234,250,255)))): im=Image.open(f).convert('RGBA'); g=Image.new('RGBA',(116,116),bg); g.alpha_composite(im,((116-im.width)//2,1)); A.paste(g.convert('RGB').resize((116*z,116*z),0),(i*(116*z+6),0))
    A.save('v1.png')
