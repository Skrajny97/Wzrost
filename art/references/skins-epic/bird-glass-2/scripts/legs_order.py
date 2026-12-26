# even_order.py <json: {id: {start, description, first?}}> <message file> [--push]: start frames, their lines in art/walks.json and the even skeleton of every id in art/walk-poses.json, one signed commit on the newest working branch
import json,os,re,subprocess,sys,tempfile
sys.path[:0]=['/tmp/claude-0/s/948221237035/scratchpad/skins/even']
import skeleton_even as e
REPO='/tmp/claude-0/s/948221237035/scratchpad/bwwt'; BR='ccr-4b1a11f5-e89xyi'; J=json.load(open(sys.argv[1])); MSG=os.path.abspath(sys.argv[2])
def git(*a,env=None,inp=None):
    r=subprocess.run(['git',*a],cwd=REPO,env={**os.environ,**(env or {})},input=inp,capture_output=True)
    if r.returncode: raise SystemExit(re.sub(rb'[A-Za-z0-9_.-]+/Wzrost',b'REPO',r.stderr).decode()[:600])
    return r.stdout
KEY2=json.load(open('/tmp/claude-0/s/948221237035/scratchpad/skins/walk/skeleton.json'))['keys'][1]
git('fetch','-q','origin',BR); base=git('rev-parse','FETCH_HEAD').decode().strip(); walks=git('show',f'{base}:art/walks.json').decode().split('\n'); poses=git('show',f'{base}:art/walk-poses.json').decode().rstrip('\n').split('\n'); B=[]
for ID,o in J.items():
    path=f'art/references/walks/start/{ID}.png'; row=f'    {json.dumps(ID)}: '+json.dumps({'start':path,'pose':2,'description':o['description']},ensure_ascii=False)
    at=next((i for i,l in enumerate(walks) if l.startswith(f'    {json.dumps(ID)}:')),None); top=next(i for i,l in enumerate(walks) if l.startswith('  "characters": {'))
    if at is not None: walks[at]=row+(',' if walks[at].rstrip().endswith(',') else '')
    else: walks.insert(top+1,row+',')
    r=f'  {json.dumps(ID)}: '+json.dumps({'first':o.get('first',KEY2),'frames':e.FRAMES}); at=next((i for i,l in enumerate(poses) if l.startswith(f'  {json.dumps(ID)}:')),None)
    if at is not None: poses[at]=r+(',' if poses[at].rstrip().endswith(',') else '')
    else: poses[-2]=poses[-2].rstrip(',')+','; poses.insert(len(poses)-1,r)
    B.append((path,git('hash-object','-w',os.path.abspath(o['start'])).decode().strip()))
w='\n'.join(walks); q='\n'.join(poses)+'\n'
for ID,o in J.items(): assert json.loads(w)['characters'][ID]['description']==o['description'] and len(json.loads(q)[ID]['frames'])==8
B+=[('art/walks.json',git('hash-object','-w','--stdin',inp=w.encode()).decode().strip()),('art/walk-poses.json',git('hash-object','-w','--stdin',inp=q.encode()).decode().strip())]
env={'GIT_INDEX_FILE':tempfile.mktemp(prefix='even-idx')}; git('read-tree',base,env=env)
for p,b in B: git('update-index','--add','--cacheinfo',f'100644,{b},{p}',env=env)
tree=git('write-tree',env=env).decode().strip(); os.remove(env['GIT_INDEX_FILE']); commit=git('commit-tree','-S',tree,'-p',base,'-F',MSG).decode().strip()
open('last.diff','wb').write(git('diff',base,commit)); print(git('diff','--stat',base,commit).decode()[-400:])
if '--push' in sys.argv:
    r=subprocess.run(['git','push','-q','origin',f'{commit}:refs/heads/{BR}'],cwd=REPO,capture_output=True); print('pushed' if r.returncode==0 else 'push failed',commit[:9])
