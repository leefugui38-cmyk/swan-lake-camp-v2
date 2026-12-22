// Lossless predictor for Blender's separate little-endian vertex/index streams.
function geometry(bytes,decode){
 const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
 const base=dv.getUint32(12,true)+28
 const data=JSON.parse(new TextDecoder().decode(bytes.subarray(20,base-8)))
 const seen=new Set()
 for(const {bufferView:i,componentType:k,count:c,byteOffset:skip} of data.accessors){
  const v=data.bufferViews[i]
  if(!v||seen.has(i)||skip||v.byteStride||![5126,5125,5123].includes(k)||c<10)continue
  const n=v.byteLength,off=base+(v.byteOffset||0),l=k===5123?2:4,step=n/c/l
  if(off%l||!Number.isInteger(step)||step>16)continue
  seen.add(i)
  const Int=l===4?Uint32Array:Uint16Array,copy=bytes.slice(off,off+n)
  const stream=new Int(decode?bytes.buffer:copy.buffer,decode?bytes.byteOffset+off:0,n/l)
  const planes=decode?copy:bytes.subarray(off,off+n)
  for(let u=0;u<step;u++){
   let last=0
   for(let r=0,q=u;r<c;r++,q+=step){
    let at=u*l*c+r
    if(decode){
     let val=0
     for(let b=0;b<l;b++)val|=planes[at+b*c]<<(8*b)
     stream[q]=last=(last+((val>>>1)^-(val&1)))|0
    }else{
     let d=(stream[q]-last)|0;last=stream[q]
     if(l===2)d=(d<<16)>>16
     const val=(d<<1)^(d>>31)
     for(let b=0;b<l;b++)planes[at+b*c]=val>>>(8*b)
    }
   }
  }
 }
 return bytes
}
module.exports=geometry
