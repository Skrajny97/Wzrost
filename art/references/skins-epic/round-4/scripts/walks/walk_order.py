# walk_order.py <id> <start.png> <description file> <message file> [pose]: the figure's start frame and its line in art/walks.json
# on the newest working branch, without a checkout, as one signed commit
import json,os,re,subprocess,sys,tempfile
REPO='/tmp/claude-0/s/948221237035/scratchpad/invwt'; BR='ccr-4b1a11f5-e89xyi'
ID,start,desc,msg=sys.argv[1],os.path.abspath(sys.argv[2]),open(sys.argv[3]).read().strip(),os.path.abspath(sys.argv[4]); pose=int(sys.argv[5]) if len(sys.argv)>5 else 2
def git(*a,env=None,inp=None):
    r=subprocess.run(['git',*a],cwd=REPO,env={**os.environ,**(env or {})},input=inp,capture_output=True)
    if r.returncode: raise SystemExit(re.sub(rb'[A-Za-z0-9_.-]+/Wzrost',b'REPO',r.stderr).decode()[:600])
    return r.stdout
for attempt in range(3):
    git('fetch','-q','origin',BR); base=git('rev-parse','FETCH_HEAD').decode().strip(); lines=git('show',f'{base}:art/walks.json').decode().split('\n')
    path=f'art/references/walks/start/{ID}.png'; row=f'    {json.dumps(ID)}: '+json.dumps({'start':path,'pose':pose,'description':desc},ensure_ascii=False)
    at=next((i for i,l in enumerate(lines) if l.startswith(f'    {json.dumps(ID)}:')),None); top=next(i for i,l in enumerate(lines) if l.startswith('  "characters": {'))
    if at is not None: lines[at]=row+(',' if lines[at].rstrip().endswith(',') else '')
    else: lines.insert(top+1,row+',')
    new='\n'.join(lines); assert json.loads(new)['characters'][ID]['description']==desc
    env={'GIT_INDEX_FILE':tempfile.mktemp(prefix='walk-idx')}; git('read-tree',base,env=env)
    for p,b in (('art/walks.json',git('hash-object','-w','--stdin',inp=new.encode()).decode().strip()),(path,git('hash-object','-w',start).decode().strip())): git('update-index','--add','--cacheinfo',f'100644,{b},{p}',env=env)
    tree=git('write-tree',env=env).decode().strip(); os.remove(env['GIT_INDEX_FILE']); commit=git('commit-tree','-S',tree,'-p',base,'-F',msg).decode().strip()
    open('/tmp/claude-0/s/948221237035/scratchpad/invasions/art/last.diff','w').write(git('diff',base,commit).decode()); print(git('diff','--stat',base,commit).decode())
    if '--dry' in os.environ.get('ART',''): break
    r=subprocess.run(['git','push','-q','origin',f'{commit}:refs/heads/{BR}'],cwd=REPO,capture_output=True)
    if r.returncode==0: print('pushed',commit[:9]); break
else: raise SystemExit('push failed')
