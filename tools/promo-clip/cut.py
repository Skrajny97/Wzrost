# Puts the recorded scenes together: each cut to the music's bars, its caption over the game's bars,
# the last picture drawing nearer, the game's own track under it (plan.json; see record.cjs).
# python3 cut.py --work <folder> [--only scene,scene] [--parts]
import json, os, subprocess, sys, bisect
S=os.path.abspath(sys.argv[sys.argv.index('--work')+1])+'/'
HERE=os.path.dirname(os.path.abspath(__file__))+'/'
FPS=30
# scene, its caption, from which ms of the recording, how long (s), from which row of the recording the picture begins
PLAN=json.load(open(HERE+'plan.json'))
os.makedirs(S+'parts',exist_ok=True)
only=sys.argv[sys.argv.index('--only')+1].split(',') if '--only' in sys.argv else None
parts=[]
for n,part in enumerate(PLAN['parts']):
    out=f"{S}parts/{n:02d}-{part['scene']}.mp4"; parts.append(out)
    if only and part['scene'] not in only: continue
    d=json.load(open(f"{S}raw/{part['scene']}/frames.json")); times=[f['at'] for f in d['frames']]
    count=round(part['long']*FPS); lst=['ffconcat version 1.0']
    for k in range(count):
        at=part['from']+k*1000/FPS*part.get('pace',1)
        i=max(0,bisect.bisect_right(times,at)-1); lst+= [f"file '{S}raw/{part['scene']}/{d['frames'][i]['file']}'", f'duration {1/FPS:.6f}']
    open(S+'parts/list.txt','w').write('\n'.join(lst)+'\n')
    top=part.get('top',210); cut=f"crop=1080:{min(1920,2400-top)}:0:{top}"
    if part.get('zoom'): cut=f"crop={part['zoom']}"
    # `push`: the picture draws nearer meanwhile, for a page that stands still.
    near=f",scale=2160:3840:flags=lanczos,zoompan=z='1+{part['push']}*on/{count}':x='iw/2-(iw/zoom/2)':y='{part.get('at',0.55)}*(ih-ih/zoom)':d=1:s=1080x1920:fps={FPS}" if part.get('push') else ''
    fit=f"[0:v]fps={FPS},{cut},scale=1080:1920:flags=lanczos,setsar=1{near}[v];[v][1:v]overlay=0:0:format=auto,format=yuv420p[o]"
    subprocess.run(['ffmpeg','-y','-v','error','-f','concat','-safe','0','-i',S+'parts/list.txt','-i',f"{S}bands/{part['band']}.png",'-filter_complex',fit,'-map','[o]','-frames:v',str(count),'-r',str(FPS),'-c:v','libx264','-preset','fast','-crf','14',out],check=True)
    print(part['scene'],count,'klatek')
E_=PLAN['end']; end=S+'parts/99-koniec.mp4'; parts.append(end); count=round(E_*FPS)
if not only or 'koniec' in only:
    subprocess.run(['ffmpeg','-y','-v','error','-loop','1','-i',S+'bands/koniec.png','-vf',f"scale=2160:3840:flags=lanczos,zoompan=z='1+0.035*on/{count}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1080x1920:fps={FPS},format=yuv420p",'-frames:v',str(count),'-r',str(FPS),'-c:v','libx264','-preset','fast','-crf','14',end],check=True)
if '--parts' in sys.argv: sys.exit()
open(S+'parts/all.txt','w').write('ffconcat version 1.0\n'+''.join(f"file '{p}'\n" for p in parts))
total=sum(p['long'] for p in PLAN['parts'])+E_
music=PLAN['music']
subprocess.run(['ffmpeg','-y','-v','error','-f','concat','-safe','0','-i',S+'parts/all.txt','-ss',str(music['from']),'-t',str(total),'-i',HERE+'../../src/client/audio/music/'+music['file'],
  '-filter_complex',f"[0:v]fade=t=out:st={total-0.5}:d=0.5,format=yuv420p[v];[1:a]afade=t=in:st=0:d=0.05,afade=t=out:st={total-2.2}:d=2.2,loudnorm=I=-15:TP=-1.5[a]",
  '-map','[v]','-map','[a]','-t',str(total),'-r',str(FPS),'-c:v','libx264','-preset','slow','-crf','21','-profile:v','high','-pix_fmt','yuv420p','-c:a','aac','-b:a','160k','-ar','44100','-movflags','+faststart',S+PLAN['out']],check=True)
print('razem',round(total,2),'s',round(os.path.getsize(S+PLAN['out'])/1e6,1),'MB')
