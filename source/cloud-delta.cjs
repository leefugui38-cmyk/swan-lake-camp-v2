// Same-time, same-bearing PNG comparisons. Use identical sky masks for both runs.
// 1 px Laplacian is a proxy for screen-space grit, not a physical noise measurement.
const sharp=require('sharp'),fs=require('fs')
const root=process.env.W+'/soft/'
async function read(file){
 const {data,info:{width:w,height:h}}=await sharp(root+file+'.png').removeAlpha().raw().toBuffer({resolveWithObject:true})
 const l=Float32Array.from({length:w*h},(_,i)=>.2126*data[i*3]+.7152*data[i*3+1]+.0722*data[i*3+2])
 return {l,w,h,rgb:data}
}
;(async()=>{
 const tests=process.argv.slice(2)
 for(let trial of tests){
 const version=trial.includes('10')?'10':'9'
 for(let a of [68,48,137]){
 const base=await read('orig'+version+'-'+a),pick=await read(trial+'-'+a)
 let {w,h}=base,pts=0,diff=0
 let stats=[0,1].map(()=>({rms:0,form:0,max:0,hot:0}))
 for(let y=12;y<.615*h;y++)for(let x=12;x<w-12;x++){
  const i=x+w*y
  if(base.rgb[3*i]<97)continue
  pts++
  diff+=Math.abs(pick.l[i]-base.l[i])
  for(let n=0;n<2;n++){
   let l=n?pick.l:base.l
   let q=l[i]-(l[i-1]+l[i+1]+l[i-w]+l[i+w])*.25
   let d=l[i]-(l[i-10]+l[i+10]+l[i-10*w]+l[i+10*w])*.25
   let s=stats[n];s.rms+=q*q;s.form+=d*d;s.max=Math.max(s.max,Math.abs(q));s.hot+=Math.abs(q)>18
  }
 }
 for(let s of stats){s.rms=Math.sqrt(s.rms/pts);s.form=Math.sqrt(s.form/pts)}
 const [old,after]=stats
 console.log(trial,a,pts, '1px',old.rms.toFixed(2),after.rms.toFixed(2),'reduction', (100-100*after.rms/old.rms).toFixed(2)+'%', '10px',old.form.toFixed(1),after.form.toFixed(1),'mean delta',(diff/pts).toFixed(1),'outliers',after.hot,'max',after.max.toFixed(1))
 }
 }
})()
