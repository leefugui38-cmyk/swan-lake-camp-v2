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
 [13,338,12],[13,310,24],[13,327,32,27.1,55.3],[13,313,31,34.6,64.5],[6,130,8],[6,150,15,103.6,115.2],[5,267,15],[15,68,21],[15,48,21],[15,137,21],[7,246,19,232,43,1035],[15,104,9,57.25,26.8,1075],[0,327,7],[15,277,8],[9,112,5]]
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
