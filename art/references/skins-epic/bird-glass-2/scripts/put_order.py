# put_order.py <group> <orders.json> <message file> [repo files from the worktree…]: art_order.py for a group whose text is laid out irregularly
# (walk-starts): the new entries go right after the opening brace of prompts, references and styles; everything else stays byte for byte
import copy,json,os,re,subprocess,sys,tempfile
REPO='/tmp/claude-0/s/948221237035/scratchpad/bwwt'; BR='ccr-4b1a11f5-e89xyi'
group,orders,msg,extra=sys.argv[1],json.load(open(sys.argv[2])),os.path.abspath(sys.argv[3]),sys.argv[4:]
def git(*a,env=None,inp=None):
    r=subprocess.run(['git',*a],cwd=REPO,env={**os.environ,**(env or {})},input=inp,capture_output=True)
    if r.returncode: raise SystemExit(re.sub(rb'[A-Za-z0-9_.-]+/Wzrost',b'REPO',r.stderr).decode()[:600])
    return r.stdout
for attempt in range(3):
    git('fetch','-q','origin',BR); base=git('rev-parse','FETCH_HEAD').decode().strip(); text=git('show',f'{base}:art/prompts.json').decode(); data=json.loads(text); want=copy.deepcopy(data)
    for i,o in orders.items():
        want[group]['prompts'][i]=o['entry']
        if 'references' in o: want[group]['pixellab']['references'][i]=o['references']
        if 'style' in o: want[group]['pixellab']['styles'][i]=o['style']
    g=text.index(f'\n  "{group}": {{'); after=[k for k in data if k!='$comment']; k=after.index(group); stop=text.index(f'\n  "{after[k+1]}": {{') if k+1<len(after) else len(text)
    for key,field in (('prompts','entry'),('references','references'),('styles','style')):
        new=[(i,o[field]) for i,o in orders.items() if field in o]
        part=text[g:stop]; at=g+part.index(f'"{key}": {{')+len(f'"{key}": {{'); add=''
        for i,v in new:
            old=re.search(r'(?<=[{,\s])'+re.escape(json.dumps(i))+r': ',text[g:stop])
            have=data[group]['prompts'] if key=='prompts' else data[group]['pixellab'][key]
            if i in have:       # an entry drawn before gets its new text in place
                s=f'{json.dumps(i)}: {json.dumps(have[i],ensure_ascii=False)}'; j=text.index(s,g); assert j<stop; text=text[:j]+f'{json.dumps(i)}: {json.dumps(v,ensure_ascii=False)}'+text[j+len(s):]
            else: add+=f'\n      {json.dumps(i)}: {json.dumps(v,ensure_ascii=False)},'
        if add:
            part=text[g:]; at=g+part.index(f'"{key}": {{')+len(f'"{key}": {{'); text=text[:at]+add+text[at:]
        stop=text.index(f'\n  "{after[k+1]}": {{') if k+1<len(after) else len(text)
    assert json.loads(text)==want,'the file does not read back as expected'
    env={'GIT_INDEX_FILE':tempfile.mktemp(prefix='ord-idx')}; git('read-tree',base,env=env)
    git('update-index','--cacheinfo',f'100644,{git("hash-object","-w","--stdin",inp=text.encode()).decode().strip()},art/prompts.json',env=env)
    for f in extra: git('update-index','--add','--cacheinfo',f'100644,{git("hash-object","-w",f).decode().strip()},{f}',env=env)
    tree=git('write-tree',env=env).decode().strip(); os.remove(env['GIT_INDEX_FILE']); commit=git('commit-tree','-S',tree,'-p',base,'-F',msg).decode().strip()
    open('/tmp/claude-0/s/948221237035/scratchpad/skins/reszta-bw/last.diff','w').write(git('diff',base,commit).decode()); print(git('diff','--stat',base,commit).decode())
    if '--dry' in os.environ.get('ART',''): break
    r=subprocess.run(['git','push','-q','origin',f'{commit}:refs/heads/{BR}'],cwd=REPO,capture_output=True)
    if r.returncode==0: print('pushed',commit[:9]); break
else: raise SystemExit('push failed')
