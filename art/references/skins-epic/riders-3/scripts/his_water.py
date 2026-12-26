# his_water.py: the water alone out of the finished picture of the mountain man (z-dm.png), for her rider: dm-water-final.png
import sys
sys.argv=['his_water.py','b-dm-3.png']
from headlib import *
import mount_m_fin as MF
im,W=MF.finish('dm-water-2.png','dm-face-3.png'); MF.foam(im.load(),W); z=hard('z-dm.png').load(); o=Image.new('RGBA',(96,104),CL); q=o.load()
for v in W:
    if z[v][3]: q[v]=z[v]
o.save('dm-water-final.png'); print(len(W),o.getchannel('A').getbbox())
