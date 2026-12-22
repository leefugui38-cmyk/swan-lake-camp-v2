const {chromium}=require('playwright'),{pathToFileURL}=require('url'),P=require('path').resolve(__dirname,'..'),fs=require('fs')
;(async()=>{
 let br=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal','--disable-background-timer-throttling']})
 try{
 let p=await br.newPage({viewport:{width:960,height:600}}),problems=[]
 p.on('pageerror',e=>problems.push(String(e)))
 p.on('console',m=>{if(m.type()==='error')problems.push(m.text().slice(0,400))})
 await p.addInitScript(()=>{
   const tick=window.requestAnimationFrame.bind(window),origin=performance.now()
   window.requestAnimationFrame=fn=>tick(t=>fn(origin+(t-origin)*8))
 })
 await p.goto(pathToFileURL(P+'/Web/index.html').href)
 await p.waitForFunction(()=>!!window.westTest)
 let start=await p.evaluate(()=>{
  const t=westTest,s=t.closest(t.user.x,t.user.n).s;window.monitor={samples:0,max:0,blocked:0,opened:false,bridge:false}
  function watch(){
   const v=window.monitor;if(t.tour){
    v.opened=true;v.samples++
    let {x,n}=t.user,d=t.closest(x,n).dist
    v.max=Math.max(v.max,d)
    if(t.reason(x,n))v.blocked++
    if(x>212&&x<219&&n< -140)v.bridge=true
   }
   if(t.tour||!v.opened)requestAnimationFrame(watch)
  }
  watch();return t.along(s)
 })
 await p.keyboard.press('g');await p.keyboard.down('Shift')
 await p.waitForFunction(()=>window.monitor.opened&&!westTest.tour&&westTest.step>843,null,{timeout:110000})
 let report=await p.evaluate(([x,y])=>{let t=westTest,v=window.monitor;return {路程_m:+t.step.toFixed(3),起终点平面间距_m:Math.hypot(t.user.x-x,t.user.n-y),监测帧:v.samples,最大偏离中线_m:v.max,阻挡帧:v.blocked,过桥:v.bridge,条件:"使用加速测试时钟和 Shift 前进，验证环路逻辑"}},start)
 report['错误']=problems;console.log(report)
 fs.writeFileSync(P+'/验收/整圈行走测试.json',JSON.stringify(report,null,2))
 }finally{await br.close()}
})()
