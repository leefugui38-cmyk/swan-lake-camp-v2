// Exercise the links and sharing on the shipping build, without sending anything.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
const base=process.argv[2],dir=process.env.W
;(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
 try{
 for(let mobile of [true,false]){
  const p=await b.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:810},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1,timezoneId:'America/New_York'})
  let bad=[]
  p.on('pageerror',e=>bad.push(String(e)))
  p.on('response',r=>{if(r.status()>=400)bad.push(r.url())})
  p.on('console',e=>{if(e.type()==='error')bad.push(e.text().slice(-260))})
  await p.addInitScript(()=>{
   Date.now=()=>Date.parse('2026-12-20T15:08:00+08:00')
   Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>window.shared=s}})
   Object.defineProperty(navigator,'share',{value:async o=>window.shared=o.url})
  })
  const act=id=>p.locator('#'+id)[mobile?'tap':'click']()
  for(let suffix of ['trees','leaves','willow','sky','sky137','sky48']){
   const url=base+'#'+suffix
   await p.goto(url,{waitUntil:'domcontentloaded'})
   await p.waitForSelector('#load',{state:'detached',timeout:55000})
   await p.waitForTimeout(680)
   await p.screenshot({type:'jpeg',quality:96,path:path.join(dir,(mobile?'m-':'pc-')+suffix+'.jpg')})
   assert.equal(await p.locator('#dayclock').innerText(),({trees:'15:45',leaves:'15:41',willow:'16:17'})[suffix]||'15:08')
   assert.equal(await p.locator('#clockMode').innerText(),'预览')
   assert.equal(await p.evaluate(()=>typeof window.westTest),'undefined')
   await act('shareBtn')
   assert.equal(await p.evaluate(()=>window.shared),url)
   await act('timeBtn');await act('returnLive')
   await p.waitForTimeout(200)
   assert.equal(await p.evaluate(()=>location.hash),'')
   assert.equal(await p.locator('#clockMode').innerText(),'实时')
   await act('timeBtn')
   console.log(mobile,suffix,'pass')
   assert.deepEqual(bad,[])
  }
  await p.close()
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
