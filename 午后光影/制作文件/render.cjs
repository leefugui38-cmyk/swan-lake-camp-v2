// Offline WebGL camera capture for a matched A/B at the same wind phase.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),{pathToFileURL}=require('url')
;(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal','--disable-background-timer-throttling']})
 const directory=process.env.W||'实机'
 try{
 const p=await b.newPage({viewport:{width:1440,height:810}})
 const errors=[]
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(-780))})
 p.on('pageerror',e=>{if(!errors.length)console.error(e.message);errors.push(e.message)})
 await p.goto(pathToFileURL(path.resolve(__dirname,'..','午后光影_交互对比.html')).href+'#check')
 await p.waitForFunction(()=>window.review||document.getElementById('status')?.innerText.includes('未完成'),null,{timeout:35000})
 console.log(await p.evaluate(()=>[!!window.review,document.getElementById('status')?.innerText,window.review?.sun]))
 if(errors.length)throw Error(errors[0])
 await p.waitForTimeout(390)
 await p.screenshot({path:directory+'/guiTest.jpg',type:'jpeg',quality:94})
 await p.keyboard.press('h')
 const samples=process.argv.length>2?process.argv.slice(2):['0-1041','1-1041','2-1041','0-1015','0-1056','0-1071','0-1095']
 for(const id of samples){
 const [v,t]=id.split('-').map(Number)
 for(let g=0;g<2;g++){
   await p.evaluate(([t,g,v])=>review.set(t,g,v),[t,g,v])
   await p.waitForTimeout(154)
   await p.screenshot({path:directory+'/s'+id+'-'+g+'.jpg',quality:97,type:'jpeg'})
 }
 }
 console.log('done',samples.length,errors.slice(0,3))
 }finally{await b.close()}
})().catch(e=>{console.log(e);process.exitCode=1})
