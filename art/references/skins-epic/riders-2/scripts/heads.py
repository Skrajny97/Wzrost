# heads.py: the third pattern of each rider: the head of the accepted walk, uncut and unscaled, standing where the rider mannequin's head is (72 x 108); the crown of Gniew Niebios with four straight upright rays
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art3']
from PIL import Image
from finish3 import inside
H=lambda h:(*(int(h[i:i+2],16) for i in (0,2,4)),255); CL=(0,0,0,0)
poly=lambda P:{(x,y) for y in range(128) for x in range(128) if inside(P,x+.5,y+.5)}
def crown(p):
    """Band and hair stay; the bent rays go and four straight ones stand on the band."""
    for y in range(0,20):
        for x in range(50,82):
            c=p[x,y]
            if c[3]: p[x,y]=CL
    for y in range(20,25):                        # what of the rays leaned over the band
        for x in list(range(50,59))+list(range(76,82)):
            c=p[x,y]
            if c[3] and c[0]>150 and c[2]<230 and c[0]>c[2]+20: p[x,y]=CL
    for x in range(59,76):
        for y in (20,21): p[x,y]=H('fde77e' if y==21 else 'fff3b4')
        for y in (22,23): p[x,y]=H('fff8c8' if (x*3+y)%5 else 'fdd84a')
        p[x,24]=H('a0701c')
    for x0,top in ((59,11),(64,9),(69,8),(74,6)):
        for y in range(top,21):
            p[x0,y]=H('fdd84a') if y>top+1 else CL
            p[x0+1,y]=H('fffde8' if y<18 else 'fff3b4')
        for y in range(top,21):                    # a thin darker side, so that the rays stand apart
            if p[x0+1,y][3] and y>top+2 and x0+2<77 and not p[x0+2,y][3] and y>17: p[x0+2,y]=H('f3b53a')
P={'wrath-of-heavens-male':([(44,27),(58,24),(58,4),(78,4),(78,24),(77,33),(75,38.6),(68,38.6),(64,37),(61,33.4),(56,33),(46,32)],(-31,-2)),
   'wrath-of-heavens-female':([(57,24),(58,4),(78,4),(77,33),(75,38.6),(69,38.6),(69,44),(66.6,44),(63,38),(60,34.4),(54,34.4),(54,29)],(-31,-2)),
   'mountain-spirit-male':([(60,16),(78,16),(78,32),(79,36),(80.4,40),(80.4,47),(78,51),(75,51),(70,47),(67.6,41),(66,39),(63,34),(59,30),(59,21)],(-32,-1)),
   'mountain-spirit-female':([(59,17),(78,17),(78,32),(75.6,37),(70,37.4),(76,44),(77,50),(74,50),(66,38),(62,34),(59,31)],(-31,-1))}
if __name__=='__main__':
    W=Image.new('RGB',(4*(72*7+6),64*7),(90,90,90)); man=Image.open('/tmp/claude-0/s/948221237035/scratchpad/invwt/art/references/riders/mannequin-rider.png').convert('RGBA')
    for i,(n,(Q,(dx,dy))) in enumerate(P.items()):
        im=Image.open(f'w-skin-{n}.png').convert('RGBA'); p=im.load()
        if 'wrath' in n: crown(p)
        S=poly(Q); o=Image.new('RGBA',(72,108),CL); q=o.load()
        for x,y in S:
            if p[x,y][3] and 0<=x+dx<72 and 0<=y+dy<108: q[x+dx,y+dy]=p[x,y]
        o.save(f'epic-head-{n}.png'); g=Image.new('RGBA',(72,108),(58,66,50,255)); m=man.copy(); m.putalpha(m.getchannel('A').point(lambda v:v//3)); g.alpha_composite(m); g.alpha_composite(o); W.paste(g.convert('RGB').crop((0,0,72,64)).resize((72*7,64*7),0),(i*(72*7+6),0)); print(n,o.getchannel('A').getbbox())
    W.save('v1.png')
