const {chromium}=require('playwright'),{pathToFileURL}=require('url'),P=require('path').resolve(__dirname,'..'),fs=require('fs')
;(async()=>{
 let br=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal','--disable-background-timer-throttling']})
 try{
 let p=await br.newPage({viewport:{width:1472,height:920}}),problems=[]
 p.on('pageerror',e=>problems.push(String(e)));p.on('console',m=>{if(m.type()==='error')problems.push(m.text().slice(0,400))})
 const dir=P+'/验收/网页实测/'
 fs.mkdirSync(dir,{recursive:true})
 await p.goto(pathToFileURL(P+'/Web/index.html').href)
 await p.waitForFunction(()=>!!window.westTest,null,{timeout:40000})
 await p.keyboard.press('h');await p.addStyleTag({content:'#restore{display:none!important}'});await p.waitForTimeout(450)
 for(let i=0;i<16;i++){
  await p.evaluate(n=>{westTest.jump(n);westTest.sunTime.set(8.5)},i)
  await p.waitForTimeout(155)
  await p.screenshot({path:dir+'walk'+i+'.jpg',type:'jpeg',quality:95})
 }
 await p.goto(pathToFileURL(P+'/实景与网页对照.html').href)
 const n=await p.locator('nav button').count()
 for(let i=0;i<n;i++){
   await p.locator('nav button').nth(i).click()
   await p.evaluate(async()=>await Promise.all([...document.images].map(m=>m.decode())))
 }
 console.log('verified pairs',n)
 await p.locator('nav button').nth(14).click();await p.click('#go')
 await p.waitForFunction(()=>!!window.westTest,null,{timeout:40000})
 let shot=await p.evaluate(()=>document.querySelector('#where').textContent)
 if(shot!=='北望主峰')throw Error(shot)
 console.log('landmark via webpage',shot)
 await p.evaluate(()=>westTest.sunTime.set(8.5))
 await p.keyboard.press('h');await p.waitForTimeout(550)
 await p.screenshot({path:P+'/验收/北岸实机.jpg',type:'jpeg',quality:96})
 console.log('errors',problems)
 }finally{await br.close()}
})()
