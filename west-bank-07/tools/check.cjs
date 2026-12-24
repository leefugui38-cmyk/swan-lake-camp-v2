/* node tools/check.cjs [http://127.0.0.1:18707/] [label] [--until=portrait|chair|canopy|tea|give|sit|stand]
 * Optional --angles for an extra profile, --mobile for a separate touch-only
 * check, --night for 22:21. No server/build required from this script. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const args=process.argv.slice(2)
const pos=args.filter(a=>!a.startsWith('--'))
const target=new URL(pos[0]||'http://127.0.0.1:18707/')
if(target.protocol!=='http:'||!['127.0.0.1','localhost','[::1]'].includes(target.hostname)||target.username||target.password)throw Error('Use a loopback HTTP URL.')
const label=pos[1]||new Date().toISOString().slice(0,19).replaceAll(':','-')
if(!/^[\w-]+$/.test(label))throw Error('Use a simple filename label.')
const phone=args.includes('--mobile'),night=args.includes('--night')
const last=args.find(a=>a.startsWith('--until='))?.slice(8)||'stand'
if(!['portrait','chair','canopy','tea','give','sit','stand'].includes(last))throw Error('Invalid --until')
const out=path.join(__dirname,'..','out','checks',label)
const {chromium}=require('playwright')
fs.mkdirSync(out,{recursive:true})
const log=path.join(out,'play.log')
fs.writeFileSync(log,'')
const report={started:new Date().toISOString(),url:target.href,last,phone,clock:night?'22:21':'15:21',screens:[],errors:[],pass:false}
const record=(event,data)=>{console.log(event,data);fs.appendFileSync(log,new Date().toISOString()+' '+event+' '+JSON.stringify(data)+'\n')}
function save(){fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2))}
async function run(browser){
 const kind=phone?'mobile':'desktop'
 const page=await browser.newPage({viewport:phone?{width:412,height:860}:{width:1280,height:760},isMobile:phone,hasTouch:phone,serviceWorkers:'block'})
 const err=msg=>{report.errors.push(msg);record('ERROR',msg)}
 page.on('pageerror',e=>err(e.stack?.slice(0,900)||e.message))
 page.on('console',e=>{if(e.type()==='error'&&!e.text().includes('404'))err(e.text().slice(0,500))})
 page.on('response',async r=>{
   const p=new URL(r.url()).pathname
   if(r.status()>=400&&!p.endsWith('favicon.ico'))err(r.status()+' '+p)
   if(/^\/west-[\w-]+\.js$/.test(p)){
     report.bundle=p
     try{report.sha256=crypto.createHash('sha256').update(await r.body()).digest('hex')}catch{}
   }
 })
 await page.route('**/*',route=>{
   const u=new URL(route.request().url())
   if(u.origin!==target.origin)return route.abort()
   if(u.pathname==='/api/guilin')return route.fulfill({json:{epoch:Date.UTC(2026,11,24,night?14:7,21),current:null}})
   if(u.pathname==='/favicon.ico')return route.fulfill({status:204})
   return route.continue()
 })
 let phase='load'
 const key=k=>page.keyboard.press(k),down=k=>page.keyboard.down(k),up=k=>page.keyboard.up(k)
 const state=()=>page.evaluate(()=>window.qa?.()||{})
 const until=async(name,fn,arg=null)=>{phase=name;const h=await page.waitForFunction(fn,arg,{timeout:31000});await h.dispose()}
 const advance=async seconds=>until('advance '+seconds,t=>qa().t>=t,(await state()).t+seconds)
 const shot=async name=>{
   phase=name
   const s=await state(),file=kind+'-'+name+'.jpg'
   await page.screenshot({path:path.join(out,file),quality:93,timeout:22000})
   report.screens.push({kind,name,file,state:s})
   record(kind+' '+name,{t:+s.t?.toFixed(2),cta:s.cta,step:s.idx,levels:s.levels})
   save()
 }
 const go=async(name,walk=false)=>{
   await key('g')
   if(walk){await until('walk',()=>qa().move>.3);await advance(.40);await shot('05-walk')}
   await until('route to '+name,x=>!qa().route&&qa().cta[0]?.includes(x),name)
   await advance(.12)
 }
 const release=async()=>{await up('e');await until('release',()=>!qa().task&&qa().cta.length>0);await advance(.10)}
 try{
  await page.goto(target.href,{waitUntil:'domcontentloaded',timeout:35000})
  await page.waitForFunction(()=>document.querySelector('#world')&&(!document.querySelector('#load')||document.querySelector('#load.ready')),null,{timeout:45000})
  if(!(await page.evaluate(()=>typeof window.qa==='function')))throw Error('Missing test helper window.qa. Use the local test bundle.')
  report.clockShown=await page.locator('#dayclock').textContent()
  await until('ready',()=>window.qa&&qa().t>.7&&qa().cta?.[0]?.includes('搬起琥珀椅'))
  await page.waitForSelector('#load',{state:'detached',timeout:5500})
  await shot('00-start')
  const portrait=async (name,selector,title)=>{
   if(phone)await page.tap(selector)
   else await key('v')
   await until('portrait '+name,title=>!document.querySelector('#sitter').hidden&&document.querySelector('#swap span').textContent.includes(title),title)
   await advance(.24)
   await shot(name)
  }
  await portrait('00a-host','#portrait','主角')
  await portrait('00b-guest','#swap','阿禾')
  if(!phone&&args.includes('--angles')){
   await page.mouse.move(590,360);await page.mouse.down()
   await page.mouse.move(375,353,{steps:10});await page.mouse.up()
   await advance(.18);await shot('00c-profile')
  }
  if(phone)await page.tap('#leaveShot');else await key('Escape')
  await until('return to camp',()=>document.querySelector('#sitter').hidden&&document.querySelector('#portrait').getAttribute('aria-pressed')==='false')
  if(last==='portrait'){report.completed='portrait';return}
  if(phone){
   const pad=await page.locator('#pad').boundingBox()
   if(!pad||pad.width<50)throw Error('Mobile joystick unavailable')
   const pt={x:pad.x+pad.width*.5,y:pad.y+pad.height*.5}
   const cdp=await page.context().newCDPSession(page)
   const send=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
   const prior=await state()
   await send('touchStart',[pt]);await send('touchMove',[{x:pt.x+pad.width*.44,y:pt.y}])
   await until('joystick move',o=>Math.hypot(qa().x-o.x,qa().z-o.z)>.265,prior)
   await shot('01-walk')
   await send('touchEnd',[]);await until('joystick stop',()=>qa().move<.04)
   await advance(.41);await shot('02-stop')
   const after=await state()
   report.completed='mobile'
   report.mobile={meters:Math.hypot(after.x-prior.x,after.z-prior.z),stopped:after.move<.04}
   return
  }
  await key('e')
  await until('start carrying',()=>qa().grip)
  // Q modifies the requested chair angle in simulation time, including the
  // approach. Release before rotation and wait for the player's actual yaw.
  await down('q');await advance(1.085);await up('q')
  await until('bend to grip',()=>qa().arm>.035)
  await shot('01-grip')
  await until('lifting',()=>qa().arm>.99)
  await advance(.32);await shot('02-turn')
  await until('rotation',()=>Math.abs(qa().a)<.24&&qa().arm>.99&&!qa().refuse)
  await shot('03-hold');await key('e')
  await until('chair set',()=>!qa().grip&&qa().idx===2)
  await shot('04-place')
  if(last==='chair'){report.completed='chair';return}
  await go('抬杆',true)
  await down('e');await until('raise',()=>qa().h>1.89);await shot('06-pole')
  await until('reach pole',()=>qa().h>2.26);await release()
  await go('收绳');await down('e');await until('pull rope',()=>qa().tau>.40);await shot('07-rope')
  await until('rope taut',()=>qa().tau>.741);await release()
  await until('guest sits',()=>qa().npcSit>.91)
  if(last==='canopy'){report.completed='canopy';return}
  await go('斟茶')
  for(let i=0;i<2;i++){
    await down('e');await until('pour '+i,j=>qa().levels[j]>.25,i);await shot(i?'09-pour-self':'08-pour-guest')
    await until('stop pouring '+i,j=>qa().levels[j]>.68,i);await release()
    const v=(await state()).levels[i]
    if(v<.60||v>.96)throw Error('Tea level '+v)
  }
  if(last==='tea'){report.completed='tea';return}
  await key('e');await until('pick cup',()=>qa().handCup===0);await shot('10-cup')
  await go('递茶');await key('e');await until('offering tea',()=>!qa().cta.length)
  await advance(1.54);await shot('10b-approach')
  await until('cup handoff',()=>qa().served);await shot('11-give')
  await until('served',()=>qa().served&&qa().cta.length>0)
  await shot('12-received')
  if(last==='give'){report.completed='give';return}
  await go('取自己');await key('e');await until('take own cup',()=>qa().handCup===1)
  await go('坐下');await key('e');await until('lower',()=>qa().sitting)
  await advance(.58);await shot('13-sit')
  await until('sip',()=>qa().done&&qa().sip>0);await advance(.78);await shot('14-sip')
  await until('drank',()=>qa().sip<=0&&qa().idx===6)
  await advance(.39);await shot('15-finish')
  const finish=await state()
  if(!(finish.sitting&&finish.served&&finish.done&&finish.npcSit>.90&&finish.handCup===1&&finish.h>=2.1&&finish.tau>=.65))throw Error('Incomplete tea route')
  if(last==='sit'){report.completed='sit';return}
  await key('f');await advance(.62);await shot('16-rise')
  await until('stand',()=>!qa().sitting&&qa().cta.length>0)
  await advance(.36);await shot('17-stand')
  report.desktop={finish,stand:await state()}
  report.completed='stand'
 }catch(e){
  err(phase+' '+e.message)
  try{await shot('error');record('error state',await state())}catch{}
 }finally{await page.close();save()}
}
;(async()=>{
 record('start',{target:target.href,out,last,phone,clock:report.clock})
 const browser=await chromium.launch({channel:process.env.PW_CHANNEL||'chrome',args:['--enable-unsafe-swiftshader','--use-angle=metal']})
 try{await run(browser)}finally{await browser.close()}
 report.finished=new Date().toISOString()
 report.pass=!!(!report.errors.length&&(phone&&last!=='portrait'?report.mobile?.stopped&&report.mobile?.meters>.25:report.completed===last))
 save();record('PASS',report.pass);if(!report.pass)process.exitCode=1
})().catch(e=>{record('fatal',e.stack);report.errors.push(e.message);save();process.exitCode=1})
