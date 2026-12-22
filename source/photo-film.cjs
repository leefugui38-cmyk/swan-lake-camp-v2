// Capture the exact deployed WebGL renderer with a reproducible, fixed frame interval.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path')
const dir=process.argv[2],url=process.argv[3]||'http://127.0.0.1:8896/',audit=!!process.env.FAST
fs.mkdirSync(dir,{recursive:true})
;(async()=>{
 const br=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal','--disable-background-timer-throttling']})
 try{
 const p=await br.newPage({viewport:{width:audit?800:1440,height:audit?450:810}})
 p.on('pageerror',e=>console.log(e));p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,350))})
 await p.addInitScript(()=>{Date.now=()=>Date.parse('2026-09-30T18:00:00+08:00');window.swanQueue=[];window.requestAnimationFrame=cb=>swanQueue.push(cb)})
 await p.goto(url+'#peaks',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>!document.getElementById('load'),null,{polling:100,timeout:90000})
 await p.evaluate((fps)=>{
   const g=document.querySelector('#world'),w=g.width,h=g.height
   const tiny=document.createElement('canvas');tiny.width=128;tiny.height=36
   const ctx=tiny.getContext('2d',{willReadFrequently:true})
   let prev,metrics=[],start=performance.now()+19
   const film=document.createElement('canvas');film.width=1440;film.height=810
   const c=film.getContext('2d',{alpha:false})
   window.advance=(i,shot)=>{
    for(const cb of swanQueue.splice(0))cb(start+i*1000/fps)
    if(i===0)start+=0
    ctx.drawImage(g,0,0,w,h/2,0,0,128,36)
    const data=ctx.getImageData(0,0,128,36).data
    let sum=[0,0,0],diff=0
    for(let k=0;k<data.length;k+=4)for(let j=0;j<3;j++){
      sum[j]+=data[k+j]
      if(prev)diff+=Math.abs(data[k+j]-prev[k+j])
    }
    prev=data
    metrics.push({frame:i,time:document.getElementById('dayclock').textContent,sky:sum.map(s=>+(s/(128*36)).toFixed(2)),change:+(diff/(128*36*3)).toFixed(3)})
    window.metrics=metrics
    c.drawImage(g,0,0,1440,810)
    const grad=c.createLinearGradient(0,0,0,124)
    grad.addColorStop(0,'rgba(6,22,32,.47)');grad.addColorStop(1,'rgba(6,22,32,0)')
    c.fillStyle=grad;c.fillRect(0,0,1440,124)
    c.fillStyle='#fff8ed';c.font='600 34px "Songti SC",serif';c.textAlign='left'
    c.fillText('桂林天鹅湖　·　峰后流霞',42,58)
    c.textAlign='right';c.font='500 25px "PingFang SC",sans-serif'
    c.fillText('2026.09.30   /   模拟',1245,56)
    c.font='500 40px "Helvetica Neue",sans-serif'
    c.fillText(document.getElementById('dayclock').innerText,1394,59)
    return shot?film.toDataURL('image/jpeg',.963).split(',')[1]:''
   }
 },audit?7:24)
 const frames=audit?420:1440
 for(let i=0;i<frames;i++){
  const shot=!audit||i%42===0||i===frames-1
  const data=await p.evaluate(([i,shot])=>window.advance(i,shot),[i,shot])
  if(shot)fs.writeFileSync(path.join(dir,String(i).padStart(4,'0')+'.jpg'),Buffer.from(data,'base64'))
  if(i%240===0)console.log(i)
 }
 const log=await p.evaluate(()=>metrics)
 fs.writeFileSync(path.join(dir,'photo-sunset.json'),JSON.stringify(log))
 console.log('first,last,largest delta',log[0],log.at(-1),log.slice().sort((a,b)=>b.change-a.change)[0])
 }finally{await br.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
