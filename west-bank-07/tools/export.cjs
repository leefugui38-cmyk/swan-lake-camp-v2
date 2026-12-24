const {spawnSync}=require('node:child_process')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),z=require('node:zlib')
const root=path.resolve(__dirname,'..')
const defaults=process.platform==='darwin'?['/Applications/Blender.app/Contents/MacOS/Blender',path.join(os.homedir(),'Applications/Blender.app/Contents/MacOS/Blender')]:
 process.platform==='win32'?[path.join(process.env.ProgramFiles||'C:/Program Files','Blender Foundation','Blender 5.3','blender.exe')]:[]
const app=process.env.BLENDER||defaults.find(p=>fs.existsSync(p))||'blender'
const clay=process.argv.includes('--dress-clay')
const file=path.join(root,'blender',clay?'clay.blend':'characters.blend')
const proc=spawnSync(app,['--background','--factory-startup','--disable-autoexec',file,'--python-exit-code','1','--python',path.join(root,'blender','export.py'),'--',...(clay?['--dress-clay']:[])],{cwd:root,stdio:'inherit'})
if(proc.error){console.error('Set BLENDER to the Blender executable.',proc.error.message);process.exit(1)}
if(proc.status!==0)process.exit(proc.status||1)
const keys=['hero.bin','guest.bin']
for(const f of keys){
 const b=z.gunzipSync(fs.readFileSync(path.join(root,'out/models',f)))
 if(b.toString('ascii',0,4)!=='glTF'||b.readUInt32LE(8)!==b.length)throw Error(f)
 const meta=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)))
 if(meta.skins.length!==1||meta.skins[0].joints.length!==23)throw Error('Expected a single 23-joint skin in '+f)
}
if(process.argv.includes('--apply')){
 for(const f of keys)fs.copyFileSync(path.join(root,'out/models',f),path.join(root,'data',f))
 console.log('Updated both character assets in data/. Run npm run build.')
}else console.log('Preview exports in out/models/. The game data is unchanged.')
