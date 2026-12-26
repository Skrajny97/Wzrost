# birdf2.py: second order of the bird woman: a tall crest that sweeps back and curls up at its tips, and the copper hair streaming in waves
import json
from lib import *
from hairlib import lock,stream
from row import row
im=load('bf-a3.png'); p=im.load(); src=im.copy().load(); red=lambda c:c[0]>c[1]*1.7 and c[0]>c[2]*1.5 and lum(c)>8
OLDP=poly([(24,4),(60,4),(78,12),(78,19.6),(72,20),(66,19),(61.6,19),(61.6,25),(58,26),(50,26),(44,36),(36,42),(28,44),(24,34)])
OLDH=poly([(20,24),(60,24),(61.4,30),(60,36.6),(54,37),(48.6,41),(49,46),(50.4,50),(50,56),(48,58),(47,66),(44,74),(20,76)])
for v in OLDP|OLDH:
    c=p[v]
    if v[0]>47 and v[1]>49 and not red(c): continue
    p[v]=CL
for v in poly([(56,54),(60,54),(60,63),(56,63)]):
    if red(p[v]): p[v]=CL
COP=[(0,'1a0602'),(.14,'3a0d06'),(.30,'5e180a'),(.46,'8a2c17'),(.62,'b44a2a'),(.78,'dd6942'),(.92,'ef9464'),(1,'f8bb90')]
GR=[(0,'041a1a'),(.2,'0b342a'),(.4,'175c4b'),(.55,'1c8c6c'),(.68,'399c51'),(.84,'74c178'),(1,'c4cb97')]
def outlined(S,line):
    E={(x+a,y+b) for x,y in S for a,b in N4}-set(S); return {**{v:H(line) for v in E},**S}
HAIR=outlined(stream((60,30),(16,60),3.9,1.32,2.55,6.6,12.6,[(-.80,.24,.93),(-.36,.24,1.05),(.06,.22,.95),(.46,.22,.99),(.84,.20,.84)],COP,bow=-2.0),'1a0602')
for v,c in HAIR.items():
    if 0<=v[0]<128 and 0<=v[1]<128 and not p[v][3]: p[v]=c
CR={}
for P,w,t in (([(61,24),(55,21),(48,24),(38,21)],2.6,-.20),([(63,23),(56,16.4),(46,19),(32,15)],3.0,-.10),([(66,22),(59,11.6),(46,14.4),(29.6,9)],3.3,.0),([(69,21.4),(64,8),(49,10),(33,4)],3.4,.05),([(71,21),(69,6),(54,6.4),(41,1.6)],3.4,.09),([(73.4,21),(73.6,8),(61.4,4.4),(51,2.4)],2.9,.02)):
    S=lock(P,w,GR,t,start=.8,full=.5,ridge=-.3); F={}
    for v,(c,u) in S.items(): F[v]=lerp(HX(c),'f5e48b',(u-.80)*5) if u>.80 else c
    CR.update(outlined(F,'020c06'))
face=poly([(61.6,19),(78,19),(79,33),(74,36),(66,37),(61.6,30)]); hold={v for v in face if src[v][3] and v[1]>=20}
for v,c in CR.items():
    if v not in hold and 0<=v[0]<128 and 0<=v[1]<128: p[v]=c
M={(x+a,y+b) for x,y in OLDP|OLDH|set(CR)|set(HAIR) for a in (-2,-1,0,1,2) for b in (-2,-1,0,1,2)}
body={(x,y) for y in range(128) for x in range(128) if src[x,y][3] and not ((x,y) in OLDP or (x,y) in OLDH)}; body|={v for v in OLDH if v[0]>47 and v[1]>49 and src[v][3] and not red(src[v])}
M={v for v in M if 0<=v[0]<128 and 0<=v[1]<128 and v not in body}; M-=poly([(79,18),(128,18),(128,128),(79,128)]); save(im,M,'skin2-bird-female-hair'); print(row(['p-birdf-flip.png',im,show('skin2-bird-female-hair')],(4,0,92,84),'v1.png',3,9))
STY='pixel art in the same style, the same pixel size, the same colours and the same light as the rest of the picture, seen exactly from the side, facing right. '
T=STY+('Her crest: a tall plume of long emerald feathers that grow close together along the golden brow and the top of the head, rise high and sweep back in one proud curve like a wave, the free tips pale gold and curling upwards; separate slender feathers, light green on the ridges, dark teal between; it stands clear above the hair and does not hang down. '
 'Her hair: very long shining copper red hair that streams far back in the wind from under the crest, behind her shoulders and her back: one full waving mass with long smooth strands, light copper along the crests of the waves, rich red between, dark red in the hollows; only near its end it parts into four or five locks that run out in thin curled tips at different heights; lively and light, no sack, no helmet, no straight curtain, no single threads. '
 'The mask, the face, the front locks, the feather mantle, the armour and the arms stay as they are. No sparks, no glow, no background')
if __name__=='__main__':
    print(len(T)); json.dump({'skin2-bird-female-hair':{'entry':{'tool':'inpaint','input':'art/inputs/walks/skin2-bird-female-hair.png','mask':'art/inputs/walks/skin2-bird-female-hair-mask.png','transparent':True,'prompt':T}}},open('orders/bf2.json','w'),ensure_ascii=False,indent=1)
    open('orders/bf2.txt','w').write('Art order: the crest and the streaming hair of the new Ptak z Wyraju, her, in a mask [skip ci]'+SIG)
