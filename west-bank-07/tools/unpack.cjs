const z=require('node:zlib'),fs=require('node:fs'),path=require('node:path')
const root=path.resolve(__dirname,'..')
fs.mkdirSync(path.join(root,'out/models'),{recursive:true})
for(const f of ['model','hero','guest']){
 const b=z.gunzipSync(fs.readFileSync(path.join(root,'data',f+'.bin')))
 if(b.toString('ascii',0,4)!=='glTF'||b.readUInt32LE(8)!==b.length)throw Error(f)
 fs.writeFileSync(path.join(root,'out/models',f+'.glb'),b)
 console.log('out/models/'+f+'.glb',b.length)
}
