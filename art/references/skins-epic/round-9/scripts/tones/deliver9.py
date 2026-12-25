# deliver9.py <look> …: the finished tones and their tool settings into odcienie/ (rider 2 in riders-2/, its setting in rider-tones-jezdziec-2.json)
import json,os,shutil,sys
A='src/client/art/'; O='/tmp/claude-0/s/948221237035/scratchpad/skins/odcienie/'; T=['','-pale','-light','-tan','-brown','-dark','-golden','-yellow','-grey']
w,r=json.load(open('tools/walk-tones.json')),json.load(open('tools/rider-tones.json')); W,Q=json.load(open(O+'tools/walk-tones.json')),json.load(open(O+'tools/rider-tones.json')); f2=O+'tools/rider-tones-jezdziec-2.json'; Z=json.load(open(f2)) if os.path.exists(f2) else {}
for n in sys.argv[1:]:
    k=0
    for t in T:
        for d in ('portraits','walkers','riders'): shutil.copy(f'{A}{d}/{n}{t}.png',f'{O}{d}/{n}{t}.png'); k+=1
        if os.path.exists(f'{A}riders/{n}-2{t}.png'): shutil.copy(f'{A}riders/{n}-2{t}.png',f'{O}riders-2/{n}{t}.png'); k+=1
    shutil.copy(f'tools/portrait-masks/{n}.txt',O+f'tools/portrait-masks/{n}.txt'); W[n]=w[n]; Q[n]=r[n]
    if n+'-2' in r: Z[n]=r[n+'-2']
    print(n,k,'files')
json.dump(W,open(O+'tools/walk-tones.json','w'),indent=1); json.dump(Q,open(O+'tools/rider-tones.json','w'),indent=1); json.dump(Z,open(f2,'w'),indent=1); print(list(W),list(Z))
