const {chromium}=require('playwright'),{pathToFileURL}=require('url'),P=require('path').resolve(__dirname,'..'),fs=require('fs')
const W=process.env.W||require('os').tmpdir()
;(async()=>{
 const br=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal','--disable-background-timer-throttling']})
 try{
 const mobile=!!process.env.MOBILE
 const p=await br.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:850},isMobile:mobile,hasTouch:mobile})
 const problems=[]
 p.on('pageerror',e=>problems.push(String(e)));p.on('console',m=>{if(m.type()==='error')problems.push(m.text().slice(0,720))})
 await p.goto(pathToFileURL(P+'/Web/index.html').href)
 await p.waitForFunction(()=>!!window.westTest)
 const shot=async label=>{await p.waitForTimeout(160);await p.screenshot({path:W+'/'+(mobile?'ph':'')+label+'.jpg',type:'jpeg',quality:94})}
 await p.click('#birdsBtn')
 await shot('birds')
 await p.click('#timeBtn')
 await p.click('[data-hour="6.6"]');await shot('riseUI')
 const read=()=>p.evaluate(()=>{let {sunTime:s,flock:f,user}=westTest;return [s.hour,s.playing,f.birds.map(b=>b.position.toArray()),user.x,user.n]})
 const first=await read()
 await p.waitForTimeout(1200)
 const second=await read()
 const moved=first[2].filter(([x,y,z],i)=>Math.hypot(x-second[2][i][0],z-second[2][i][2])>.015).length
 if(first[0]!==second[0]||second[1]||moved!==6)problems.push('Sun pause or independent swim failed')
 await p.click('[data-hour="22"]')
 await p.click('#playDay');await p.waitForTimeout(320)
 if((await read())[0]<=22)problems.push('Play failed')
 await p.click('#timeBtn')
 if(mobile){console.log({moved,problems});return}
 const report=await p.evaluate(()=>{
  const t=westTest,{shots,reason,closest,floor,lakeSide,sunTime,flock}=t
  let center=0,outer=0,inner=0,bridge=0,dry=0,wet=0,diff=0,directions=[]
  for(let i=0;i<3800;i++){
   let s=t.total*(i+.5)/3800,[x,n,h]=t.along(s),[a,b]=t.along(s+.06),d=Math.hypot(x-a,b-n)
   if(reason(x,n))center++
   diff=Math.max(diff,Math.abs(floor(x,n)-h))
   let u=(b-n)/d,v=(x-a)/d
   for(let k of [1.16,1.6,2.6]){
    if(!reason(x-k*u,n-k*v))outer++
   }
   if(reason(x+.99*u,n+.99*v))inner++
   if(n< -142.75&&n> -144.6&&x>212&&x<218&&!reason(x+u*1.25,n+v*1.25))bridge++
  }
  let points=0,minimum=100,sep=100
  for(let i=0;i<7200;i++){
   flock.update(.25,.6)
   flock.birds.forEach((o,j)=>{
    const {x,z}=o.position;minimum=Math.min(minimum,-floor(x,-z))
    for(let k=0;k<j;k++)sep=Math.min(sep,o.position.distanceTo(flock.birds[k].position))
    if(!reason(x,-z))wet++
    points++
   })
  }
  for(let h of [0,6,9,12,15,18,22,24]){
   sunTime.set(h);sunTime.step(0,t.user)
   const d=sunTime.direction,m=(h<6||h>18)?-1:1
   directions.push([h,+((h===6||h===18?1:m)*d.x).toFixed(3),+(-m*d.z).toFixed(3),+(m*d.y).toFixed(3)])
  }
  for(let i=0;i<shots.length;i++){t.jump(i);let s=shots[i];if(t.user.x!==s[2]||t.user.n!==s[3]||reason(t.user.x,t.user.n))dry++}
  return {全环中线采样:3800,中线受阻:center,内车道受阻:inner,地面与中线最大差_m:+diff.toFixed(6),路外测试点:11400,路外可进入:outer,南桥桥栏可穿越:bridge,机位数:shots.length,机位异常:dry,天鹅位置采样:points,天鹅最浅水深_m:+minimum.toFixed(3),天鹅最小间距_m:+sep.toFixed(3),天鹅水域可步入:wet,太阳方向_时刻东北上:directions}
 })
 for(let [id,h,k] of [[0,6.6,'morning'],[0,12,'noon'],[0,22,'night'],[8,17.4,'dusk'],[9,17.4,'bridge'],[1,20,'house'],[5,19,'lights'],[15,8.5,'bay'],[10,12,'slope'],[3,6.8,'sunrise']]){
  await p.evaluate(([id,h])=>{westTest.jump(id);westTest.sunTime.set(h)},[id,h])
  await shot(k)
 }
 report['暂停日照仍游动的天鹅数']=moved;report['网页异常']=problems;console.log(report)
 fs.writeFileSync(P+'/验收/网页边界与昼夜测试.json',JSON.stringify(report,null,2))
 }finally{await br.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
