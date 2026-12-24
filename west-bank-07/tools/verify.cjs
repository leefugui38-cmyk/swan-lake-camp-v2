const path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto')
const root=path.resolve(__dirname,'..')
const sha=f=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex')
const manifest=JSON.parse(fs.readFileSync(path.join(root,'SHA256.json'),'utf8'))
const failures=[]
for(const [file,expected] of Object.entries(manifest.files)){
 try{if(sha(file)!==expected)failures.push(file)}
 catch(e){failures.push(file+' (missing)')}
}
if(fs.existsSync(path.join(root,'out/index.html'))){
 if(sha('out/index.html')!==manifest.files['index.html'])failures.push('out/index.html (rebuilt)')
}else console.log('No local build to compare. Run npm run build to include it.')
if(failures.length){
 console.error('Changed or missing files compared with '+manifest.version+':',failures)
 process.exitCode=1
}else console.log(manifest.version+' verified: '+Object.keys(manifest.files).length+' files. SHA256 '+manifest.files['index.html'])
