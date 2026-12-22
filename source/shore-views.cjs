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
const prefix='shore/'+(process.argv[3]||'old')
const views=[
 [13,285,30,34,65.65,651],[13,295,29,33.4,65.9,880],[13,314,28,34.2,64.5,1024],[13,268,32,34.6,66.3,960],
 [6,92,29,46.1,76.15,650],[6,79,28,45.8,76.15,941],[6,137,10,103.4,114.8,900],[6,138,9,103.4,114.8,982],
 [6,148,17,107,116.4,945],[6,154,12,104.4,115.61,943],[6,153,11,104.4,115.61,840],[6,143,21,106,115.55,1024],
 [6,108,22,54.3,85.4,765],[6,107,17,54.3,85.4,974],[6,136,24,53.3,88.1,977],[6,121,20,55,87,946],
 [13,191,30,45.8,79.85,817],[13,176,28,45.9,79.04,856],[13,233,24,51.44,79.8,879],[13,178,36,49.1,79.1,865]]
for(const [i,[id,yaw,pitch,x,y,t]] of views.entries()){
 const q=await p.evaluate(([id,yaw,pitch,x,y,t])=>{
  let w=westTest;w.jump(id);w.sunTime.set((t||908)/60)
  if(x){w.user.x=x;w.user.n=y}
  w.user.yaw=yaw;w.user.pitch=pitch*Math.PI/180
  return [w.reason(w.user.x,w.user.n),w.tris,w.calls]
 },[id,yaw,pitch,x,y,t])
 await get(prefix+i, x?4:2);console.log(q)
}
assert.deepEqual(failures,[])
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
