const {chromium}=require('playwright'),assert=require('node:assert/strict'),{pathToFileURL}=require('url')
const dest=process.env.W||require('os').tmpdir(),url=process.argv[2]||'http://127.0.0.1:8896/'
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal','--disable-background-timer-throttling']})
 try{
 for(let phone of [false,true]){
  const p=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1440,height:810},isMobile:phone,hasTouch:phone,timezoneId:'Europe/London'})
  const faults=[]
  p.on('pageerror',e=>faults.push(e.message));p.on('console',m=>{if(m.type()==='error')faults.push(m.text().slice(0,450))})
  p.on('response',r=>{if(r.status()>=400)faults.push(r.status()+' '+r.url())})
  const shot=title=>p.screenshot({type:'jpeg',quality:94,path:dest+'/wind'+(phone?'P':'D')+title+'.jpg'})
  const get=id=>p.locator('#'+id).innerText()
  const go=async mark=>{
   const res=await p.goto(url+'#'+mark,{waitUntil:'domcontentloaded',timeout:55000})
   await p.waitForSelector('#load',{state:'detached',timeout:95000})
   await p.waitForTimeout(470);if(res)assert.equal(res.status(),200)
  }
  await go('golden')
  assert.equal(await get('clockMode'),'演示')
  const time=await get('dayclock')
  await p.waitForTimeout(1540);await shot('Gold')
  assert.notEqual(await get('dayclock'),time)
  console.log('72s sequence',phone?'portrait':'landscape',time,await get('dayclock'))
  await p.click('#timeBtn')
  await p.click('#playDay');assert.equal(await get('clockMode'),'预览')
  await p.click('#playDay');assert.equal(await get('clockMode'),'演示')
  await p.click('[data-viewlight="clouds"]');await p.waitForTimeout(300)
  assert.equal(await get('where'),'黑天鹅湾');assert.equal(await get('dayclock'),'16:00')
  await shot('Day');await p.click('#timeBtn')
  await p.selectOption('#windDir','270')
  assert.equal(await get('windFlow'),'吹向东')
  await p.locator('#windSpeed').fill('0');assert.equal(await get('windFlow'),'静风')
  await p.locator('#windSpeed').fill('13.5')
  await p.selectOption('#windDir','90')
  assert.equal(await get('windFlow'),'吹向西')
  await shot('Manual')
  await p.selectOption('#windDir','auto')
  await p.click('#returnLive')
  assert.equal(await get('clockMode'),'实时')
  await p.click('[data-viewlight="golden"]')
  assert.equal(await get('clockMode'),'演示')
  await go('clouds');assert.equal(await get('where'),'黑天鹅湾');assert.equal(await get('dayclock'),'16:00')
  await p.click('#timeBtn');await p.click('#returnLive');await p.click('#timeBtn')
  assert.deepEqual(faults,[])
  console.log('wind & time controls ok',await get('clockMode'),await get('dayclock'))
  await p.close()
 }
 if(!process.argv[2]){
  const p=await browser.newPage()
  await p.goto(pathToFileURL(require('path').resolve(__dirname,'../Web/index.html')).href+'#clouds')
  await p.waitForFunction(()=>!!window.westTest)
  const tracks=await p.evaluate(()=>{
   const w=window.westTest,steps=[]
   const rate=document.getElementById('windSpeed'),wind=document.getElementById('windDir')
   const one=()=>w.weather.fields.lowMove.value.clone()
   for(const [deg,v] of [[0,8],[90,8],[180,8],[270,8],[315,0]]){
    wind.value=deg;wind.dispatchEvent(new Event('change'));rate.value=v;rate.dispatchEvent(new Event('input'))
    let h=one(),lo=w.weather.fields.highMove.value.clone()
    w.weather.step(1,w.sunTime,{x:0,y:1,z:0},w.user)
    steps.push([one().sub(h).toArray(),w.weather.fields.highMove.value.clone().sub(lo).toArray()])
   }
   return steps
  })
  const expected=[[0,-8],[-8,0],[0,8],[8,0],[0,0]]
  tracks.forEach(([a,b],i)=>a.forEach((d,j)=>{assert(Math.abs(d-expected[i][j])<.0001);assert(Math.abs(b[j]-1.39*d)<.0001)}))
  console.log('verified signed drift, upper layer ratio & calm',JSON.stringify(tracks))
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
