# rider_crumbs4.py: the last crumbs on the two riders of the moth: gold smeared beside the ring, pale pixels at the wing's end, loose tufts
import sys
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/art2']
from PIL import Image
from finish import hx
CL=(0,0,0,0)
FIX={'rider-shadow1':{**{(25,y):'231e2c' for y in range(82,88)},(26,79):'2d2343',(25,90):'231e2c',(26,91):'231e2c',(26,92):'231e2c',(32,46):None,(32,47):None,(33,47):'050101',(35,79):'342a52',(26,87):'342a52',(27,73):'393255',(28,73):'393255',(27,74):'393255',(28,74):'393255',(27,75):'393255',(28,75):'393255'},
     'rider-shadow2':{(22,90):'231932',(23,90):'231932',(24,91):'1d0f1e',(25,92):'231e2c',(27,74):'2d2343',(26,74):'07050d',(27,75):'2d2343',(27,73):'342a4d',(29,70):'342a4d',(29,71):'342a4d',(29,73):'342a4d',(30,74):'3c2e40',(32,79):'342a52',(32,45):None,(32,46):None,(33,43):'090502',(33,44):'090502',(33,45):'050101',(33,46):None,(58,42):None,(59,42):None,(60,42):None,(57,42):'060505'}}
for n,F in FIX.items():
    im=Image.open(n+'.png').convert('RGBA'); p=im.load()
    for q,c in F.items(): p[q]=hx(c) if c else CL
    im.save(n+'.png')
