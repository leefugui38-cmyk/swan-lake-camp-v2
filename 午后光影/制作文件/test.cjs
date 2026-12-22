// Test the local look-development controls in desktop and touch layouts.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),{pathToFileURL}=require('url'),assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
 const errors=[]
 try{
  for (const [width,height] of [[1440,810],[390,844],[320,640],[844,390]]) {
   const mobile=width!==1440
   const p=await b.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile})
   p.setDefaultTimeout(8000)
   p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
   p.on('console',m=>{if(m.type()==='error'){console.log(m.text().slice(-620));errors.push(m.text().slice(-280))}})
   p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
   await p.goto(pathToFileURL(path.resolve(__dirname,'..','午后光影_交互对比.html')).href+'#check')
   await p.waitForFunction(()=>!!window.review,null,{timeout:36000})
   await p.waitForTimeout(240)
   await p.screenshot({path:(process.env.W||'实机')+'/ui'+width+'.jpg',quality:92})
   const verify=async(selector)=>p.locator(selector)[mobile?'tap':'click']()
   const view=()=>p.evaluate(()=>[review.stamp,review.look,...review.position])
   for (let sp of ['0.5×','0.25×','2×','1×']){await verify('#rate');assert.equal(await p.locator('#rate').textContent(),sp)}
   const start=await view()
   assert.deepEqual(start.slice(0,2),[720,1])
   console.log(width,start,await p.evaluate(()=>Array.from(document.querySelectorAll('#studio button')).filter(b=>{let r=b.getBoundingClientRect();return r.left<0||r.right>innerWidth||r.bottom>innerHeight||r.top<0}).map(b=>b.textContent)))
   for(let g of [0,1]){
    await verify('[data-version="'+g+'"]')
    assert.deepEqual(await view(),[720,g,...start.slice(2)])
   }
   await verify('[data-angle="1"]');assert.equal((await view())[2],105)
   await verify('[data-angle="2"]');assert.equal((await view())[2],21.1)
   await verify('[data-angle="0"]')
   await verify('#guideBtn')
   assert.equal(await p.locator('#notes').isVisible(),true)
   await verify('#exitNotes')
   assert.equal(await p.locator('#notes').isVisible(),false)
   await verify('#runFilm')
   await p.waitForTimeout(700)
   await verify('#runFilm')
   let pause=await view()
   assert.ok(pause[0]>720)
   await p.waitForTimeout(150);assert.deepEqual(await view(),pause)
   await verify('#fromStart')
   await p.waitForTimeout(260);assert.ok((await view())[0]<733)
   for (let mark of mobile?[720,840,960,1080,1140]:[720,780,840,900,960,1020,1080,1140]){
    await verify('[data-mark="'+mark+'"]')
    assert.equal((await view())[0],mark)
   }
   await p.evaluate(()=>review.set(1139.8,1,0))
   await verify('#runFilm');await p.waitForTimeout(700)
   assert.equal(await p.locator('#runFilm').textContent(),'播放')
   await verify('#runFilm');await p.waitForTimeout(140)
   assert.ok((await view())[0]<733)
   const bar=await p.locator('#scrub').boundingBox()
   await p.mouse.click(bar.x+.18*bar.width,bar.y+3)
   assert.ok(Math.abs((await view())[0]-796)<16)
   await verify('[data-mark="720"]');assert.deepEqual(await view(),start)
   if(!mobile){
    await p.keyboard.press('h');assert.equal(await p.locator('#studio').isVisible(),false)
    await p.keyboard.press('h');assert.equal(await p.locator('#studio').isVisible(),true)
    await p.mouse.move(520,285);await p.mouse.down();await p.mouse.move(371,234,{steps:5});await p.mouse.up()
    assert.notEqual((await view())[2],start[2])
   }
   await p.close()
  }
  assert.deepEqual(errors,[])
  console.log('PASS')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
