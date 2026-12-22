// Sample sky-only regions from the photographer's HEIC files decoded by sips.
// Recover scalar optical mass by separating the blue-air colour gradient. No RGB
// pixels, people, EXIF or camera positions are exported to the game.
const fs=require('fs'),sharp=require('sharp'),path=require('path')
const root=process.argv[2],size=2048,rad=Math.PI/180,side=3.70
const atlas=new Float32Array(size**2)
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)}
const cache={}
function fract(x){return x-Math.floor(x)}
function n(x,y,s){
 const t=(a,b)=>fract(Math.sin(a*12.734+b*73.946+29.34*s)*43856.73)
 const i=Math.floor(x),j=Math.floor(y),fx=smooth(x-i),fy=smooth(y-j)
 return (1-fy)*((1-fx)*t(i,j)+fx*t(i+1,j))+fy*((1-fx)*t(i,j+1)+fx*t(i+1,j+1))-.5
}
async function deposit(id,box,az,elev,width,strength,rotation=0,reflect=false){
 const [l,t,r,b]=box
 const src=cache[id]??=await sharp(path.join(root,id+'.jpg')).rotate().removeAlpha().raw().toBuffer({resolveWithObject:true})
 let w=src.info.width,h=src.info.height,C=src.info.channels
 const N=Math.round(width*rad*size/side*1.16),M=Math.round(N*(b-t)*h/((r-l)*w)),mass=new Float32Array(N*M)
 for(let y=0;y<M;y++)for(let x=0;x<N;x++){
  let i=C*(Math.round((t+y/M*(b-t))*h)*w+Math.round((l+x/N*(r-l))*w))
  const R=src.data[i],G=src.data[i+1],B=src.data[i+2]
  mass[y*N+x]=(R+.1*G)/(B+.1*G)*Math.min(1,B/154)
 }
 const floor=[]
 for(let y=0;y<M;y++){
  let row=mass.slice(y*N,y*N+N).sort()
  floor.push(row[Math.floor(.064*N)])
 }
 const L=Math.max(8,Math.round(M*.21)),sigma=L*.4
 const angle=az*rad,tilt=rotation*rad,rho=(90-elev)*rad
 for(let y=0;y<M;y++){
  let sum=0,base=0
  for(let k=-L;k<=L;k++){
   let dt=Math.exp(-.5*k*k/(sigma*sigma))
   base+=dt*floor[Math.max(0,Math.min(M-1,y+k))];sum+=dt
  }
  base/=sum
  for(let x=0;x<N;x++){
   let u=(reflect?-1:1)*(x/N-.5)*width*rad,v=(.5-y/M)*width*rad*M/N
   const xx=2*x/N-1,yy=2*y/M-1, seed=id+az
   const fuzz=.54*n(2.86*xx,2.32*yy,seed)+.29*n(8.67*xx,5.3*yy,seed)+.18*n(18.44*xx,11.7*yy,seed)+.105*n(39.58*xx,21.14*yy,seed)+.076*n(83.48*xx,58.56*yy,seed)
   const radius=Math.hypot(xx,yy)
   const softness=smooth((1.05-radius+fuzz)/.61)
   let footprint=softness*smooth((1.-Math.abs(xx))/.33)*smooth((1.-Math.abs(yy))/.47)
   if(id===8273&&Math.hypot(l+(r-l)*x/N-.559,t+(b-t)*y/M-.171)<.019)footprint=0
   let d=Math.max(0,(mass[y*N+x]-base-.023)/Math.max(.22,1-base))
   d=Math.min(1.26,d**1.04*strength)*footprint*(1.+.49*fuzz)
   let a=u*Math.cos(tilt)-v*Math.sin(tilt),el=elev*rad+v*Math.cos(tilt)+u*Math.sin(tilt)
   // Angular placement avoids stretched clouds when looking across the lake.
   const planar=Math.hypot(a,Math.cos(el)),dist=Math.atan2(planar,Math.sin(el))
   const az2=angle+Math.atan2(a,Math.cos(el))
   const px=(.5+Math.sin(az2)*dist/side)*size,py=(.5+Math.cos(az2)*dist/side)*size
   const j=Math.floor(px),k=Math.floor(py)
   for(let Y=k;Y<=k+1;Y++)for(let X=j;X<=j+1;X++){
    const I=((Y+size)%size)*size+(X+size)%size
    const extent=(1-Math.abs(X-px))*(1-Math.abs(Y-py))
    atlas[I]+=d*extent
   }
  }
 }
}
;(async()=>{
 const knots=[6803,[.397,.001,.952,.456]],hooks=[8273,[.035,.083,.524,.415]],edges=[8273,[.228,.001,.999,.205]],shards=[6772,[.223,.164,.973,.413]],foam=[7028,[.002,.001,.998,.405]],filament=[7484,[.294,.067,.968,.475]],fleece=[6969,[.017,.001,.98,.211]]
 await deposit(...knots,62,23,43,1.04,7)
 await deposit(...hooks,91,29,32,.95,-10)
 await deposit(...edges,111,47,68,.38,-14)
 await deposit(...shards,120,16,56,1.04,-2)
 await deposit(...foam,154,34,40,.688,3)
 await deposit(...filament,182,32,43,1.29,6)
 await deposit(...knots,216,44,39,.89,-28,true)
 await deposit(...shards,212,14,30,.96,4,true)
 await deposit(...fleece,261,36,68,.62,13)
 await deposit(...hooks,235,21,28,.85,14,true)
 await deposit(...foam,279,21,41,.84,4,true)
 await deposit(...filament,320,34,48,1.24,-5,true)
 await deposit(...knots,343,19,24,1.17,-6,true)
 await deposit(...edges,8,21,53,.56,-1,true)
 await deposit(...foam,32,51,58,.69,-14)
 await deposit(...shards,190,73,45,1.32,-5,true)
 await deposit(...hooks,352,77,36,.77,13)
 let out=Buffer.alloc(size*size)
 for(let i=0;i<atlas.length;i++)out[i]=Math.round(127*Math.min(1,atlas[i]))*2
 fs.writeFileSync(path.join(__dirname,'clouds/ice.bin'),out)
 console.log('density',out.length,'bytes')
 if(process.env.W)await sharp(out,{raw:{width:size,height:size,channels:1}}).resize(600).jpeg({quality:94}).toFile(process.env.W+'/mass.jpg')
})().catch(e=>{console.error(e);process.exitCode=1})
