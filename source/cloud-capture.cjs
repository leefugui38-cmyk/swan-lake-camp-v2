// Run the actual packed Site at local fixed times and both orientations.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
const url=process.argv[2],dest=process.env.W+'/soft'
;(async()=>{
const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal','--disable-background-timer-throttling']})
try{
const W=+(process.env.WIDTH||1440),H=+(process.env.HEIGHT||810)
const p=await b.newPage({viewport:{width:W,height:H},timezoneId:'America/New_York'})
const failures=[]
p.on('pageerror',e=>{if(!failures.length)console.log(e);failures.push(e.message)})
p.on('console',m=>{if(m.type()==='error'){if(!failures.length)console.error(m.text().slice(-1700));failures.push(m.text().slice(-300))}})
await p.addInitScript(()=>{window.Q=[];window.requestAnimationFrame=cb=>Q.push(cb);window.fixed=Date.parse('2026-12-20T15:08:00+08:00');Date.now=()=>fixed})
await p.goto(url+'#sky',{waitUntil:'domcontentloaded'})
await p.waitForFunction(()=>!document.querySelector('#load')||document.getElementById('status')?.innerText.includes('加载未完成'),null,{polling:100,timeout:55000})
if(failures.length)throw Error(failures[0])
await p.evaluate(()=>{
 let ts=performance.now()+100
 const g=document.getElementById('world')
 window.advance=(count,dt=.16)=>{
   for(let n=0;n<count;n++){ts+=dt*1000;for(const cb of Q.splice(0))cb(ts)}
   return [g.toDataURL('image/png').split(',')[1],document.getElementById('dayclock').innerText]
 }
})
async function get(file,count=1){
 const [data,time]=await p.evaluate(count=>advance(count),count)
 fs.writeFileSync(path.join(dest,file+'.png'),Buffer.from(data,'base64'))
 console.log(file,time)
 if(failures.length)throw Error(failures[0])
}
const prefix=process.argv[3]
await get(prefix+'-68',2)
for(let a of ['48','137']){
 await p.evaluate(a=>new Promise(res=>{window.addEventListener('hashchange',()=>res(),{once:true});location.hash='sky'+a}),a)
 await get(prefix+'-'+a,2)
}
await p.evaluate(()=>{document.querySelector('[data-viewlight="golden"]').click()
 const d=document.querySelector('#sunRange');d.value=1052;d.dispatchEvent(new Event('input'))})
await get(prefix+'-west',3)
}finally{await b.close()}
})()
