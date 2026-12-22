const path=require('path')
const fs=require('fs'),{chromium}=require('playwright')
process.chdir(path.resolve(__dirname,'..'))
;(async()=>{
const b=await chromium.launch({channel:'chrome',headless:true})
try{
const p=await b.newPage({viewport:{width:1920,height:1020}})
const data=[['12:00','白云与青峰'],['15:00','云影过湖'],['16:30','岩壁受光'],['17:21','云缘透金'],['18:00','山口余晖'],['18:30','暮蓝湖面']]
let out=''
for(let [t,caption] of data){
out+='<section><div><b>'+t+'</b><span>'+caption+'</span></div>'
for(let v of ['东岸','西岸'])out+='<img src="data:image/jpeg;base64,'+fs.readFileSync('实机/'+t.replace(':','-')+'_'+v+'_方案.jpg').toString('base64')+'">'
out+='</section>'
}
await p.setContent('<html lang="zh"><style>*{box-sizing:border-box}body{margin:0;background:#102231;color:#eef1f5;padding:32px 46px 44px;font:26px "PingFang SC",sans-serif}header,div{display:flex;justify-content:space-between;align-items:center}header{border-bottom:1px solid #8596ab85;padding-bottom:23px;margin-bottom:16px}h1{font:600 53px "Songti SC",serif;letter-spacing:.04em;margin:0}header span{font-size:25px;color:#c6d2dc}main{display:grid;grid-template-columns:repeat(3,1fr);gap:26px 19px}section{min-width:0}div{padding:12px 0 17px;justify-content:flex-start;gap:22px}div span{font-size:25px;color:#d1dde6}b{font:500 40px "Helvetica Neue",sans-serif;color:#ffe0a3;letter-spacing:.03em}img{display:block;width:100%;height:285px;object-fit:cover;object-position:50% 55%}img+img{margin-top:4px}</style><header><h1>桂林天鹅湖　·　从正午到夜幕</h1><span>2026 年 12 月 17 日　　上图向西看云　/　下图向东望峰林</span></header><main>'+out+'</main>')
await p.evaluate(()=>document.fonts.ready)
await p.screenshot({path:'午后光影_六时段.jpg',fullPage:true,type:'jpeg',quality:96})
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
