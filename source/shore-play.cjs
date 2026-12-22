// End-to-end tests for the public build and the self-contained edition.
const {chromium}=require('playwright'),path=require('path'),fs=require('fs'),{pathToFileURL}=require('url'),assert=require('node:assert/strict')
const base=process.argv[2],dest=process.env.W
;(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal','--disable-background-timer-throttling']})
 try{
 for(const [mode,width,height] of [['desktop',1366,800],['mobile',390,844],['small',320,650],['file',1050,700]]){
 const mobile=width<700,offline=mode==='file'
 const url=offline?pathToFileURL(path.resolve(__dirname,'../湖岸风影/桂海晴岚_湖岸风影.html')).href:base
 const p=await b.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,timezoneId:'Europe/Paris'})
 const bad=[]
 p.on('pageerror',e=>{console.log(e);bad.push(e.message)})
 p.on('console',e=>{if(e.type()==='error'){bad.push(e.text().slice(-297));console.log(bad.at(-1))}})
 p.on('response',r=>{if(r.status()>=400)bad.push(r.url())})
 if(offline)p.on('request',r=>{if(/^https?:/.test(r.url()))bad.push(r.url())})
 await p.addInitScript(()=>{
  Date.now=()=>Date.parse('2026-09-30T18:16:20+08:00')
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>window.shared=s}})
  Object.defineProperty(navigator,'share',{value:async opts=>window.shared=opts.url})
 })
 const label=id=>p.locator('#'+id).innerText(),act=sel=>p.locator(sel)[mobile?'tap':'click']()
 const shot=title=>p.screenshot({type:'jpeg',quality:94,path:dest+'/'+mode+title+'.jpg'})
 await p.goto(url);await p.waitForSelector('#load',{state:'detached',timeout:52000})
 assert.equal(await label('clockMode'),'实时');assert.equal(await label('dayclock'),'18:16')
 await act('#timeBtn')
 await shot('skyPanel')
 const breaks=await p.evaluate(()=>Array.from(document.querySelectorAll('#solarPanel button,#solarPanel select')).filter(b=>{let r=b.getBoundingClientRect();return r.left<0||r.right>innerWidth||b.offsetWidth+2<b.scrollWidth}).map(b=>b.innerText))
 console.log(mode,'overflow',breaks)
 await act('[data-viewlight="peaks"]')
 await p.waitForTimeout(1400)
 assert.equal(await label('clockMode'),'演示')
 assert.equal(await label('where'),'黑天鹅湾')
 console.log('first',mode,await label('dayclock'))
 if(!offline){await act('#shareBtn');assert.equal(await p.evaluate(()=>window.shared),url+'#peaks')}
 await act('#timeBtn');await act('#playDay')
 const hold=await label('dayclock')
 await p.waitForTimeout(350)
 assert.equal(await label('dayclock'),hold)
 await act('#playDay');await p.waitForTimeout(1520)
 assert.notEqual(await label('dayclock'),hold)
 await act('#timeBtn');await shot('skyLook')
 await act('#timeBtn');await act('#returnLive');await p.waitForTimeout(300)
 assert.equal(await label('dayclock'),'18:16')
 await p.selectOption('#cloudMood','azure')
 await p.selectOption('#windDir','270')
 await p.locator('#windSpeed').fill('0');assert.equal(await label('windFlow'),'静风')
 await p.locator('#windSpeed').fill('14');assert.equal(await label('windFlow'),'吹向东')
 await p.selectOption('#windDir','90');assert.equal(await label('windFlow'),'吹向西')
 await p.selectOption('#cloudMood','sheet')
 assert.deepEqual(bad,[])
 console.log(mode,'pass');await p.close()
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
