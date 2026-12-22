// Export time-coded QA stills from the WebGL recording and preserve the original comparison.
const fs=require('fs'),sharp=require('sharp'),path=require('path')
const dir=path.resolve(process.argv[2]),out=path.resolve('../晴岚暮云'),jpeg=path.join(out,'网页实机')
const log=JSON.parse(fs.readFileSync(path.join(dir,'photo-sunset.json')))
if (log.length!==1440)throw new Error('Unexpected frame count')
fs.mkdirSync(jpeg,{recursive:true})
const times=['18:00','18:16','18:24','18:32','18:37','18:44']
;(async()=>{
 let grid=[],compare=[]
 for(const [n,t] of times.entries()){
  const f=log.findIndex(v=>v.time===t)+8
  if(log[f]?.time!==t)throw new Error(t)
  const file=path.join(dir,String(f).padStart(4,'0')+'.jpg')
  const dest='9月30日模拟_'+t.replace(':','')+'.jpg'
  fs.copyFileSync(file,path.join(jpeg,dest))
  grid.push({input:await sharp(file).resize(720,405).toBuffer(),left:n%2*724,top:Math.floor(n/2)*409})
  if([0,2].includes(n)){
   for(let [k,frame] of [path.join('../实景天光/网页实机',dest),file].entries()){
    compare.push({input:await sharp(frame).resize(820).toBuffer(),left:k*825,top:n/2*467})
   }
  }
 }
 await sharp({create:{width:1444,height:1223,channels:3,background:'#13232d'}}).composite(grid).jpeg({quality:96}).toFile(path.join(out,'晴岚暮云_六个时刻.jpg'))
 await sharp({create:{width:1645,height:929,channels:3,background:'#13232d'}}).composite(compare).jpeg({quality:96}).toFile(path.join(out,'同一时刻_左旧右新.jpg'))
 console.log(log[0],log.at(-1),log.reduce((best,x)=>x.change>best.change?x:best))
})().catch(e=>{console.error(e);process.exitCode=1})
