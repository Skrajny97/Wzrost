# start_fix.py: the two chosen start frames mended by hand before they are animated
import glob,sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art2']
from PIL import Image
from finish import hx, put, skin, recolour
D=lambda s:Image.open(glob.glob(f'drafts/{s}.png')[0]).convert('RGBA')
WSKIN={'f2b798':'eab087','e5ccc8':'eab087','d9a68b':'cb8e71','bf8f73':'b27460','95715f':'97653f','684e3d':'6d4939','4a3527':'5a3a28'}
MSKIN={'d6a077':'eab087','b4886f':'cb8e71','9d6e4f':'b27460','8c644e':'97653f','614634':'6d4939'}
GOLD={'efd36d':'f9dc62','e9c76f':'f0c040','e7d294':'ffe48e','f3e386':'ffe98e','987b41':'a87a2a','ba9e6e':'c89a34','ccab63':'dca936','8d7e64':'8a6a34'}
def warrior():
    im=D('skin-epic-warrior-male-*-3'); p=im.load()
    skin(p,[(63,21,78,35)],WSKIN)
    put(p,{26:(70,'. 3a4650 5a646c'),27:(72,'f2fbfc 6fd0f8 1c4a7a'),28:(72,'b27460 b27460 b27460')})
    # the hand: a stone gauntlet closed into a fist, the hip plate behind it
    for y in range(72,83):
        for x in range(50,63): p[x,y]=hx({0:'2a3d52',1:'34485c',2:'2a3d52'}[(x+y//3)%3] if x<60 else ('445b6f' if x==60 else '556b7c'))
    put(p,{72:(50,'265274 000205 000205 000205 000205 000205 000205 000205 000205 000205 000205 . .'),
           73:(50,'000205 000205 34485c 647c89 8096a2 adc6d0 adc6d0 8096a2 647c89 34485c 000205 . .'),
           74:(50,'000205 000205 556b7c 8096a2 bfcacd d4ddde bfcacd 9eb3bc 708995 445b6f 000205 . .'),
           75:(50,'000205 000205 556b7c 8096a2 adc6d0 d4ddde adc6d0 9eb3bc 708995 445b6f 000205 . .'),
           76:(50,'000205 000205 445b6f 708995 9eb3bc adc6d0 9eb3bc 8096a2 647c89 34485c 000205 . .'),
           77:(50,'000205 000205 34485c 445b6f 2a3d52 708995 2a3d52 708995 2a3d52 445b6f 000205 . .'),
           78:(50,'000205 000205 445b6f 8096a2 2a3d52 9eb3bc 2a3d52 9eb3bc 2a3d52 647c89 000205 . .'),
           79:(50,'000205 000205 34485c 708995 1a2a3a 8096a2 1a2a3a 8096a2 1a2a3a 556b7c 000205 . .'),
           80:(50,'000205 2a3d52 000205 445b6f 000205 556b7c 000205 556b7c 000205 445b6f 000205 . .'),
           81:(50,'000205 34485c 2a3d52 000205 000205 000205 000205 000205 000205 000205 2a3d52 . .')})
    for y in range(72,82):          # the plate's edge comes down to meet its rim
        for x in (61,62): p[x,y]=hx('647c89' if x==61 else '708995')
    # no water between the legs: it would blink with every step
    WATER={91:(66,66),92:(65,66),93:(65,67),94:(65,67),95:(65,66),96:(65,66),97:(65,66),98:(64,65),99:(64,65),100:(63,64),101:(62,64),102:(60,64),103:(60,65),104:(60,66),105:(60,66),106:(61,66),107:(62,64)}
    for y,(x0,x1) in WATER.items():
        for x in range(x0,x1+1): p[x,y]=(0,0,0,0)
    return im
def mage():
    im=D('skin-epic-mage-male-*-2'); p=im.load()
    skin(p,[(61,24,77,41),(59,75,68,83),(74,70,80,82)],MSKIN)
    for y in range(24,38):          # the cheek is skin again; one clean vein of lightning comes after
        for x in range(64,75):
            c=p[x,y]
            if c[3] and c[0]-c[2]>70 and '%02x%02x%02x'%c[:3] not in ('eab087','cb8e71','b27460','97653f','6d4939'): p[x,y]=hx('cb8e71' if x<68 or y<25 else 'eab087')
    recolour(im,GOLD); p=im.load()
    put(p,{24:(67,'97653f b27460 cb8e71 cb8e71 cb8e71 cb8e71 cb8e71 b27460'),25:(67,'97653f eab087 eab087 eab087 eab087 eab087 eab087 97653f'),
           26:(66,'97653f eab087 cb8e71 cb8e71 7e7a84 6a6670 6a6670 eab087 97653f'),27:(66,'b27460 eab087 eab087 cb8e71 3a2a20 3a2a20 5a3a28 eab087'),
           28:(66,'b27460 eab087 eab087 ffdc62 ffffff fff3b0 ffd23c cb8e71'),29:(65,'cb8e71 eab087 eab087 ffe48e ffdc62 e8a850 cb8e71 eab087 eab087'),
           30:(64,'b27460 cb8e71 eab087 eab087 ffe48e eab087'),31:(64,'b27460 cb8e71 f0b030 ffdc62 eab087 eab087'),32:(64,'97653f dca936 cb8e71 ffdc62 eab087 eab087'),
           33:(64,'6d4939 b27460 cb8e71 eab087 f0b030 eab087'),34:(65,'97653f b27460 cb8e71 f0b030 eab087'),35:(65,'6d4939 97653f dca936 cb8e71')})
    return im
if __name__=='__main__':
    for n,g in (('warrior',warrior),('mage',mage)):
        im=g(); im.save(f'start-{n}.png'); print(n,im.getbbox(),'half',sum(im.getchannel('A').histogram()[1:255]))
