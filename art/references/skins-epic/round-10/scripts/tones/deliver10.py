# deliver10.py <look> …: the tones of looks with one accepted rider into odcienie/, nothing of the rejected rider left there
import glob,json,os,shutil,sys
A='src/client/art/'; O='/tmp/claude-0/s/948221237035/scratchpad/skins/odcienie/'; T=['','-pale','-light','-tan','-brown','-dark','-golden','-yellow','-grey']
w,r=json.load(open('tools/walk-tones.json')),json.load(open('tools/rider-tones.json')); fw,fr,f2=O+'tools/walk-tones.json',O+'tools/rider-tones.json',O+'tools/rider-tones-jezdziec-2.json'; W,Q,Z=(json.load(open(f)) for f in (fw,fr,f2))
for n in sys.argv[1:]:
    k=0
    for t in T:
        for d in ('portraits','walkers','riders'): shutil.copy(f'{A}{d}/{n}{t}.png',f'{O}{d}/{n}{t}.png'); k+=1
    old=glob.glob(f'{O}riders-2/{n}*.png')
    for f in old: os.remove(f)
    shutil.copy(f'tools/portrait-masks/{n}.txt',O+f'tools/portrait-masks/{n}.txt'); W[n]=w[n]; Q[n]=r[n]; Z.pop(n,None); print(n,k,'files,',len(old),'of the old second folder removed')
for f,d in ((fw,W),(fr,Q),(f2,Z)): json.dump(d,open(f,'w'),indent=1)
print(list(W),list(Z))
