const {chromium}=require('playwright'),assert=require('node:assert/strict')
const dir=process.env.W||require('os').tmpdir()
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
 try{
  for(let mobile of [false,true]){
   const page=await browser.newPage({timezoneId:mobile?'America/Los_Angeles':'Europe/Paris',viewport:mobile?{width:390,height:844}:{width:1320,height:792},isMobile:mobile,hasTouch:mobile})
   const errors=[],url=process.argv[2]+(mobile?'#16':'')
   page.on('pageerror',e=>errors.push(String(e).slice(0,420)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))})
   page.on('response',r=>{if(r.status()>=400)errors.push([r.url(),r.status()])})
   const shot=k=>page.screenshot({path:dir+'/host'+(mobile?'M':'')+k+'.jpg',quality:93,type:'jpeg'})
   try{
    const r=await page.goto(url,{waitUntil:'domcontentloaded',timeout:40000})
    console.log(r.status(),page.url(),await page.title())
    await page.waitForSelector('#load',{state:'detached',timeout:90000})
    console.log('entry',await page.locator('#where').innerText())
    assert.equal(await page.locator('#where').innerText(),mobile?'黑天鹅湾':'草坪望湖')
    await shot('Start')
    if(!mobile){await page.click('#birdsBtn');await page.waitForTimeout(150)}
    const inner=id=>page.locator('#'+id).innerText()
    const checkTime=async()=>{
     const time=await inner('dayclock'),stamp=Date.now(),day=d=>new Date(d+8*3600000).toISOString().slice(11,16)
     assert([day(stamp),day(stamp-3000),day(stamp+3000)].includes(time),day(stamp)+' vs '+time)
     assert.equal(await inner('clockMode'),'实时')
     console.log('Guilin',time,await inner('riseAt'),await inner('setAt'),await inner('altitude'),await inner('progressDay'))
    }
    await page.click('#timeBtn');await checkTime()
    await shot('Live')
    const select=async label=>{await page.click('[data-slot="'+label+'"]');await page.waitForTimeout(230)}
    await select('morning')
    const toMinutes=s=>Number(s.slice(0,2))*60+Number(s.slice(3))
    assert.equal(toMinutes(await inner('dayclock')),toMinutes(await inner('riseAt'))+42)
    assert.equal(await inner('clockMode'),'预览')
    await shot('Sun')
    await select('night');assert.equal(await inner('dayclock'),'22:00')
    await page.click('#playDay');await page.waitForTimeout(500);assert.equal(await inner('clockMode'),'演示')
    assert.notEqual(await inner('dayclock'),'22:00')
    await page.click('#returnLive');await page.waitForTimeout(230);await checkTime()
    await page.click('#timeBtn');await page.click('#mapBtn')
    assert.equal(await page.locator('#stationList button').count(),16)
    await page.click('#stationList button:nth-child(10)');await page.click('#tour');await page.waitForTimeout(900)
    console.log('tour',await page.locator('#sector').innerText())
    await page.click('#tour')
    if(!mobile){
     await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>window.linkTest=s}}))
     await page.click('#shareBtn');await page.waitForTimeout(300)
     const link=await page.evaluate(()=>window.linkTest);console.log('share',link);assert.equal(link,new URL('#10',url).href)
    }
    console.log('errors',errors);assert.equal(errors.length,0)
   }catch(e){console.log(errors,await page.locator('body').innerText().then(a=>a.slice(-240)));throw e}
   finally {await page.close()}
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
