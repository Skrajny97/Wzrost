# glasswhint.py: second order of the glass woman: a crown of clean glass blades as his, slimmer, and her midnight blue hair streaming in one waving mass
import json
from lib import *
from hairlib import stream
from glasswbase import upper,gown,shift,UP,GO
from row import row
im=Image.new('RGBA',(128,128),CL); p=im.load(); U,G=upper(),gown(); BODY={}
for S,d in ((G['under'],GO),(G['strip'],GO),(G['over'],GO),(U['trunk'],UP),(U['neck'],UP),(U['head'],UP),(U['arm'],UP),(U['paul'],UP)): BODY.update(shift(S,d))
NAVY=[(0,'02030a'),(.14,'070b1a'),(.30,'111830'),(.46,'1d2746'),(.62,'2b3758'),(.78,'43587f'),(.92,'6480a8'),(1,'92abc9')]
def outlined(S,line):
    E={(x+a,y+b) for x,y in S for a,b in N4}-set(S); return {**{v:H(line) for v in E},**S}
HAIR=outlined(stream((62,31),(9,52),3.8,1.5,2.9,6.2,11.6,[(-.80,.24,.90),(-.38,.22,1.05),(.02,.24,.95),(.44,.22,1.02),(.84,.20,.86)],NAVY,strands=5.0,bow=2.0),'02030a')
for v,c in HAIR.items():
    if 0<=v[0]<128 and 0<=v[1]<128 and v[0]<66: p[v]=c
def shard(x0,x1,y,tip,L,R,line,bend=0):
    A=poly([(x0,y),(x0+(tip[0]-x0)*.62+bend-.9,y+(tip[1]-y)*.62),tip,(x1+(tip[0]-x1)*.62+bend+.9,y+(tip[1]-y)*.62),(x1,y)]); m=(x0+x1)/2
    for a,c in A:
        t=(y-c-.5)/(y-tip[1]); mid=m+(tip[0]-m)*t+.1; p[a,c]=lerp(HX(H(L[0])),L[1],1-t) if a+.5<mid else lerp(HX(H(R[0])),R[1],1-t)
    for v in {(a+i,c+j) for a,c in A for i,j in N4}-A:
        if v[1]<=y and 0<=v[1]: p[v]=H(line)
    return A
C=set()
C|=shard(59.2,61.8,32,(50.6,23.4),('e89298','a21b28'),('9a142d','5a081a'),'240506'); C|=shard(60.4,63.2,29.4,(52.8,15.6),('f0a0a8','b02434'),('a2182f','64101f'),'240506'); C|=shard(62.2,65.2,26,(57.0,9.4),('f9b0b4','bd2e3e'),('ae1d33','7a172b'),'240506',-.3)
C|=shard(73.2,75.6,23,(77.8,10.6),('fff7c5','fdd046'),('f7a231','d6541d'),'5b210c'); C|=shard(64.0,67.2,23,(62.6,8.8),('fff7c5','f7a231'),('e77f34','c53c19'),'5b210c'); C|=shard(67.0,70.4,23,(67.4,5.4),('fefbe1','fdd046'),('f69a40','d65c19'),'5b210c'); C|=shard(70.0,74.0,23,(72.6,2.2),('ffffff','ffea91'),('f8b54d','e37c1b'),'5b210c')
for v,c in BODY.items(): p[v]=c
M={(x+a,y+b) for x,y in set(HAIR)|C for a in (-2,-1,0,1,2) for b in (-2,-1,0,1,2)}|poly([(52,2),(80,2),(80,22),(60,30),(50,24)])
M={v for v in M if 0<=v[0]<128 and 0<=v[1]<128 and v not in BODY and not (v[0]>=66 and v[1]>=24)}; save(im,M,'skin2-glass-female-crown'); print(row([im,show('skin2-glass-female-crown'),'w-gm-1.png'],(2,0,96,126),'v1.png',3,8))
STY='pixel art in the same style, the same pixel size, the same colours and the same light as the rest of the picture, seen exactly from the side, facing right. '
T=STY+('Her crown: tall pointed shards of glass standing close together on the brow of the ruby mask, each a clean blade of two flat facets, cream white gold on the one side, deep amber on the other, a thin brown line round it; the second shard from the front the tallest, the others falling away to the back, behind them three slim shards of ruby glass leaning back; no flames, no fur, no noise inside the shards. '
 'Her hair: very long shining midnight blue hair that streams far back in the wind from under the crown, behind her shoulder and her back: one full waving mass with long smooth strands, light steel blue along the crests of the waves, deep blue between, nearly black in the hollows; only near its end it parts into four or five locks that run out in thin curled tips at different heights; lively and light, no sack, no helmet, no straight curtain, no single threads. '
 'The mask, the face, the shards on the shoulder, the arm, the bodice and the gown stay as they are. No sparks, no glow, no background')
if __name__=='__main__':
    im.save('gf-hint.png'); print(len(T)); json.dump({'skin2-glass-female-crown':{'entry':{'tool':'inpaint','input':'art/inputs/walks/skin2-glass-female-crown.png','mask':'art/inputs/walks/skin2-glass-female-crown-mask.png','transparent':True,'prompt':T}}},open('orders/gf2.json','w'),ensure_ascii=False,indent=1)
    open('orders/gf2.txt','w').write('Art order: crown and streaming hair of the new Zywy Witraz, her, in a mask [skip ci]'+SIG)
