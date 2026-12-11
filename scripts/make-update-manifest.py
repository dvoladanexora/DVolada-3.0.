import hashlib,json,pathlib,subprocess,sys
p=pathlib.Path('app/src/main/assets/index.html')
r=json.loads(pathlib.Path('web-release.json').read_text())
assert type(r['revision']) is int and r['revision']>=1400
assert type(r['minNative']) is int and r['minNative']>=14
r['commit']=subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip()
r['sha256']=hashlib.sha256(p.read_bytes()).hexdigest()
pathlib.Path(sys.argv[1]).write_text(json.dumps(r,ensure_ascii=False,indent=2)+'\n')
