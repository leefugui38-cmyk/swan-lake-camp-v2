const {chromium}=require('playwright'),{pathToFileURL}=require('url'),P=require('path').resolve(__dirname,'..'),fs=require('fs')
;(async()=>{
 let br=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal','--disable-background-timer-throttling']})
 try{
 let p=await br.newPage({viewport:{width:1280,height:720}})
 p.on('pageerror',e=>console.error(e))
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,500))})
 await p.goto(process.argv[2]+'#sky')
 await p.waitForFunction(()=>!!window.westTest,null,{timeout:40000})
 const name=await p.evaluate(()=>{let gl=document.getElementById('world').getContext('webgl2'),ext=gl.getExtension('WEBGL_debug_renderer_info');return ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'unavailable'})
 console.log('renderer',name)
 if(name.includes('SwiftShader'))return
 let report={renderer:name,width:1280,height:720,mode:'headless Chrome · WebGL2 · animated view',runs:[]}
 for(let n of [0,6,13,15]){
 let q=await p.evaluate(async i=>{
  const t=window.westTest;t.jump(i);t.sunTime.set(15.33);let original=t.user.yaw
  const tick=()=>new Promise(r=>requestAnimationFrame(r))
  for(let k=0;k<8;k++)await tick()
  window.dispatchEvent(new KeyboardEvent('keydown',{code:'ArrowRight'}))
  let times=[],start=performance.now(),last=start,fr=t.count
  while(performance.now()-start<2100){
   let now=await tick();t.user.yaw=original+13*Math.sin((now-start)/700)
   if(now>last)times.push(now-last)
   last=now
  }
  window.dispatchEvent(new KeyboardEvent('keyup',{code:'ArrowRight'}))
  let fps=(t.count-fr)*1000/(performance.now()-start)
  times.sort((a,b)=>a-b);return {name:t.shots[i][1],fps:+fps.toFixed(1),p95_ms:+times[Math.floor(times.length*.95)].toFixed(1),triangles:t.tris,draws:t.calls}
 },n)
 report.runs.push(q);console.log(q)
 }
 fs.writeFileSync(process.env.W+'/shore/bench.json',JSON.stringify(report,null,2))
 }finally{await br.close()}
})()
