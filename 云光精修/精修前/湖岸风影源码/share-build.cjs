const fs=require('fs'),path=require('path'),z=require('zlib'),crypto=require('crypto'),esbuild=require('esbuild'),geometry=require('./share-codec.cjs')
process.chdir(__dirname)
const out='../share-lake-v12/dist/',files={}
const str=f=>fs.readFileSync(f,'utf8')
function asset(name,ext,data){
 const id=crypto.createHash('sha256').update(data).digest('hex').slice(0,10)
 const p=name+'-'+id+'.'+ext
 fs.writeFileSync(out+p,data);return p
}
function cleanJPEG(buf){
 let p=2,parts=[buf.subarray(0,2)]
 while(p<buf.length&&buf[p]===255&&buf[p+1]!==218&&buf[p+1]!==217){
  const q=p+buf.readUInt16BE(p+2)+2
  if(![225,237,254].includes(buf[p+1]))parts.push(buf.subarray(p,q))
  p=q
 }
 return Buffer.concat([...parts,buf.subarray(p)])
}
for(const [key,src] of Object.entries({model:'../Web/WestBank.glb',grid:'terrain.bin',field:'field.bin',sky:'maps/north-sky.jpg',ripples:'lake-normal.webp',clouds:'canopy-volume.bin',canopy:'shore-canopy.json',sprigs:'maps/sprigs.png'})){
 let b=fs.readFileSync(src),ext=key==='sprigs'?'png':key==='sky'?'jpg':key==='ripples'?'webp':'bin'
 if(key==='clouds')b=Buffer.concat([b,fs.readFileSync('clouds/qinglan.bin'),fs.readFileSync('clouds/cirros.bin')])
 if(key==='model'){
  b=require("./shore-pack.cjs")(b)
  const packed=geometry(new Uint8Array(b),false)
  if(!b.equals(geometry(packed.slice(),true)))throw Error('GLB round-trip')
  b=packed
 }
 if(ext==='bin')b=z.gzipSync(b,{level:9})
 if(ext==='jpg')b=cleanJPEG(b)
 files[key]=[asset(key,ext,b),b.length]
}
const cover=asset('lakeside','jpg',cleanJPEG(fs.readFileSync('../验收/风动云/晨光封面.jpg')))
let site=JSON.parse(str('scene.json'))
site.sunpath.guilin=true
for(let k of ['refs','rect','west','deck','length','pier'])delete site[k]
let src=str('main.js')
const cut=(s,a,b,insert='')=>{
 const l=s.indexOf(a),r=s.indexOf(b,l+1)
 if(l===-1||r===-1)throw Error(a+' '+b)
 return s.slice(0,l)+insert+'\n'+s.slice(r)
}
src=cut(src,'const raw=id','const horizonDef',str('share-runtime.js').replace('SHARE_FILES',JSON.stringify(files)))
src=cut(src,'function photo()','function third()')
src=cut(src,' window.westTest='," $('load').remove()")
src=src.replace("import site from './scene.json'",'const site='+JSON.stringify(site))
 .replace(/,98?\d\d\d?,'[^'\n]+'\]/g,']')
 .replace("button('refBtn',photo)","button('shareBtn',shareView)").replace('KeyP:photo,','').replace("||(k==='KeyP'&&$('ref').open)",'')
 .replace("if(e.ctrlKey||", "if(e.target.id==='viewUrl'||e.ctrlKey||")
 .replace("$('status').textContent='正在铺设环湖公路与湖面'","$('progress').style.width='99%';$('status').textContent='正在生成湖面与倒影'")
 .replace(" $('load').remove()"," $('load').classList.add('ready');setTimeout(()=>$('load')?.remove(),420)")
 .replace("加载未完成，请使用支持 WebGL 2 的新版浏览器。'+e.message","请检查网络，或使用支持 WebGL 2 的新版浏览器打开。';$('retry').hidden=false;$('retry').onclick=()=>location.reload()")
if(src.includes("raw(s[6])")||src.includes('IMG_')||src.includes('westTest')||src.includes('refBtn'))throw Error('private field')
let html=cut(str('page.html'),'<div id="solarPanel"','\n</div>\n<div id="compass">',str('guilin-panel.html'))
 .replace('<div class="sunrow skyPhase">','<button id="afternoon" data-viewlight="afternoon" type="button"><svg aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" stroke="none" d="M6 4.5v15l13-7.5Z"/></svg>午后光影演示<span>120 秒</span></button><div class="sunrow skyPhase">')
 .replace('<time id="dayclock">08:30</time>','<span id="city">桂林</span><time id="dayclock">--:--</time><span id="clockMode">实时</span>')
 .replace('按 T 调节日照，拖动时间轴或选时段会暂停时间，天鹅仍可游动。','光照默认跟随桂林时间（UTC+8）。按 T 或点左上角时钟可预览其他时段。点「回到实时」恢复同步。选「午后光影演示」可在 120 秒内从正午看到夜幕，随时能暂停或继续。选「峰后流霞」可在西岸看日落照亮东侧山后的积云。下方能切换云景、风向和风速，也可看 72 秒西向晚霞。云层风速为模拟值。日出日落按平坦地平线估算。')
 .replace('</style>',str('guilin.css')+'\n</style>')
 .replace(/<button [^>]*id="refBtn".*?<\/button>/,'<button class="btn" id="shareBtn" aria-label="分享这个机位" title="分享这个机位"><svg viewBox="0 0 24 24"><path d="M12 15V3m-4 4 4-4 4 4M7 10H4v11h16V10h-3"/></svg></button>')
 .replace(/<dialog id="ref".*?<\/dialog>/,'<dialog id="linkBox"><div class="head"><h2>分享这个机位</h2><button class="close" aria-label="关闭">×</button></div><input id="viewUrl" aria-label="复制链接" readonly></dialog>')
 .replace('<b>M　/　P</b>地图选点 / 查看附近的原片','<b>M</b>打开地图，选一个观景点')
 .replace('<title>',`<meta name="robots" content="noindex,nofollow,noarchive"><meta name="description" content="沿环湖公路漫步，看水边黑天鹅、山峰倒影和清晨到夜晚的湖岸。"><meta property="og:title" content="天鹅湖 · 沿湖漫步"><meta property="og:description" content="走一圈湖岸，在西边看黑天鹅，在东边看落日。"><meta property="og:image" content="${cover}"><link rel="preload" href="${cover}" as="image"><link rel="icon" href="data:,"><title>`)
 .replace('</style>',`
 #load{background:linear-gradient(0deg,#061a1de6,transparent 69%),url("${cover}") 50% 50% / cover #153637;align-items:end;text-align:left;transition:opacity .35s;opacity:1}
 #load>div{width:min(85%,1080px);padding:0 0 max(10vh,36px);text-shadow:0 2px 8px #10262370}
 #load>div:after{display:none}#load.ready{opacity:0;pointer-events:none}
 #load big{font-size:clamp(40px,6vw,78px);letter-spacing:.15em;margin:10px 0}
 #load small{font:500 13px system-ui;letter-spacing:.17em}
 #load .track{background:#fff5;height:3px;max-width:380px;margin:18px 0}
 #progress{display:block;width:0;background:#ffdf98;height:3px;border-radius:5px;transition:width .22s}
 #status{font-size:15px;letter-spacing:.09em}
 #viewUrl{font-size:16px;width:min(70vw,390px);padding:10px;border-radius:8px;border:1px solid #78a69d}
 #retry{padding:6px 16px;border:1px solid #fffc;border-radius:18px;display:block;margin-top:12px}
 #help p,#help .key,#map .button{font-size:16px}
 @media(max-width:450px){#help p,#help .key{font-size:14px}}
 </style>`)
 .replace(/<div id="load">.*/, '<div id="load"><div><small>桂林　/　湖岸漫步</small><big>天鹅湖</big><div class="track"><i id="progress"></i></div><span id="status">正在载入湖岸</span><button id="retry" hidden>重新载入</button></div></div>')
if(process.argv.includes('--offline')){
 let tags=''
 for(const [k,[filename]] of Object.entries(files)){
  tags+='<script id="pack-'+k+'" type="application/octet-stream">'+fs.readFileSync(out+filename).toString('base64')+'</script>'
 }
 html=html.replaceAll(cover,'data:image/jpeg;base64,'+fs.readFileSync(out+cover).toString('base64'))+tags
 src=cut(src,'async function download(key){','async function read(id){',`async function download(key){
  const text=atob($('pack-'+key).textContent.trim())
  const data=new Uint8Array(text.length);for(let i=0;i<data.length;i++)data[i]=text.charCodeAt(i)
  received(key,data.length);return data
 }`)
 src=cut(src,'async function shareView(){','const horizonDef',`async function shareView(){window.open('https://guilin-swan-lake-walk.corallark14.chatgpt.site/'+(sunTime.peaks?'#peaks':(guide?.which.startsWith('sky')||['trees','leaves','willow'].includes(guide?.which))&&!sunTime.realtime?'#'+guide.which:''),'_blank','noopener')}`)
 html=html.replaceAll('分享这个机位','打开在线版')
}
const app=esbuild.buildSync({stdin:{contents:src,resolveDir:__dirname,sourcefile:'lake.js'},format:'iife',bundle:true,target:'es2020',write:false,minify:true,nodePaths:(process.env.NODE_PATH||'').split(':'),legalComments:'inline'}).outputFiles[0].text
if(process.argv.includes('--offline')){
 fs.writeFileSync('../湖岸风影/桂海晴岚_湖岸风影.html',html+'<script>/*'+str('three-LICENSE.txt')+'*/\n'+app.replace(/<\/script/ig,'<\\/script')+'</script></body></html>')
 process.exit(0)
}
const js=asset('lake','js','/*'+str('three-LICENSE.txt')+'*/\n'+app)
fs.writeFileSync(out+'index.html',html+'<script src="'+js+'"></script></body></html>')
const active=[...Object.values(files).map(v=>v[0]),js,cover,'index.html']
for(let n of fs.readdirSync(out))if(!active.includes(n)&&/^(?:model|grid|field|sky|ripples|lake|lakeside|clouds|canopy|sprigs)-[0-9a-f]{10}\.(bin|jpg|png|js|webp)$/.test(n))fs.unlinkSync(out+n)
console.log(active,active.reduce((n,f)=>n+fs.statSync(out+f).size,0))
