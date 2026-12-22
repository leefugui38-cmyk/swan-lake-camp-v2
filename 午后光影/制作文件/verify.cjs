const {chromium}=require('playwright'),path=require('path'),fs=require('fs'),{pathToFileURL}=require('url'),assert=require('node:assert/strict')
;(async()=>{
const b=await chromium.launch({channel:'chrome',headless:true}),p=await b.newPage({viewport:{width:520,height:520}})
try{
await p.goto(pathToFileURL(path.resolve(__dirname,'..','午后光影_双向延时.mp4')).href)
await p.waitForFunction(()=>document.querySelector('video')?.readyState>1)
assert.deepEqual(await p.evaluate(()=>{let v=document.querySelector('video');v.pause();v.controls=false;return [v.duration,v.videoWidth,v.videoHeight,v.error]}),[120,1440,1440,null])
for(let t of [.01,51.45,73.1,91.8,103.4,119.9]){
await p.evaluate(async time=>{let v=document.querySelector('video');await new Promise((r,j)=>{v.onseeked=r;v.onerror=j;v.currentTime=time})},t)
await p.waitForTimeout(105)
await p.screenshot({path:process.env.W+'/ap'+Math.floor(t)+'.jpg',quality:95})
}
const data=JSON.parse(fs.readFileSync(process.env.W+'/afternoonFilm/afternoon.json','utf8'))
assert.equal(data.length,2880)
let metrics={}
for(let v of ['west','east']){
metrics[v]={}
for(let key of ['change','ripples','shore','cloud','sky']){let best=-1,max=0
for(let i=1;i<data.length;i++){let a=data[i][v],b=data[i-1][v],delta=['change','ripples'].includes(key)?a[key]:key==='sky'?Math.max(...a.rgb.map((j,t)=>Math.abs(j-b.rgb[t]))):Math.abs(a[key]-b[key]); if(delta>max){max=delta;best=i}}
metrics[v][key]={frame:best,delta:+max.toFixed(5),minute:+data[best].minute.toFixed(2)}}}
fs.writeFileSync(path.resolve(__dirname,'..','实机/逐帧检查.json'),JSON.stringify({frames:data.length,width:1440,height:1440,fps:24,max:metrics},null,2))
console.log('2-minute movie verified',metrics)
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
