# compose.py: A's walk made to sit, at the walk's full size, from the walk's own layers (../wrath2). Everything keeps its own pixels;
# thigh, knee, raised forearm and fist are only a guide for PixelLab, which draws them in the mask
import math,os,sys
S='/tmp/claude-0/s/948221237035/scratchpad/skins/'; HERE=S+'ride4/'
sys.path[:0]=[S+'wrath2',S+'even']
os.chdir(S+'wrath2')
from PIL import Image
import walk as W, arm, wave
from mend_lib import poly
from hint2 import lum
P=W.parts('A'); os.chdir(HERE)
K=(0,1,6,255); CL=(0,0,0,0); N4=((1,0),(-1,0),(0,1),(0,-1)); N8=[(a,b) for a in (-1,0,1) for b in (-1,0,1) if a or b]
OX,OY=W.OFF['A']; H=lambda h:tuple(int(h[i:i+2],16) for i in (0,2,4))+(255,)
def rows_out(src,n,y0,y1):
    """n whole rows less between y0 and y1; what is below moves up."""
    gone={round(y0+(i+.5)*(y1-y0)/n) for i in range(n)}; out={}
    for (x,y),c in src.items():
        if y in gone: continue
        out[x,y-sum(g<y for g in gone)]=c
    return out
def thigh(P_,light,mid,dark):
    S_=poly(P_); out={}
    for x,y in S_:
        up=min(d for d in range(1,60) if (x,y-d) not in S_); dn=min(d for d in range(1,60) if (x,y+d) not in S_); t=up/(up+dn); out[x,y]=H(light if t<.38 else mid if t<.72 else dark)
    for x,y in S_:
        if any((x+a,y+b) not in S_ for a,b in N4): out[x,y]=K
    return out
def raised(up,fore,sh=(1,0)):
    """The near arm with the upper arm and the forearm at given angles."""
    S0=(arm.SRC['A']['S'][0]+OX+sh[0],arm.SRC['A']['S'][1]+OY+sh[1]); E=arm.pt(S0,up,arm.UP); Wr=arm.pt(E,fore,arm.FO); keep=arm.bones; arm.bones=lambda k,s=None:(S0,E,Wr,(up,fore))
    try: return arm.turn('A',P['arm'],0)
    finally: arm.bones=keep
def compose(short=11,cut=9,shift=4,up=14,fore=84,hairk=5,parts=False):
    C={}; tag={}
    def lay(n,S_):
        for v,c in S_.items():
            if 0<=v[0]<128 and 0<=v[1]<128: C[v]=c; tag[v]=n
    front,inner=P['cloak']; front=W.move(front,OX,OY); cloth=rows_out(front,short,58,99)
    # the cloak falls over the horse's back: its end comes forward a little and the thin tail of the cloud ends sooner
    cloth={v:c for v,c in cloth.items() if not (v[0]<cut and v[1]>90)}; cloth=W.lean(cloth,lambda y:round(shift*max(0,min(1,(y-60)/34))))
    lay('inner',{v:c for v,c in W.move(inner,OX,OY).items() if v[1]<78}); lay('cloak',cloth)
    lay('leg',thigh([(57,74),(67,71),(77,72.6),(85,76),(88,81),(88,89),(83,91),(61,91.4),(53,91),(53,81)],'21304a','18253d','0e1930'))
    boot=Image.open(S+'wrath2/w-A-1.png').load(); B={v:boot[v] for v in poly([(68,99),(84,99),(84,108),(94,116),(94,124),(75,124),(73,110),(68,107)]) if boot[v][3]}
    lay('boot',W.move(B,3,-11))
    body,far,E=P['robe']; lay('robe',rows_out(W.move(body,OX,OY),5,76,98))
    lay('arm',raised(up,fore))
    T=P['still']; lay('still',W.move(T['under'],OX,OY)); lay('hair',W.move(wave.wave('A',T['hair'],hairk),OX,OY)); lay('collar',W.move(T['farc'],OX,OY)); lay('collar',W.move(T['near'],OX+1,OY)); lay('head',W.move(T['head'],OX,OY))
    im=Image.new('RGBA',(128,128),CL); p=im.load()
    for v,c in C.items(): p[v]=c
    H0={v for v,t in tag.items() if t=='hair' or t=='head' and v[1]<30}
    for x,y in [(x,y) for x,y in C if (x,y) not in H0 and lum(p[x,y])>24]:
        for a,b in N4:
            v=(x+a,y+b)
            if 0<=v[0]<128 and 0<=v[1]<128 and not p[v][3]: p[v]=K
    return im,tag
if __name__=='__main__':
    sys.path[:0]=[S+'ride3',S+'ride2']
    from soft import soft
    from ride_finish import horse
    im,tag=compose(); im.save('g-1.png'); print(im.getchannel('A').getbbox())
    def place(q,off):
        o=Image.new('RGBA',(96,104),CL); lost=0; p=q.load(); t=o.load()
        for y in range(q.height):
            for x in range(q.width):
                if p[x,y][3]>=128:
                    v=(x+off[0],y+off[1])
                    if 0<=v[0]<96 and 0<=v[1]<104: t[v]=p[x,y][:3]+(255,)
                    else: lost+=1
        return o,lost
    o,l=place(soft(im,97),(-7,8)); print('rider',o.getchannel('A').getbbox(),'lost',l); o.save('soft-1.png'); h=horse(o); d=Image.open(S+'jezdzcy2/duch-gor-on-2.png').convert('RGBA'); hd=horse(d)
    z=7; w=104*z; A=Image.new('RGB',(w+6+2*(h.width*5+6),126*z),(40,48,34)); g=Image.new('RGBA',(128,128),(40,48,34,255)); g.alpha_composite(im); A.paste(g.convert('RGB').crop((0,0,104,126)).resize((w,126*z),0),(0,0))
    for i,q in enumerate((h,hd)): t=Image.new('RGBA',q.size,(40,48,34,255)); t.alpha_composite(q); A.paste(t.convert('RGB').resize((q.width*5,q.height*5),0),(w+6+i*(h.width*5+6),126*z-q.height*5))
    A.save('v1.png'); print(A.size)
