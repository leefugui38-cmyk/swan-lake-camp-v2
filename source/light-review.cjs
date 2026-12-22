const {chromium}=require('playwright'),fs=require('fs'),path=require('path')
const folder=process.env.W||require('os').tmpdir()
const tests={
 refSun:[8,244,.18,982],refLow:[8,253,.15,1027], eastern:[8,256,.015,1029],highbank:[8,290,.13,1029],havener:[16,108,-.037,484],reedSun:[4,105,-.03,484],mWest:[16,100,.04,466],camp:[12,114,-.035,485],mud:[6,127,-.015,475],orange:[8,258,.04,1040],eventide:[8,264,.034,1056],
 east:[16,105,.225,930],dawn:[1,111,.012,479],sand:[1,111,-.13,754],north:[3,37,-.19,844],sunset:[9,261,.054,1029],twilight:[9,265,.065,1080],night:[2,309,-.07,1220],reed:[4,63,-.12,474],birds:[16,90,-.29,479],swan:[16,90,-.29,925],ridge:[15,21,.13,860],roof:[16,79,1.12,830],shade:[14,338,.205,580],bridge:[10,273,-.105,1029],sunrise:[16,120,.04,477],dusk:[9,244,.06,1020],noon:[1,106,.14,751],rim:[3,15,-.245,1024],bank:[4,48,.07,751],lawn:[1,111,-.075,931],close:[1,126,-.36,489],swansky:[16,109,.055,480],glint:[9,250,.04,1031],midsun:[9,235,.055,980],overhead:[16,260,1.12,845]
}
const shots=eval(fs.readFileSync(path.join(__dirname,'main.js'),'utf8').split('const shots=')[1].split('const pathLen=')[0])
;(async()=>{
 const br=await chromium.launch({headless:true,channel:'chrome',args:['--enable-gpu','--use-angle=metal','--disable-background-timer-throttling']})
 try{
 let mobile=!!process.env.MOBILE,width=mobile?390:+process.env.WIDTH||1320,height=mobile?844:+process.env.HEIGHT||750
 let p=await br.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile})
 let errors=[]
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-1400))})
 await p.goto(process.env.URL||'http://127.0.0.1:8896/',{waitUntil:'domcontentloaded',timeout:70000})
 try{await p.waitForSelector('#load',{state:'detached',timeout:90000})}catch(e){console.log(errors,await p.locator('#status').innerText());throw e}
 if(!process.env.HUD){await p.keyboard.press('h');await p.addStyleTag({content:'#restore{display:none!important}'});await p.waitForTimeout(450)}
 for(let name of process.argv.slice(3)){
  let [id,y,pitch,mins]=tests[name]||[16,+name,.185,951]
  let s=shots[id-1]
  await p.evaluate(([id,mins])=>{
   if(location.hash==='#'+id)dispatchEvent(new HashChangeEvent('hashchange'));else location.hash=id
   let input=document.querySelector('#sunRange')
   input.value=mins;input.dispatchEvent(new Event('input'))
  },[id,mins])
  await p.waitForTimeout(70)
  if(y!==s[4]||pitch!==s[5]){
   await p.mouse.move(width*.55,height*.48);await p.mouse.down()
   await p.mouse.move(width*.55-(y-s[4])*height/85,height*.48+(pitch-s[5])*height/1.22);await p.mouse.up()
  }
  await p.waitForTimeout(182)
  await p.screenshot({type:'jpeg',quality:95,path:folder+'/'+process.argv[2]+name+'.jpg'})
  if(errors.length)break
 }
 if(errors.length){console.log(errors.slice(0,4));process.exitCode=1}else console.log('done',process.argv[2],process.argv.length-3)
 }finally{await br.close()}
})()
