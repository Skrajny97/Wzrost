# films4.py: round four's walks and riders as MP4, their sheets and riders in the game's format
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/walk']
from PIL import Image
import films as f
S='/tmp/claude-0/s/948221237035/scratchpad/skins/'; O=S+'ruch/'
WALKS=[('warrior-woman','wojowniczka','duch-gor-female'),('mage-woman','magini','gniew-niebios-female'),('shadow','cien','zmierzchnica-male')]
RIDERS=[('warrior-woman','wojowniczka-jazda','duch-gor-female-rider'),('mage-woman','magini-jazda','gniew-niebios-female-rider'),('shadow1','cien-jazda-1','zmierzchnica-male-rider-1'),('shadow2','cien-jazda-2','zmierzchnica-male-rider-2')]
if __name__=='__main__':
    for who,n,final in WALKS:
        f.walk(who,n+'-chod.mp4'); sh=Image.open(S+f'walk/{who}-sheet.png'); assert sh.mode=='P' and sh.size==(1024,128)
        for p in (O+n+'-chod-gra.png',O+f'final/{final}-walk.png'): sh.save(p,transparency=0,optimize=True)
    for who,n,final in RIDERS:
        f.ride(who,n+'.mp4'); r=Image.open(S+f'walk/rider-{who}.png').convert('RGBA'); assert r.size==(96,104) and not sum(r.getchannel('A').histogram()[1:255])
        for p in (O+n+'-gra.png',O+f'final/{final}.png'): r.save(p,optimize=True)
        g=Image.new('RGBA',r.size,(26,33,20,255)); g.alpha_composite(r); g.convert('RGB').resize((576,624),0).save(O+n+'-x6.png',optimize=True)
