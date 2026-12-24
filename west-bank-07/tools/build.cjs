const fs=require('node:fs'),path=require('node:path'),es=require('esbuild'),crypto=require('node:crypto')
const root=path.resolve(__dirname,'..')
const read=file=>fs.readFileSync(path.join(root,file),'utf8')
const files=['canopy.bin','clouds.bin','field.bin','grid.bin','guest.bin','hero.bin','model.bin','ripples.webp','sky.jpg','sprigs.png']
async function bundle(qa=false){
 const result=await es.build({
  absWorkingDir:root,entryPoints:['src/main.js'],format:'iife',bundle:true,minify:true,
  target:'es2020',write:false,legalComments:'inline',
  plugins:qa?[{name:'check-bridge',setup(b){
   b.onLoad({filter:/[/\\]game\.js$/},()=>({contents:read('src/game.js').replace('// QA_ACCESS',require('./hook.cjs')),loader:'js'}))
  }}]:[]
 })
 const script='/*'+read('src/three-LICENSE.txt')+'\n'+read('src/media-notice.txt')+'*/\n'+result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')
 const shell=read('src/screen.html').replace('/*STYLE*/',()=>read('src/style.css'))
 const name='west-'+crypto.createHash('sha256').update(script).digest('hex').slice(0,12)+'.js'
 const page=shell.replace('<!--BUNDLE-->','<script src="/'+name+'"></script>')
 return {script,shell,page,name}
}
async function build(){
 const {script,shell,name}=await bundle()
 const tags=files.map(f=>'<script id="data-'+f.split('.')[0]+'" type="application/octet-stream">'+fs.readFileSync(path.join(root,'data',f)).toString('base64')+'</script>').join('')
 const html=shell.replace('<!--BUNDLE-->',()=>tags+'<script>'+script+'</script>')
 const dir=path.join(root,'out')
 fs.mkdirSync(dir,{recursive:true})
 fs.writeFileSync(path.join(dir,'index.html'),html)
 console.log('Built out/index.html',name)
}
module.exports={bundle,root,files,read}
if(require.main===module)build().catch(e=>{console.error(e);process.exitCode=1})
