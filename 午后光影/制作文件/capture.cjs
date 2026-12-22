// Two synchronized camera views from the standalone renderer, no post-grade.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),{pathToFileURL}=require('url')
const dir=process.argv[2],fps=24,frames=120*fps
fs.mkdirSync(dir,{recursive:true})
;(async()=>{
 const br=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=metal','--disable-background-timer-throttling']})
 try{
 const p=await br.newPage({viewport:{width:1440,height:810}})
 let error
 p.on('pageerror',e=>error=e)
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(-240))})
 await p.addInitScript(()=>{window.swanQueue=[];window.requestAnimationFrame=cb=>swanQueue.push(cb)})
 await p.goto(pathToFileURL(path.resolve(__dirname,'..','午后光影_交互对比.html')).href+'#check',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.review,null,{polling:100,timeout:45000})
 await p.evaluate(([fps,count])=>{
   const g=document.querySelector('#world'),w=g.width,h=g.height
   const canvas=document.createElement('canvas');canvas.width=1440;canvas.height=1440
   const c=canvas.getContext('2d',{alpha:false})
   const tiny=document.createElement('canvas');tiny.width=144;tiny.height=36
   const ctx=tiny.getContext('2d',{willReadFrequently:true})
   let prev=[],prevLake=[],start=performance.now()+100
   window.metrics=[]
   const t0=+document.querySelector('#scrub').min,t1=+document.querySelector('#scrub').max
   window.advance=i=>{
    const n=t0+(t1-t0)*i/(count-1),data=[]
    for(let v=0;v<=1;v++){
     review.set(n,1,v)
     for(const cb of swanQueue.splice(0))cb(start+(i+v*.5)*1000/fps)
     const y=v*720
     c.drawImage(g,0,v===0?0:h*.068,w,h*(720/810),0,y,1440,720)
     ctx.drawImage(g,0,0,w,h*.5,0,0,144,36)
     const bytes=ctx.getImageData(0,0,144,36).data
     let sum=[0,0,0],diff=0
     for(let k=0;k<bytes.length;k+=4)for(let j=0;j<3;j++){
       sum[j]+=bytes[k+j]
       if(prev[v])diff+=Math.abs(bytes[k+j]-prev[v][k+j])
     }
     prev[v]=bytes
     ctx.drawImage(g,0,h*.642,w,h*.288,0,0,144,36)
     const lake=ctx.getImageData(0,0,144,36).data
     let ripple=0,mean=0
     for(let k=0;k<lake.length;k+=4){
       const y=.2126*lake[k]+.7152*lake[k+1]+.0722*lake[k+2]
       mean+=y
       if(prevLake[v])ripple+=Math.abs(y-(.2126*prevLake[v][k]+.7152*prevLake[v][k+1]+.0722*prevLake[v][k+2]))
     }
     prevLake[v]=lake
     data.push({rgb:sum.map(x=>+(x/(144*36)).toFixed(2)),change:+(diff/(144*36*3)).toFixed(3),shore:+(mean/(144*36)).toFixed(3),ripples:+(ripple/(144*36)).toFixed(3),cloud:+review.coverage.toFixed(5)})
     const grad=c.createLinearGradient(0,y,0,y+134)
     grad.addColorStop(0,'rgba(9,23,37,.48)');grad.addColorStop(1,'rgba(9,23,37,0)')
     c.fillStyle=grad;c.fillRect(0,y,1440,134)
     c.fillStyle='#fff8e8';c.textAlign='left'
     c.font='600 36px "Songti SC",serif'
     c.fillText(v?'西岸  ·  望峰林':'东岸  ·  望西天',42,y+62)
     c.textAlign='right';c.font='500 27px "PingFang SC",sans-serif'
     if(v===0){
      c.fillText('桂林  /  天鹅湖     2026.12.17',1236,y+59)
      c.font='500 44px "Helvetica Neue",sans-serif'
      c.fillText(document.querySelector('#hourText').textContent,1398,y+63)
     }else c.fillText(document.querySelector('#sunPos').textContent,1398,y+57)
    }
    c.fillStyle='#172a38';c.fillRect(0,718,1440,4)
    c.fillStyle='#ffdb9d';c.fillRect(0,718,1440*i/(count-1),4)
    metrics.push({frame:i,minute:n,west:data[0],east:data[1]})
    return canvas.toDataURL('image/jpeg',.955).split(',')[1]
   }
 },[fps,frames])
 for(let i=0;i<frames;i++){
  const data=await p.evaluate(i=>window.advance(i),i)
  if(error)throw error
  fs.writeFileSync(path.join(dir,String(i).padStart(4,'0')+'.jpg'),Buffer.from(data,'base64'))
  if(i%240===0)console.log(i)
 }
 const log=await p.evaluate(()=>metrics)
 fs.writeFileSync(path.join(dir,'afternoon.json'),JSON.stringify(log))
 console.log(log[0],log.at(-1))
 for(let v of ['west','east'])console.log('Largest sky delta',v,log.slice().sort((a,b)=>b[v].change-a[v].change)[0])
 }finally{await br.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
