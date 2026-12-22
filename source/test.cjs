const {chromium}=require('playwright'),{pathToFileURL}=require('url'),P=require('path').resolve(__dirname,'..'),W=process.env.W||require('os').tmpdir()
;(async()=>{
let b=await chromium.launch({channel:'chrome',headless:true,args:process.env.CPU?['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-background-timer-throttling']:['--enable-gpu','--use-angle=metal','--disable-background-timer-throttling']}),mobile=!!process.env.MOBILE
try{
let p=await b.newPage({viewport:mobile?{width:390,height:844}:{width:+process.env.WIDTH||1080,height:+process.env.HEIGHT||675},isMobile:mobile,hasTouch:mobile})
p.on('pageerror',e=>console.log('PAGE ERROR',e.stack?.slice(0,700)));p.on('console',m=>console.log(m.type(),m.text().slice(0,1400)))
await p.goto(pathToFileURL(P+'/Web/index.html').href)
await p.waitForFunction(()=>!!window.westTest,null,{timeout:50000})
console.log(await p.evaluate(()=>{let {shots,reason,closest,floor,calls}=westTest;return [calls,...shots.map(([l,t,x,n])=>[t,reason(x,n),+closest(x,n).dist.toFixed(2),+floor(x,n).toFixed(2)])]}))
let shot=async name=>{await p.screenshot({path:W+'/'+(mobile?'phone':'walk')+name+'.jpg',type:'jpeg',quality:92,timeout:60000});console.log(name)}
await shot('0')
const audit=await p.evaluate(()=>{
 const {shots,user,reason,along,floor,closest,total}=westTest
 let errors=[],maxSlope=0
 for(let n=0;n<=3400;n++){
  let s=total*n/3400,[x,y,z]=along(s),ground=floor(x,y)
  if(reason(x,y)||Math.abs(z-ground)>.01)errors.push([s,x,y,z,ground,reason(x,y)])
  maxSlope=Math.max(maxSlope,Math.abs(z-along(s+.25)[2])*4)
 }
 function route(b){let hits=[]
  for(let i=1;i<b.length;i++){
   let [u,v]=b[i-1],[a,c]=b[i],n=Math.ceil(Math.hypot(a-u,c-v)/.10)
   for(let k=0;k<n;k++){let x=u+(a-u)*k/n,y=v+(c-v)*k/n;if(reason(x,y))hits.push([x,y,reason(x,y)])}
  }return [hits.length,hits.slice(0,3)]
 }
 return {stations:shots.filter(s=>reason(s[2],s[3])).length,loop:errors.length,examples:errors.slice(0,3),maxSlope,west:route([[22.44,32.5],[27,32.5],[28.7,34.2]]),outsideBlocked:!!reason(17.72,32.5),pier:route([[62,97.9],[63.82,96.4],[63.82,85.01],[66.45,85.01],[66.45,82.9],[78,82.9]])}
})
console.log('audit',JSON.stringify(audit));if(!mobile)require('fs').writeFileSync(W+'/audit.json',JSON.stringify(audit,null,2))
if(mobile){await p.tap('#mapBtn');await shot('Map');await p.tap('#stationList button:nth-child(10)');await shot('9');let pad=await p.locator('#pad').boundingBox();let x=pad.x+pad.width/2,y=pad.y+pad.height/2;await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x,y-40);await p.waitForFunction(()=>westTest.user.x<220.85,null,{timeout:25000});await p.mouse.up();console.log("joystick",await p.evaluate(()=>westTest.user.x));return}
if(process.env.INPUT){
 await p.keyboard.down('w');await p.waitForFunction(()=>westTest.user.x>29,null,{timeout:25000});await p.keyboard.up('w');console.log('Walk',await p.evaluate(()=>westTest.user))
 await p.keyboard.press('m');await shot('Map');await p.click('#stationList button:nth-child(10)');await p.keyboard.press('v');await shot('Third')
 await p.keyboard.press('g');await p.waitForFunction(()=>westTest.step>1.4);await p.keyboard.press('Space');console.log('Auto',await p.evaluate(()=>[westTest.tour,westTest.step,westTest.user]));await shot('Tour');await p.keyboard.press('p');await shot('Pic');await p.keyboard.press('Escape');await p.keyboard.press('v')
}
for(let i of process.argv.slice(2).map(Number)){
 await p.evaluate(n=>{westTest.jump(n)},i)
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1)))))
 await shot(i)
}
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
