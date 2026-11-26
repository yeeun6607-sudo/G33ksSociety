"""Package the existing build without touching source artworks or older ZIPs."""
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
import hashlib, zipfile
root=Path(__file__).resolve().parent.parent
runtime=root/'runtime/windows-x64/node.exe'
if not runtime.is_file(): raise SystemExit('Missing runtime/windows-x64/node.exe. Keep the bundled runtime folder on this Mac.')
if not (root/'dist/index.html').is_file(): raise SystemExit('Run npm run build first.')
# Verify all media/model/library files were copied into the build.
for source in (root/'public').rglob('*'):
 if not source.is_file() or source.name=='.DS_Store': continue
 target=root/'dist'/source.relative_to(root/'public')
 if not target.is_file(): raise SystemExit('Missing built asset: '+str(target))
 def digest(p):
  h=hashlib.sha256()
  with p.open('rb') as f:
   for b in iter(lambda:f.read(1024*1024),b''):h.update(b)
  return h.hexdigest()
 if digest(source)!=digest(target):raise SystemExit('Built asset differs: '+str(target))
stamp=datetime.now(ZoneInfo('Asia/Seoul')).strftime('%Y%m%d-%H%M%S')
name='G33ks-Chapter1-Windows-'+stamp
out=root/'deliverables'/(name+'.zip');out.parent.mkdir(exist_ok=True)
files=[]
for folder in ['dist','runtime/windows-x64']:
 files += [p for p in (root/folder).rglob('*') if p.is_file() and p.name!='.DS_Store']
files += [root/p for p in ['START-CHAPTER1.cmd','START-EXHIBITION.cmd','STOP-CHAPTER1.cmd','RESTART-CHAPTER1.cmd','scripts/stop-chapter1.ps1','docs/DAILY-OPERATION.md','scripts/serve.mjs','scripts/start-chapter1.ps1','WINDOWS-START-HERE.txt','docs/WINDOWS-TRANSFER.md','docs/DIRECT-SERIAL.md']]
with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED,compresslevel=3) as z:
 for p in files:z.write(p,name+'/'+str(p.relative_to(root)))
with zipfile.ZipFile(out) as z:
 if z.testzip():raise SystemExit('ZIP integrity check failed')
out.with_suffix('.sha256').write_text(digest(out)+'  '+out.name+'\n')
print('ZIP created and verified: '+str(out))
print('Size: '+str(round(out.stat().st_size/1048576,1))+' MiB')
