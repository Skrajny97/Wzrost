# films.py <folder>: chod.mp4, jazda-1.mp4 and jazda-2.mp4 on the game's own road: at the pace of the game, then once three times slower (../../round-13/scripts/film.py)
import itertools,os,sys
from PIL import Image
from where import N,R
sys.path.insert(0,os.path.normpath(N+'../round-13/scripts')); import film
class Ride(film.Film):
    def at(s,rider,seconds,rate=1.0,t0=0.0,mount='horse',dx=5):
        M=film.G['mounts'][mount]; sh=Image.open(R+'src/client/'+M['file']).convert('RGBA'); w,h=M['width'],M['height']; r=[]
        for k in range(M['frames']):
            sx,sy=M['seats'][k]; L=Image.new('RGBA',(s.W+80,s.H+80),(0,0,0,0)); ox,oy=(s.W-w)//2+40+dx,s.H-film.RIDE-h+40
            L.alpha_composite(sh.crop((k*w,0,k*w+w,h)),(ox,oy)); L.alpha_composite(rider,(ox+sx-42,oy+sy-67)); r.append(film.big(L.crop((40,40,40+s.W,40+s.H)),s.Z))
        for i in range(round(seconds*s.fps)):
            t=t0+i/s.fps*rate; b=s.scene(t); f=r[int(t*M['fps']+1e-6)%M['frames']]; b.paste(f,(0,0),f); yield b
if __name__=='__main__':
    out=sys.argv[1]+'/'; film.walkfilm(N+'finals/smierc-ona-chod-gra.png',out+'chod.mp4')
    for i in (1,2): f=Ride(136,150,8,60); r=Image.open(N+f'finals/smierc-ona-jezdziec-{i}-gra.png').convert('RGBA'); f.write(out+f'jazda-{i}.mp4',itertools.chain(f.at(r,7),f.at(r,3,rate=1/3,t0=7)))
