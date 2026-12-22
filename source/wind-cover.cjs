const {chromium}=require("playwright"),path=require('path')
;(async()=>{
 const br=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
 try{
  const p=await br.newPage({viewport:{width:1680,height:945}})
  const url=process.argv[2]||'http://127.0.0.1:8896/'
  await p.goto(url+'#sunrise',{waitUntil:'domcontentloaded'})
  await p.waitForSelector('#load',{state:'detached',timeout:90000})
  await p.keyboard.press('h')
  await p.addStyleTag({content:'#restore{display:none!important}'})
  for(const [mark,title] of [['sunrise','晨光封面'],['sunset','湖上夕照'],['clouds','西岸流云']]){
    await p.goto(url+'#'+mark)
    await p.waitForTimeout(610)
    await p.screenshot({path:path.resolve(__dirname,'../验收/风动云/'+title+'.jpg'),type:'jpeg',quality:95})
  }
 }finally{await br.close()}
})()
