// Data plate from ungraded screenshots. All swatches are area averages in display sRGB.
const sharp=require('sharp'),fs=require('fs'),path=require('path'),{chromium}=require('playwright')
process.chdir(path.resolve(__dirname,'..'))
const zones=[
 ['东岸','薄云金边',468,310,3],['西岸','厚云底部',256,308,10],
 ['东岸','背光山脊',1358,440,10],['西岸','峰林倒影',1179,595,10]]
const frame=(dir,k)=>'实机/17-21_'+dir+'_'+['原版','方案'][k]+'.jpg'
async function sample([dir,_,x,y,r],k){
 const n=2*r+1,raw=await sharp(frame(dir,k)).extract({left:x-r,top:y-r,width:n,height:n}).removeAlpha().raw().toBuffer(),s=[0,0,0]
 raw.forEach((v,i)=>s[i%3]+=v)
 return '#'+s.map(z=>Math.round(z/(n*n)).toString(16).padStart(2,'0')).join('').toUpperCase()
}
;(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true})
 try{
 let page=await b.newPage({viewport:{width:1720,height:1280}}),rows=''
 for(const k of [0,1]){
  rows+='<section><h2><strong>'+['A　原版','B　调整方案'][k]+'</strong><span>'+['云、雾和山体同时偏粉','薄云留金，峰林暗部回到青灰'][k]+'</span></h2>'
  for(let [dir,angle] of [['东岸','东岸看落日'],['西岸','西岸望峰林']]){
   rows+='<figure><img src="data:image/jpeg;base64,'+fs.readFileSync(frame(dir,k)).toString('base64')+'"><figcaption>'+angle+'</figcaption></figure>'
  }
  rows+='<div class="palette">'
  for(const z of zones){
   let rgb=await sample(z,k)
   rows+='<div><em style="background:'+rgb+'"></em><span>'+z[1]+'<small>'+rgb+'</small></span></div>'
  }
  rows+='</div></section>'
 }
 await page.setContent('<html lang="zh"><style>*{box-sizing:border-box}body{margin:0;padding:35px 42px 30px;font:23px "PingFang SC",sans-serif;color:#e9f1f6;background:#11212e}header, h2,.palette,.palette div{display:flex;align-items:center;justify-content:space-between}header{padding-bottom:20px;border-bottom:1px solid #60717b}h1{font:600 46px "Songti SC";margin:0;letter-spacing:3px}header span{font-size:24px;color:#d2e0e6;font-variant-numeric:tabular-nums}main{display:grid;grid-template-columns:1fr 1fr;gap:22px}h2{font-weight:400;font-size:22px;margin:22px 0 14px;color:#c0d2dc}strong{font-size:28px;color:white}section+section strong{color:#ffdc9b}figure{margin:0 0 13px;position:relative}img{width:100%;display:block}figcaption{position:absolute;top:14px;left:14px;background:#102332bb;padding:6px 14px;border-radius:4px;font-size:21px}em{width:49px;height:49px;border-radius:50%;border:1px solid #ffffff40}small{display:block;font:19px Menlo;color:#adc1ce;letter-spacing:.04em}.palette{margin-top:22px;font-size:21px;padding-right:9px}.palette div{gap:12px}footer{margin-top:20px;padding-top:17px;color:#a9bdc9;font-size:19px;border-top:1px solid #465a69;letter-spacing:1px}</style><body><header><h1>桂林天鹅湖　·　夕照试色</h1><span>2026.12.17　　17:21　　太阳高度 5.3°</span></header><main>'+rows+'</main><footer>两版采用相同机位、云层位置和水波。色值取自游戏画面对应区域，均为 sRGB 均值。</footer></body></html>')
 await page.evaluate(()=>document.fonts.ready)
 await page.screenshot({path:'17-21_原版与方案.jpg',quality:96,type:'jpeg',fullPage:true})
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
