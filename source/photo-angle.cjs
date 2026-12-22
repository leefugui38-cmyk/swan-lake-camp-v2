const {chromium}=require('playwright'),path=require('path'),{pathToFileURL}=require('url')
;(async()=>{
const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal']})
try{
 const p=await b.newPage({viewport:{width:1440,height:810}})
 const issues=[]
 p.on('pageerror',e=>{console.log(e.message);issues.push(e.message)})
 await p.addInitScript(()=>{Date.now=()=>Date.parse('2026-12-20T15:53:00+08:00')})
 await p.goto(process.argv[2])
 await p.waitForSelector('#load',{state:'detached'})
 const shot=async (label)=>{await p.waitForTimeout(460);await p.screenshot({path:process.env.W+'/angle'+label+'.jpg',quality:97})}
 await p.keyboard.press('h');await p.addStyleTag({content:'#restore{display:none!important}'})
 await shot('Default')
 await p.mouse.move(508,180);await p.mouse.down()
 await p.mouse.move(785,460,{steps:7});await p.mouse.up()
 await shot('80')
 await p.mouse.move(809,350);await p.mouse.down();await p.mouse.move(533,307,{steps:6});await p.mouse.up()
 await shot('110')
 await p.mouse.move(881,350);await p.mouse.down();await p.mouse.move(488,381,{steps:5});await p.mouse.up()
 await shot('150')
 await p.mouse.move(1145,380);await p.mouse.down();await p.mouse.move(185,452,{steps:5});await p.mouse.up()
 await shot('250')
 await p.mouse.move(1200,240);await p.mouse.down();await p.mouse.move(477,340,{steps:5});await p.mouse.up()
 await shot('325')
 if(issues.length)throw Error(issues[0])
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
