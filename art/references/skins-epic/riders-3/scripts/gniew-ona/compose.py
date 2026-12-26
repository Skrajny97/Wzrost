# compose.py: her walk (3570) made to sit, at the walk's full size, from her own layers (../wrath2/walkw.py). Everything keeps its own pixels;
# the gown over the thigh, knee, shin, forearm and fist are only a guide for PixelLab, which draws them in the mask
import os,sys
S='/tmp/claude-0/s/948221237035/scratchpad/skins/'; HERE=S+'ride5/'
sys.path[:0]=[S+'wrath2',S+'even']
os.chdir(S+'wrath2')
from PIL import Image
import walk as W, walkw as WW, arm, wave
from mend_lib import poly,load
from hint2 import lum
from wlayers import at,BACK
P=WW.parts(); g0=load('fin-Wg.png').load(); import importlib.util as _u; _s=_u.spec_from_file_location('ride4_compose',S+'ride4/compose.py'); M4=_u.module_from_spec(_s); _s.loader.exec_module(M4); os.chdir(HERE)
K=(0,1,6,255); CL=(0,0,0,0); N4=((1,0),(-1,0),(0,1),(0,-1)); OX,OY=WW.OX,WW.OY; H=M4.H; rows_out=M4.rows_out; thigh=M4.thigh
def raised(up,fore,sh=(1,0)):
    S0=(arm.SRC['W']['S'][0]+OX+sh[0],arm.SRC['W']['S'][1]+OY+sh[1]); E=arm.pt(S0,up,arm.UP); Wr=arm.pt(E,fore,arm.FO); keep=arm.bones; arm.bones=lambda k,s=None:(S0,E,Wr,(up,fore))
    try: return arm.turn('W',P['arm'],0)
    finally: arm.bones=keep
# the near side of the gown on the horse (canvas): its back edge and its silver front edge
REAR=[(69,56),(74,53.4),(82,51.6),(92,50.6),(100,50.4),(108,51)]
EDGE=[(69,74),(73,78),(76,81),(84,81.4),(88,80),(94,76.6),(100,73.4),(108,69.6)]
BOT=108
TOP=[(56,71.4),(62,70.6),(70,70.6),(76,71.6),(81,74),(85,78)]           # the thigh's upper line under the cloth
LOW=[(52,88),(60,89.4),(70,88.6),(78,87),(82,85)]                          # its lower line: from here the cloth hangs
FOLD=((14,14,33),(23,22,43),(32,31,59),(44,43,75),(59,60,94),(84,86,118),(104,107,138))
def skirt():
    """The gown's own near side (folds, silver edge, golden corner) hanging at the flank from a thigh that shows its shape under the cloth."""
    E0=[(70,72.6),(84,70.6),(92,68.8),(100,67),(108,65.2),(114,64),(121,63)]; out={}
    for y in range(69,BOT+1):
        ys=round(94+max(0,(y-84))/(BOT-84)*26) if y>84 else 94+(y%2); r1,e1=at(REAR,y),at(EDGE,y); r0,e0=at(BACK,ys),at(E0,ys)
        for x in range(int(r1),int(e1)+2):
            c=x+.5
            if not r1<=c<=e1: continue
            if c>e1-1.2: out[x,y]=H('ced1db'); continue
            if c<r1+1: out[x,y]=K; continue
            u=(c-r1)/(e1-r1); q=g0[int(r0+u*(e0-1.2-r0)),ys]; q=q if q[3] and lum(q)>4 and not (lum(q)>150 and u>.9) else H('26254a')
            if 53<c<e1-1 and y>=at(TOP,c)-1 and y<=at(LOW,c)+1:          # the thigh: light above, dark below, two folds from hip to knee
                t=(y-at(TOP,c))/(at(LOW,c)-at(TOP,c)); f=(c*.18+y*.55)%5.2; i=5.2-5.0*max(0,min(1,t))+(.9 if f<1.3 else -.7 if f>4.2 else 0); q=FOLD[max(0,min(6,round(i)))]+(255,)
            elif y<at(TOP,c)-1: q=(32,31,59,255)
            elif at(LOW,c)+1<y<at(LOW,c)+3: q=(14,14,33,255)
            out[x,y]=q
    for x in range(int(at(REAR,BOT))+2,int(at(EDGE,BOT))+1): out[x,BOT]=H('b4b7c4'); out[x,BOT+1]=K
    return out
def compose(up=13,fore=86,hairk=5):
    C={}; tag={}
    def lay(n,S_):
        for v,c in S_.items():
            if 0<=v[0]<128 and 0<=v[1]<128: C[v]=c; tag[v]=n
    front,inner=P['cloak']; cloth=rows_out(W.move(front,OX,OY),11,58,99); cloth={v:c for v,c in cloth.items() if not (v[0]<9 and v[1]>90)}; cloth=W.lean(cloth,lambda y:round(4*max(0,min(1,(y-60)/34))))
    lay('inner',{v:c for v,c in W.move(inner,OX,OY).items() if v[1]<80}); lay('cloak',cloth)
    lay('leg',thigh([(57,75),(67,73),(78,73.4),(85,75.6),(88.4,80),(88.4,88),(84,90),(62,90),(54,89),(54,81)],'2b3a5c','1b2743','0e1930'))
    boot=Image.open(S+'wrath2/w-A-1.png').load(); B={v:boot[v] for v in poly([(68,99),(84,99),(84,108),(94,116),(94,124),(75,124),(73,110),(68,107)]) if boot[v][3]}; X=sorted({x for x,_ in B}); gone=(74,79)
    lay('boot',{(x-sum(g<x for g in gone)+5,y-11):c for (x,y),c in B.items() if x not in gone})
    lay('torso',W.move(P['torso'],OX,OY)); lay('gown',skirt())
    # the brocade lies over her lap: a narrow silver and golden band along the thigh's upper edge
    for x in range(74,86):
        y=round(70.6+(x-74)**1.25*.24)
        if x>=76:
            for j,h in enumerate(('d9dbe4','e0a93f' if x%4 else '3a3b5e','b4b7c4')): C[x,y+j]=H(h); tag[x,y+j]='band'
    lay('arm',raised(up,fore))
    c=1; lay('still',W.move(P['under'],OX,OY)); lay('hair',W.move(wave.wave('A',P['hair'],hairk),OX,OY)); lay('collar',W.move(P['farc'],OX,OY)); lay('collar',W.move(P['near'],OX+c,OY)); lay('head',W.move(P['head'],OX,OY)); lay('lock',W.move(P['flock'],OX,OY)); lay('lock',W.move(P['lock'],OX,OY))
    im=Image.new('RGBA',(128,128),CL); p=im.load()
    for v,q in C.items(): p[v]=q
    H0={v for v,t in tag.items() if t in ('hair','lock') or t=='head' and v[1]<30}
    for x,y in [(x,y) for x,y in C if (x,y) not in H0 and lum(p[x,y])>24]:
        for a,b in N4:
            v=(x+a,y+b)
            if 0<=v[0]<128 and 0<=v[1]<128 and not p[v][3]: p[v]=K
    return im,tag
if __name__=='__main__':
    sys.path[:0]=[S+'ride3',S+'ride2']
    from soft import soft
    from ride_finish import horse
    im,tag=compose(); im.save('g-1.png'); q=soft(im,97).load(); o=Image.new('RGBA',(96,104),CL); t=o.load(); lost=0
    for y in range(97):
        for x in range(97):
            v=(x-7,y+8)
            if q[x,y][3]>=128:
                if 0<=v[0]<96 and 0<=v[1]<104: t[v]=q[x,y][:3]+(255,)
                else: lost+=1
    o.save('soft-1.png'); print('lost',lost,o.getchannel('A').getbbox()); h=horse(o); z=8; w=104*z; A=Image.new('RGB',(w+6+h.width*6,126*z),(40,48,34)); g=Image.new('RGBA',(128,128),(40,48,34,255)); g.alpha_composite(im); A.paste(g.convert('RGB').crop((0,0,104,126)).resize((w,126*z),0),(0,0)); u=Image.new('RGBA',h.size,(40,48,34,255)); u.alpha_composite(h); A.paste(u.convert('RGB').resize((h.width*6,h.height*6),0),(w+6,126*z-h.height*6)); A.save('v1.png'); print(A.size)
