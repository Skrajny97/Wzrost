# collage_dm.py: the portrait's own ridge and waterfall set where they belong on a man seen from the side (a guide of places and sizes for PixelLab)
from lib import *
P=dic(load('src/dm-portrait.png'))
cut=lambda pts:{v:P[v] for v in poly(pts,96,128) if v in P}
# the ridge on his left shoulder: main peak, second peak, firs, plate with its rim of snow
RIDGE=cut([(66,8.6),(73,16),(74,21),(76,16.6),(82,24),(84,25),(88.6,37),(91.6,40),(91.6,44),(86,46),(80,47),(70,47),(66.6,44),(66.6,20.6),(58,20.6),(56,18)])
CAPE=cut([(42,54),(48,54),(48,63),(43,74),(36,82),(33.6,97),(26,97),(23,88),(18,87),(14.6,101),(11,101),(6.6,86),(9,78),(16,72),(17,66),(27,62)])
if __name__=='__main__':
    pic(RIDGE,96,128).save('out/ridge-cut.png'); pic(CAPE,96,128).save('out/cape-cut.png')
    import subprocess; subprocess.run(['python3','view.py','out/v1.png','10','out/ridge-cut.png','out/cape-cut.png'])
