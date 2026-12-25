# the pattern of the second Blood Moon: a greater crescent, a torn cloak to the ground, a long assassin's coat split at the front instead of the evolution's armour
import sys, math, random
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art2','/tmp/claude-0/s/948221237035/scratchpad/skins/art3']
from PIL import Image, ImageDraw
import finish as f
from dragon_pattern import curve, stroke, lerp
hx=f.hx; S=6
def layer(draw):
    big=Image.new('RGBA',(96*S,128*S),(0,0,0,0)); draw(ImageDraw.Draw(big)); small=big.resize((96,128),Image.BOX); p=small.load()
    for y in range(128):
        for x in range(96): c=p[x,y]; p[x,y]=(*[min(255,int(v*255/max(c[3],1))) for v in c[:3]],255) if c[3]>127 else (0,0,0,0)
    return small
s=lambda pts:[(x*S,y*S) for x,y in pts]
def ink(im,col='0e0406'):
    """A dark line round everything that is drawn."""
    p=im.load(); add=[(x,y) for y in range(1,127) for x in range(1,95) if not p[x,y][3] and any(p[x+a,y+b][3] for a,b in ((1,0),(-1,0),(0,1),(0,-1)))]
    for q in add: p[q]=hx(col)
    return im
def crescent():
    im=Image.new('RGBA',(96,128),(0,0,0,0)); p=im.load(); cx=48
    for y in range(128):
        for x in range(96):
            o=math.hypot(x+.5-cx,y+.5-34); i=math.hypot(x+.5-cx,y+.5-25)
            if o<=33 and i>=27:
                t=(i-27)/max(.01,(i-27)+(33-o)); a=math.atan2(y-34,x-cx)          # t 0 on the inner edge, 1 on the outer
                facet=(int((a+7)*7.5)+(t>.5))%3
                p[x,y]=hx('ffb8a8' if t<.13 else 'ff5a50' if t<.3 else ('e8202c','c4121e','d81a26')[facet] if t<.72 else ('9a0c16','b00f1a','860a12')[facet] if t<.9 else '5e060e')
    return ink(im,'2a0305')
def cloak():
    r=random.Random(4); hem=[]
    x=9
    while x<88: hem+= [(x,r.choice([117,120,112,122,115])),(x+r.choice([2.5,3.5,4]),r.choice([104,107,100,109]))]; x+=r.choice([6,7,8])
    left=curve([(36,34),(24,58),(15,86),(9,117)]); right=curve([(61,34),(73,58),(82,86),(89,114)])
    def go(d):
        d.polygon(s(left+hem+right[::-1]),fill=hx('4c0810'))
        for k in range(9):      # folds, lit on their left edge
            a=k/8; top=(38+20*a,40); bot=(11+76*a,116); m=lerp(top,bot,.5)
            L=curve([top,(m[0]+(a-.5)*-6,m[1]),bot]); d.line(s(L),fill=hx('8a0f18' if k%2 else '2c050a'),width=round(S*(2.4 if k%2 else 2)))
    im=layer(go); p=im.load()
    for y in range(98,127):     # the torn ends glow
        for x in range(1,95):
            if p[x,y][3] and not p[x,y+1][3]:
                for j,c in enumerate(('ff7a60','ff3a34','c61322')):
                    if p[x,y-j][3]: p[x,y-j]=hx(c)
    return ink(im)
def coat():
    L=curve([(41,60),(38,78),(33,96),(28,112)]); M=curve([(49,62),(48,80),(45,98),(43,113)]); N=curve([(53,62),(57,80),(61,98),(63,113)]); R=curve([(63,60),(68,78),(73,96),(78,111)])
    def go(d):
        d.polygon(s(L+[(34,109),(37,114)]+M[::-1]),fill=hx('24242a')); d.polygon(s(N+[(69,109),(72,113)]+R[::-1]),fill=hx('24242a'))
        for a,b in ((L,M),(N,R)):
            for t,c in ((.3,'353640'),(.62,'14131c')): d.line(s([lerp(a[i],b[i],t) for i in range(0,len(a)-6,6)]),fill=hx(c),width=2*S)
        d.line(s(M),fill=hx('e8202c'),width=round(1.6*S)); d.line(s(N),fill=hx('e8202c'),width=round(1.6*S))      # the crimson lining shows at the split
        d.polygon(s([(41,58),(63,58),(63,64),(41,64)]),fill=hx('a01018')); d.line(s([(41,61),(63,61)]),fill=hx('5e060e'),width=S)        # a sash
        d.polygon(s([(45,63),(49,63),(48,84),(44,88),(43,82)]),fill=hx('b8141e')); d.line(s([(46.5,64),(45.5,84)]),fill=hx('ff5a50'),width=S)
    return ink(layer(go))
def shoulders():
    """Shoulder guards like two black crescent blades, one over the other."""
    def go(d):
        for sx in (-1,1):
            for k,(dx,dy,l) in enumerate(((0,0,13),(1,5,11))):
                pts=curve([(48+sx*(11+dx),32+dy),(48+sx*(16+dx),30.5+dy),(48+sx*(9+l+dx),22+dy)],12)+curve([(48+sx*(9+l+dx),22+dy),(48+sx*(19+dx),34+dy),(48+sx*(11+dx),38+dy)],12)
                d.polygon(s(pts),fill=hx('1c1d24')); d.line(s(pts[:24]),fill=hx('5a5c68'),width=S); d.line(s(pts[26:]),fill=hx('ff3a34'),width=S)
    return ink(layer(go))
def one():
    man=Image.open('/tmp/claude-0/s/948221237035/scratchpad/skins/ocena3/ksiezyc-A-gra.png').convert('RGBA'); m=man.load()
    # his cloak and his old crescent go; the body, the head and the blades stay (the drawing is 4 px to the right of the draft)
    for y in range(128):
        for x in range(96):
            c=m[x,y]
            if not c[3]: continue
            if y<12 or y<50 and (x<40 or x>74) and c[0]>c[1]*1.7+6: m[x,y]=(0,0,0,0)
            if y>62 and c[0]>c[1]*2+8 and c[0]<170 and not (y<100 and abs((x-6)*-.93+100-y)<5): m[x,y]=(0,0,0,0)
            if y>62 and max(c[:3])<20 and (x<40 or x>76): m[x,y]=(0,0,0,0)
    shift=Image.new('RGBA',(96,128),(0,0,0,0)); shift.paste(man,(-4,0))
    o=crescent(); o.alpha_composite(cloak())
    body=shift; q=body.load()
    # which parts of the body come in front of the coat: the arms, the hands and the blades
    front=body.copy(); g=front.load()
    for y in range(128):
        for x in range(96):
            if g[x,y][3] and y>57 and (41<=x<=63) and not (g[x,y][0]>150 and g[x,y][0]>g[x,y][1]*1.6 and y>70): g[x,y]=(0,0,0,0)
    o.alpha_composite(body); o.alpha_composite(coat()); o.alpha_composite(front); o.alpha_composite(shoulders())
    head=body.crop((30,10,70,42)); h=head.load()
    for y in range(head.height):
        for x in range(head.width):
            c=h[x,y]
            if not (c[3] and (min(c[:3])>90 or (c[0]>150 and c[1]>80) or (4<y<24 and 10<x<24))): h[x,y]=(0,0,0,0)
    o.alpha_composite(head,(30,10)); return o
if __name__=='__main__':
    im=one(); im.save('moon-pattern.png'); g=Image.new('RGBA',im.size,(26,33,20,255)); g.alpha_composite(im); g.convert('RGB').resize((96*9,128*9),0).save('view.png'); print(im.getbbox())
