const {chromium}=require('playwright'),assert=require('node:assert/strict')
const dir=process.env.W||require('os').tmpdir(),url=process.argv[2]||'http://127.0.0.1:8896/'
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
 try{
  for(let mobile of [false,true]){
   const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1512,height:798},isMobile:mobile,hasTouch:mobile})
   const errors=[]
   page.on('pageerror',e=>errors.push(String(e).slice(0,440)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,800))})
   page.on('response',r=>{if(r.status()>=400)errors.push([r.url(),r.status()])})
   const shot=async k=>{await page.waitForTimeout(439);await page.screenshot({path:dir+'/lake'+(mobile?'M':'')+k+'.jpg',quality:96,type:'jpeg'})}
   const get=id=>page.locator('#'+id).innerText()
   try{
    const response=await page.goto(url+'#sunrise',{waitUntil:'domcontentloaded',timeout:60000})
    await page.waitForSelector('#load',{state:'detached',timeout:95000})
    assert.equal(await get('clockMode'),'预览')
    assert.equal(await get('where'),'黑天鹅湾')
    await shot('Morning')
    console.log('morning',response.status(),await get('dayclock'),await get('where'))
    await page.click('#timeBtn');await shot('Panel')
    await page.click('[data-viewlight="sunset"]')
    assert.equal(await get('where'),'东岸草坡')
    await shot('Evening')
    console.log('evening',await get('dayclock'),await get('where'))
    if(!mobile){
     await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>window.linkTest=s}}))
     await page.click('#shareBtn')
     assert.equal(await page.evaluate(()=>window.linkTest),new URL('#sunset',url).href)
    }
    await page.click('#timeBtn');await page.click('#returnLive');await page.waitForTimeout(170)
    assert.equal(await get('clockMode'),'实时')
    await page.goto(url+'#sunset')
    await page.waitForTimeout(360)
    assert.equal(await get('clockMode'),'预览')
    await page.click('#timeBtn');await page.click('[data-viewlight="sunrise"]')
    assert.equal(await get('where'),'黑天鹅湾')
    assert.deepEqual(errors,[])
    console.log('tests passed',mobile?'mobile':'desktop')
   }catch(e){console.error(errors.slice(0,2));throw e}finally{await page.close()}
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
