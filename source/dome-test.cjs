// Run the actual packed Site at local fixed times and both orientations.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
const url=process.argv[2],dest=process.env.W
;(async()=>{
const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal','--disable-background-timer-throttling']})
try{
const p=await b.newPage({viewport:{width:1280,height:720},timezoneId:'America/New_York'})
const failures=[]
p.on('pageerror',e=>{if(!failures.length)console.log(e);failures.push(e.message)})
p.on('console',m=>{if(m.type()==='error'){if(!failures.length)console.error(m.text().slice(-1700));failures.push(m.text().slice(-300))}})
await p.addInitScript(()=>{window.Q=[];window.requestAnimationFrame=cb=>Q.push(cb);window.fixed=Date.parse('2026-12-20T15:08:00+08:00');Date.now=()=>fixed})
await p.goto(url+'#clouds',{waitUntil:'domcontentloaded'})
await p.waitForFunction(()=>!document.querySelector('#load')||document.getElementById('status')?.innerText.includes('加载未完成'),null,{polling:100,timeout:55000})
if(failures.length)throw Error(failures[0])
await p.evaluate(()=>{
 let ts=performance.now()+100
 const g=document.getElementById('world')
 window.advance=(count,dt=.16)=>{
   for(let n=0;n<count;n++){ts+=dt*1000;for(const cb of Q.splice(0))cb(ts)}
   return [g.toDataURL('image/jpeg',.96).split(',')[1],document.getElementById('dayclock').innerText]
 }
})
async function get(file,count=1){
 const [data,time]=await p.evaluate(count=>advance(count),count)
 fs.writeFileSync(path.join(dest,file+'.jpg'),Buffer.from(data,'base64'))
 console.log(file,time)
 if(failures.length)throw Error(failures[0])
}
async function set(hour,mood='auto',angle='clouds'){
 await p.evaluate(([h,m,a])=>{
  document.querySelector('[data-viewlight="'+a+'"]').click()
  document.querySelector('#cloudMood').value=m
  const d=document.getElementById('sunRange');d.value=h;d.dispatchEvent(new Event('input'))
 },[hour,mood,angle])
}
const label=process.argv[3]||'v9'
await set(908)
async function frame(yaw,pitch,t=0){
 await p.evaluate(([yaw,pitch,t])=>{
  const w=window.westTest
  if(t)w.weather.step(t,w.sunTime,{x:-.63,y:.55,z:.51},w.user)
  w.user.yaw=yaw;w.user.pitch=Math.PI*pitch/180
 },[yaw,pitch,t])
}
for(let a of [68,137,48,205,256,310,2,90]){
 await frame(a,a===90?69:21);await get(label+'a'+a,2)
}
for(let [i,t] of [60,240,300,300,300,600,1200,3600].entries()){
 await frame(68,21,t);await get(label+'b'+i,2)
}
assert.deepEqual(failures,[])
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
