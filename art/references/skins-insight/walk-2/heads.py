# heads.py: the size of a head on a walk: top of hair, hood or helmet (crowns, horns, plumes and feelers left out), under the chin, back and front at the row of the eye, sole. Read off the pictures and drawn over them to be checked.
import json,sys
from PIL import Image,ImageDraw
import os
D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../../../src/client/art/walkers/')
# name: top row, chin row, back column, front column (nose left out), row of the eye; rows and columns with their dark outline
M={
 'skin-wrath-of-heavens-male':(22,41,57,74,32),'skin-wrath-of-heavens-female':(22,41,58,74,32),
 'skin-mountain-spirit-male':(20,40,53,70,32),'skin-mountain-spirit-female':(17,39,55,73,30),
 'skin-moth-male':(18,39,54,74,28),'skin-moth-female':(16,39,56,73,29),
 'skin-bird-of-vyraj-male':(20,41,58,75,28),'skin-bird-of-vyraj-female':(20,40,58,75,28),
 'necromancer-male':(18,38,57,78,29),'soul-reaper-male':(13,35,57,79,29),'assassin-male':(16,38,55,75,28),
 'skin-gods-mage-male':(19,40,58,76,31),'skin-gods-mage-female':(17,38,56,74,29),'skin-paladin-male':(16,40,54,78,30),'skin-paladin-female':(15,38,53,75,28)}
# the knights in plate that were accepted before
KN={'bastion-male':(19,37,60,75,29),'heaven-sword-male':(20,37,59,74,28),'heaven-avenger-male':(20,37,58,73,29),'seraph-male':(19,37,57,73,28),'gods-champion-male':(19,39,57,74,29),'colossus-male':(19,39,60,75,29),'world-shield-female':(18,37,59,76,30)}
# the four of Autorski Wgląd
NEW={'skin-narrator-male':(17,37,60,78,28),'skin-narrator-female':(17,38,55,76,29),'skin-system-male':(18,37,59,76,28),'skin-system-female':(19,37,59,76,29)}
def fr(n): return Image.open(f'{D}{n}-light.png').convert('RGBA').crop((0,0,128,128))
def row(n,m): t,c,b,f,e=m; H=c-t+1; W=f-b+1; L=fr(n).getbbox()[3]-t; return H,W,L,100*H/L,100*W/L
def sheet(M,out,z=7,box=(46,2,90,62),cols=6,get=fr):
    w,h=(box[2]-box[0])*z,(box[3]-box[1])*z; R=-(-len(M)//cols); o=Image.new('RGB',(cols*(w+4),R*(h+16)),(20,20,20)); d=ImageDraw.Draw(o)
    for i,(n,m) in enumerate(M.items()):
        x0,y0=(i%cols)*(w+4),(i//cols)*(h+16)+12; g=Image.new('RGBA',(128,128),(78,92,72,255)); g.alpha_composite(get(n)); o.paste(g.convert('RGB').crop(box).resize((w,h),0),(x0,y0)); t,c,b,f,e=m; X=lambda x:x0+(x-box[0])*z; Y=lambda y:y0+(y-box[1])*z
        for y in (Y(t),Y(c+1)): d.line([(x0,y),(x0+w,y)],fill=(255,60,60))
        for x in (X(b),X(f+1)): d.line([(x,Y(t)),(x,Y(c+1))],fill=(255,220,0))
        d.line([(X(b),Y(e)+z//2),(X(f+1),Y(e)+z//2)],fill=(80,220,255)); d.text((x0+2,y0-12),n.replace('skin-',''),fill=(255,255,170))
    o.save(out); return o.size
if __name__=='__main__':
    for name,T in (('accepted',{**M,**KN}),('new',NEW)):
        R=[row(n,m) for n,m in T.items()]; print(name); [print(f'  {n:30} H %d W %d figure %d  H %% %.1f  W %% %.1f'%r) for n,r in zip(T,R)]
        print('  H %.1f-%.1f  W %.1f-%.1f'%(min(r[3] for r in R),max(r[3] for r in R),min(r[4] for r in R),max(r[4] for r in R)))
