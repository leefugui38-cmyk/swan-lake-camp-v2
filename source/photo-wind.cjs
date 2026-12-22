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
await p.addInitScript(()=>{window.Q=[];window.requestAnimationFrame=cb=>Q.push(cb);window.fixed=Date.parse('2026-12-20T16:00:00+08:00');Date.now=()=>fixed})
await p.goto(url+'#cirrus',{waitUntil:'domcontentloaded'})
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

await get('cirrus',4)
assert.equal(await p.locator('#dayclock').innerText(),'15:53')
async function wind(deg,speed){
 await p.evaluate(([deg,speed])=>{
  const sel=document.getElementById('windDir'),rate=document.getElementById('windSpeed')
  sel.value=deg;sel.dispatchEvent(new Event('change'))
  rate.value=speed;rate.dispatchEvent(new Event('input'))
 },[deg,speed])
}
await set(1039,'crown')
await wind(270,0); await get('still0',22);await get('still1',22)
await wind(270,14); await get('blown',91)
await wind(270,0)
for(const hr of [1099,1220,1330,2,238,402,720]){await set(hr,'crown');await get('night'+hr,2)}
const measure=async label=>require('sharp')(path.join(dest,label+'.jpg')).extract({left:180,top:130,width:912,height:239}).raw().toBuffer()
const base=await measure('still0')
const change=async label=>(await measure(label)).reduce((sum,v,i)=>sum+Math.abs(v-base[i]),0)/base.length
const still=await change('still1'),windy=await change('blown')
console.log({still,windy});assert(still<.15&&windy>still+1)
assert.deepEqual(failures,[])
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
