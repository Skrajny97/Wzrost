# the cut feathers of a drawing finished by hand on a wider sheet, as a pattern for the next one
import math,glob,sys
from PIL import Image
S='/tmp/claude-0/s/948221237035/scratchpad/'
def tip(p,x,y,turn,far,wide=4.4):
    """A feather's end from (x, y) on, `far` pixels long in the direction `turn` (degrees), with its glowing eye."""
    c,s=math.cos(math.radians(turn)),math.sin(math.radians(turn)); W,H=138,184
    for yy in range(H):
        for xx in range(W):
            u,v=(xx-x)*c+(yy-y)*s,-(xx-x)*s+(yy-y)*c
            if u<-1 or u>far+1: continue
            half=wide*(1 if u<far-wide*1.5 else math.sqrt(max(0,1-((u-far+wide*1.5)/(wide*1.5))**2)))
            if abs(v)<=half+1 and u<=far+1:
                e=math.hypot((u-far+6)/4.6,v/3.4)
                p[xx,yy]=(3,20,34,255) if abs(v)>half or u>far else (70,45,160,255) if e<.42 else (60,190,180,255) if e<.7 else (214,190,120,255) if e<1 else (30,120,98,255) if v<0 else (52,164,124,255)
def pattern(draft,name,tips):
    i=Image.open(glob.glob(f'{S}invasions/art/drafts/*{draft}.png')[0]).convert('RGBA'); o=Image.new('RGBA',(138,184),(0,0,0,0)); p=o.load()
    for t in tips: tip(p,t[0]+21,t[1]+30,*t[2:])
    o.alpha_composite(i,(21,30)); o.save(f'{S}invwt/art/references/skins/{name}.png'); return o
