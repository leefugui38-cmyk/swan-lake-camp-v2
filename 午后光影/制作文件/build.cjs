// Local-only look development build. All normal game files remain untouched.
const fs=require('fs'),zlib=require('zlib'),esbuild=require('esbuild'),path=require('path')
process.chdir(path.resolve(__dirname,'..'))
const src=path.resolve('../source')
const get=f=>fs.readFileSync(path.resolve(__dirname,f),'utf8'), game=f=>get(path.resolve(src,f))
const walk=process.argv.includes('--walk')
let tags=''
for(let [id,f] of Object.entries({model:'../Web/WestBank.glb',grid:'terrain.bin',field:'field.bin',sky:'maps/north-sky.jpg',ripples:'lake-normal.webp',clouds:'wind-volume.bin'})){
 let buf=fs.readFileSync(path.resolve(src,f))
 if(!['sky','ripples'].includes(id))buf=zlib.gzipSync(buf,{level:5})
 tags+='<script id="data-'+id+'" type="application/octet-stream">'+buf.toString('base64')+'</script>'
}
function cut(s,a,b,v){
 const x=s.indexOf(a),y=s.indexOf(b,x+1);if(x<0||y<0)throw Error(a)
 return s.slice(0,x)+v+'\n'+s.slice(y)
}
let html=cut(game('page.html'),'<div id="solarPanel"','\n</div>\n<div id="compass">',game('guilin-panel.html'))
.replace('<time id="dayclock">08:30</time>','<time id="dayclock">17:21</time><span id="clockMode"></span>')
.replace('天鹅湖 · 沿湖漫步　V1.2','桂林天鹅湖 · 从正午到夜幕')
.replace('</style>',walk?'</style>':'</style>'+get('controls.html').split('<!--UI-->')[0])
let main=game('main.js').replace('const user={','site.sunpath.guilin=true\nconst user={')
if(walk){
 const edition=require('./walk.cjs')({main,html,game,cut})
 main=edition.main;html=edition.html
}else{
main=cut(main,' bind()\n function enter(){',' $(\'load\').remove()',get('preview.js'))
main=main.replace('last=now;clock.value+=dt;frames++;','last=now;sample.advance(dt);frames++;')
.replace('weather.step(Math.min(.25,elapsed),sunTime,solar.uSun.value,user)','weather.step(0,sunTime,solar.uSun.value,user);sample.place();weather.step(0,sunTime,solar.uSun.value,user);sample.place()')
.replace('flock.update(dt,sunTime.step(Math.min(elapsed,1),user))','flock.update(dt,sunTime.step(0,user))')
.replace('function loop(now){','let sample;\nfunction loop(now){')
main=main.replace('import * as T', "import {ephemeris,solarPosition,localDay,timeLabel} from './guilin.mjs'\nimport * as T")
}
let plugins=[{name:'guilin',setup(b){
 b.onLoad({filter:/\/(weather|atmosphere|water\.glsl|solar)\.js$/},({path:p})=>{
  const f=path.basename(p)
  let contents=get('着色器/'+f)
  if(!walk&&f==='solar.js')contents=contents.replace('cfg.guilin?liveClock():null',"cfg.guilin?{now:()=>Date.parse('2026-12-17T17:21:00+08:00'),refresh(){}}:null")
  return {contents,resolveDir:src,loader:'js'}
 })
}}]
;(async()=>{
 const code=(await esbuild.build({stdin:{contents:main,resolveDir:src,sourcefile:'local.js'},plugins,format:'iife',bundle:true,target:'es2020',write:false,minify:true,nodePaths:(process.env.NODE_PATH||'').split(':'),legalComments:'inline'})).outputFiles[0].text
 fs.writeFileSync(walk?'午后光影_自由漫步.html':'午后光影_交互对比.html',html+(walk?'':get('controls.html').split('<!--UI-->')[1])+tags+'<script>/*'+game('three-LICENSE.txt')+'*/\n'+code.replace(/<\/script/ig,'<\\/script')+'</script></body></html>')
})()
