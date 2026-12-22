// Render the real game at fixed 24 fps. Only the solar clock and camera cuts are accelerated.
const {chromium}=require('playwright'),{pathToFileURL}=require('url'),P=require('path').resolve(__dirname,'..'),fs=require('fs')
const dir=process.argv[2];if(!dir)throw new Error('Please pass a frame directory')
fs.mkdirSync(dir,{recursive:true})
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal','--disable-background-timer-throttling']})
 try{
 let p=await browser.newPage({viewport:{width:1440,height:810}})
 p.on('pageerror',e=>console.log(e));p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,300))})
 await p.addInitScript(()=>{window.queue=[];window.requestAnimationFrame=cb=>window.queue.push(cb)})
 await p.goto(pathToFileURL(P+'/Web/index.html').href)
 await p.waitForFunction(()=>!!window.westTest,null,{polling:100})
 await p.evaluate(()=>{
   const c=document.createElement('canvas');c.width=1440;c.height=810
   const ctx=c.getContext('2d'),t=westTest,g=document.querySelector('#world')
   const scenes=[
    [0,6,15,5.86,7.62,'西岸 · 黑天鹅',88,93,-.271],
    [6,10,0,7.62,11.86,'西岸 · 湖畔草坡',98,121,-.086],
    [10,15,9,11.86,16.12,'南岸 · 石栏桥',0,0,0],
    [15,20,8,16.12,18.64,'东岸 · 双峰夕照',300,283,-.052],
    [20,23.5,1,18.64,24,'西岸 · 白屋',305,317,-.04],
    [23.5,27,15,24,29.86,'西岸 · 黎明前',91,88,-.27]]
   let origin=performance.now()+150,prev=-1
   const pad=x=>String(x).padStart(2,'0')
   window.frame=(i)=>{
    const s=i/24
    let [a,b,id,lo,hi,label,az,az2,tilt]=scenes.find(([a,b])=>a<=s&&s<b)
    if(a!==prev){
     t.jump(id);prev=a
     if(id===9){t.roadView(t.closest(t.user.x,t.user.n).s-1.6);document.getElementById('tour').click()}
    }
    const x=(s-a)/(b-a),h=(lo+(hi-lo)*x)%24
    if(id!==9){t.user.yaw=az+(az2-az)*x;t.user.pitch=tilt}
    t.sunTime.set(h);let actions=queue.splice(0);for(let f of actions)f(origin+i*1000/24)
    ctx.drawImage(g,0,0);let grad=ctx.createLinearGradient(0,611,0,810)
    grad.addColorStop(0,'rgba(4,17,24,0)');grad.addColorStop(1,'rgba(4,17,24,.6)')
    ctx.fillStyle=grad;ctx.fillRect(0,611,1440,199)
    ctx.fillStyle='#fff';ctx.font='600 32px "Songti SC",serif';ctx.fillText(label,56,747)
    ctx.fillStyle='#eff5eb';ctx.font='500 15px "PingFang SC",sans-serif';ctx.fillText('天 鹅 湖     /     V 1 . 2        网 页 实 机 漫 步',58,703)
    ctx.font='500 32px "Helvetica Neue",sans-serif';ctx.textAlign='right';ctx.fillStyle='#fff'
    ctx.fillText(pad(Math.floor(h))+':'+pad(Math.floor(h*60)%60),1382,747);ctx.textAlign='left'
    ctx.fillStyle='#ffffff69';ctx.fillRect(57,775,1325,2);ctx.fillStyle='#ffe9b5';ctx.fillRect(57,775,1325*(s/27),2)
    return c.toDataURL('image/jpeg',.95).split(',')[1]
   }
 })
 for(let i=0;i<648;i++){
  let data=await p.evaluate(i=>window.frame(i),i)
  fs.writeFileSync(dir+'/'+String(i).padStart(4,'0')+'.jpg',Buffer.from(data,'base64'))
  if(i%72===0)console.log('Frame',i)
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
