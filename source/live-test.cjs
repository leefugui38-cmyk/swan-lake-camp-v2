const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path')
const W=process.env.W||require('os').tmpdir()
;(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
 try{
  const p=await b.newPage({timezoneId:'Pacific/Honolulu',viewport:{width:1280,height:800}})
  let faults=[],results=[]
  p.on('pageerror',e=>faults.push(String(e)))
  await p.addInitScript(()=>{window.fixed=Date.parse('2026-12-31T23:59:58+08:00');Date.now=()=>window.fixed})
  await p.goto(process.env.URL||'http://127.0.0.1:8896/')
  await p.waitForSelector('#load',{state:'detached'})
  await p.click('#timeBtn')
  const label=id=>p.locator('#'+id).innerText()
  assert.equal(await label('dayclock'),'23:59')
  const at=async (time,filename)=>{
   const instant=Date.parse(time+'+08:00')
   await p.evaluate(ms=>window.fixed=ms,instant)
   await p.waitForTimeout(250)
   const local=await label('dayclock')
   const stamp=await p.locator('#dayclock').getAttribute('datetime')
   assert.equal(stamp,time+':00+08:00')
   const row={stamp,rise:await label('riseAt'),set:await label('setAt'),phase:await label('progressDay'),altitude:await label('altitude')}
   results.push(row)
   if(filename)await p.screenshot({path:W+'/sim-'+filename+'.jpg',quality:91,type:'jpeg'})
   return row
  }
  await at('2027-01-01T00:00')
  const june=await at('2026-06-21T12:40','summer')
  assert.equal(june.altitude,'太阳高度 88°')
  const winter=await at('2026-12-17T12:34','winter')
  assert.deepEqual([winter.rise,winter.set,winter.altitude],['07:17','17:51','太阳高度 41°'])
  await at('2026-12-17T07:00','before')
  await at('2026-12-17T08:00','after')
  await at('2026-12-17T18:25','night')
  await p.evaluate(()=>{
   const dial=document.getElementById('sunRange');dial.value=834
   dial.dispatchEvent(new Event('input'))
   window.fixed=Date.parse('2028-02-29T11:23:30+08:00')
  })
  await p.waitForTimeout(260)
  assert.equal(await label('dayclock'),'13:54')
  await p.click('#returnLive');await p.waitForTimeout(180)
  assert.equal(await label('dayclock'),'11:23')
  assert.equal(await label('guilinDate'),'桂林　2月29日')
  await p.click('#timeBtn');await p.click('#mapBtn')
  await p.evaluate(()=>window.fixed=Date.parse('2028-03-01T09:13:55+08:00'))
  await p.keyboard.press('Escape');await p.waitForTimeout(250)
  assert.equal(await label('dayclock'),'09:13')
  assert.equal(await p.locator('#dayclock').getAttribute('datetime'),'2028-03-01T09:13:00+08:00')
  assert.deepEqual(faults,[])
  fs.writeFileSync(path.join(__dirname,'../验收/桂林时间模拟测试.json'),JSON.stringify({timezone:'Pacific/Honolulu',results,manual:'13:54',resume:'2028-02-29 11:23',afterMap:'2028-03-01 09:13',faults},null,2));console.log('pass',results.length,'clock and light cases')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
