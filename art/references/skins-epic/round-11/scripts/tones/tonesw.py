# tonesw.py: the nine tones of the two women: portrait, walk, rider 1 and rider 2 (under <look>-2), with the same tools and checks as round nine
import shutil,subprocess,sys
import tones9 as t
from tones9 import A,R
S='/tmp/claude-0/s/948221237035/scratchpad/skins/'; F=S+'ruch/final/'; SK={'eab087','cb8e71','b27460','97653f','6d4939','5a3a28','f3c5a0','e4b885'}
t.LOOK.update({
 'skin-bird-of-vyraj-female':dict(box=[(44,31,53,38),(46,38,53,41),(15,55,23,65),(63,69,68,74)],colours=SK,s=set(),k=R(47,49,33)|{(48,34)},l=set(),no=set(),apart=44,walk=[[58,28,82,44],[36,62,94,84]],rider=[[43,33,52,42],[52,50,62,59]]),
 'skin-living-glass-female':dict(box=[(44,30,53,41),(15,48,21,55),(53,58,60,63)],colours=SK,s=set(),k=R(48,51,33)|R(49,50,34),l=set(),no=set(),apart=44,walk=[[62,28,80,44],[36,62,94,86]],rider=[[40,31,49,42],[50,49,58,57]]),
})
N={'skin-bird-of-vyraj-female':'ptak-z-wyraju-female','skin-living-glass-female':'zywy-witraz-female'}
if __name__=='__main__':
    L=list(N)
    for i,f in N.items():
        for a,b in ((f'{f}.png',f'portraits/{i}.png'),(f'{f}.png',f'portraits/{i}-2.png'),(f'{f}-walk.png',f'walkers/{i}.png'),(f'{f}-rider-1.png',f'riders/{i}.png'),(f'{f}-rider-2.png',f'riders/{i}-2.png')): shutil.copy(F+a,A+b)
        t.settings(i)
    r=subprocess.run(['python3','masks_tones.py'],capture_output=True,text=True); print(r.stdout[-500:],r.stderr[-600:]); ids=','.join(x for i in L for x in (i,i+'-2'))
    for tool,i in (('portrait',ids),('walk',','.join(L)),('rider',ids)):
        r=subprocess.run(['python3',f'tools/{tool}-tones.py','--ids',i],capture_output=True,text=True); print(tool,r.stdout[-600:],r.stderr[-700:])
    for i in L: t.check(i)
