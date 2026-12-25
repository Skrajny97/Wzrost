# start5.py: the hunter's walk start frame finished by hand: the accepted portrait's skull on his near shoulder, its face and beard colours, bone claws
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art2','/tmp/claude-0/s/948221237035/scratchpad/skins/art3','/tmp/claude-0/s/948221237035/scratchpad/skins/walk']
from PIL import Image
from finish import hx, put
from finish3 import inside, tidy
CL=(0,0,0,0); name=lambda c:'%02x%02x%02x'%c[:3]; N4=((1,0),(-1,0),(0,1),(0,-1))
POR=Image.open('/tmp/claude-0/s/948221237035/scratchpad/skins/ocena4/smoczy-B2-gra.png').convert('RGBA')
POLY=[(59.6,18.6),(62,18.6),(64.4,21),(66,24.6),(67.4,28),(69,28),(68.6,21.4),(71.4,21.4),(73,26),(73.4,30.6),(74.6,32),(76,36),(77.4,39),(78,44.6),(76.4,48.4),(71,48.4),(66,45.4),(62,42.4),(62,37.4),(59.6,36.4),(59.4,31),(61,29),(63.4,29.4),(62.6,25),(60,21)]
def skull():
    """The dragon's skull as it is on the accepted portrait: {(x, y): colour}, the black line round it included."""
    p=POR.load(); red=lambda c:c[0]>c[1]*1.75 and c[0]<150
    S={(x,y):p[x,y] for y in range(18,49) for x in range(58,79) if p[x,y][3] and inside(POLY,x+.5,y+.5) and not red(p[x,y])}
    core={q for q,c in S.items() if max(c[:3])>40}; grow=set(core)
    for x,y in core: grow|={(x+a,y+b) for a,b in N4}
    eye={(x,y) for x in range(65,69) for y in range(33,37)}
    return {q:(p[q] if q in core or q in eye else hx('060201')) for q in grow|eye if p[q][3] or q in core}
BONE={'e6d7b7','e1cda5','ccba97','b3a082','aa957b','997f64','7b6550','665545','584537','3d2e26','342821','2a2422','241716'}
def hunter(with_skull=True):
    im=Image.open('drafts/skin-epic-archer-male-20261225T0126-1458257770-1.png').convert('RGBA'); p=im.load(); src=im.copy().load()
    # 1. the old skull and its horns go; behind them the wing, the black between the wings and the neck
    for y in range(20,52):
        for x in range(45,64):
            c=src[x,y]
            if not c[3] or name(c) not in BONE and not (46<=x<=61 and 36<=y<=50 and (name(c) in ('0e0604','060505','161210','0c0202','130203','210203','57150e','e2692d','86342c'))): continue
            if y>=47 and x>=52 and name(c) not in BONE: continue
            p[x,y]=hx('22080b' if x<=48 and y>33 else '060201')
    for y in range(20,33):            # the air between the two wings and the edge of the second one
        for x in range(48,54):
            if src[x,y][3] and p[x,y][:3]==(6,2,1): p[x,y]=CL if x<=51-(y>25)-(y>29) else hx('060201')
    # 2. the scales of the shoulder guard under the skull
    P={39:(47,'060201 3b1516 592121 6f302d'),40:(46,'060201 3b1516 6f302d 86342c 6f302d'),41:(46,'060201 592121 86342c 763128 592121 3b1516'),42:(46,'060201 6f302d 763128 592121 6f302d 592121 3b1516'),
       43:(46,'060201 592121 6f302d 86342c 763128 3b1516 592121'),44:(46,'060201 6f302d 592121 763128 592121 6f302d 763128 3b1516'),45:(46,'060201 592121 763128 6f302d 3b1516 763128 592121 592121 3b1516'),
       46:(46,'060201 3b1516 592121 763128 592121 6f302d 3b1516 6f302d 592121 3b1516'),47:(46,'060201 973a30 592121 3b1516 6f302d 592121 6f302d 592121 3b1516 420e11'),48:(46,'060201 b14229 c85028 592121 592121 3b1516 592121 420e11 973a30 b14229 c85028'),
       49:(47,'060201 973a30 d35a30 c85028 973a30 b14229 d35a30 c9391c 973a30 060201'),50:(47,'060201 060201 130203 973a30 c85028 973a30 130203 060201 060201')}
    put(p,P)
    # 3. the accepted skull
    for (x,y),c in skull().items():
        if y<=48 and with_skull: p[x-13,y+3]=c
    # 4. head: the game's skin, the burning eye, black hair and the dark brown beard of the portrait
    SK={'f0b795':'eab087','dca181':'cb8e71','bd8970':'b27460','a26e59':'97653f','846155':'6d4939','824e3b':'6d4939','ae6f3b':'cb8e71'}; HA={'52504e':'4a403a','424140':'352e29','353433':'2a2422'}
    BE={'52504e':'5a3c30','665545':'5a3c30','584537':'4a3026','424140':'4a3026','353433':'3d2820','342821':'3d2820','2a2422':'2c1b16','221d1c':'2c1b16','241716':'2c1b16','1b1816':'1a0f0d','161210':'1a0f0d'}
    for y in range(16,40):
        for x in range(60,80):
            c=name(p[x,y]) if p[x,y][3] else ''
            if c in SK: p[x,y]=hx(SK[c])
            elif y>=29 and x>=66 and c in BE: p[x,y]=hx(BE[c])
            elif c in HA: p[x,y]=hx(HA[c])
    put(p,{24:(69,'b27460 cb8e71 eab087 eab087 eab087 eab087 cb8e71 cb8e71'),25:(68,'b27460 b27460 1a0f0d 1a0f0d 1a0f0d eab087 eab087 eab087 cb8e71'),26:(68,'cb8e71 6d4939 4a2015 1a0f0d 1a0f0d 1a0f0d 1a0f0d eab087 b27460'),
           27:(68,'cb8e71 cb8e71 4a2015 fff6cc ff6a08 6d4939 cb8e71 cb8e71'),28:(68,'cb8e71 eab087 cb8e71 f29a55 f29a55 cb8e71 cb8e71 eab087')})
    put(p,{32:(71,'3d2820 5a3c30 3d2820 3d2820 2c1b16'),33:(71,'2c1b16 3d2820 9c5244 9c5244 b27460'),34:(71,'3d2820 b27460 cb8e71 3d2820 2c1b16')})
    # 5. pale claws, and nothing loose
    CLAW={'584537':'c8b091','482a29':'997f64','342821':'826e5f','241716':'6c5b53','221d1c':'6c5b53'}
    for y in range(16,22):
        for x in (*range(45,51),*range(56,60)):
            c=name(p[x,y]) if p[x,y][3] else ''
            if c in CLAW: p[x,y]=hx(CLAW[c] if x<52 else {'584537':'aa957b','342821':'997f64' if y<18 else '826e5f','241716':'6c5b53'}.get(c,'6c5b53'))
    p[29,68]=CL
    print('crumbs',tidy(im,3)); return im
if __name__=='__main__':
    im=hunter(); im.save('start-hunter.png'); print(im.getbbox(),'half clear',sum(im.getchannel('A').histogram()[1:255]),'colours',len(im.convert('RGB').getcolors(9999)))
