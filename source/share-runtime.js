import geometry from './share-codec.cjs'
import {gunzipSync} from 'three/addons/libs/fflate.module.js'
const files=SHARE_FILES, sizes={}, transferSize=Object.values(files).reduce((n,a)=>n+a[1],0)
function received(key,bytes){
 sizes[key]=bytes
 const n=Object.values(sizes).reduce((a,b)=>a+b,0)
 const pct=Math.min(97,Math.round(97*n/transferSize))
 $('status').textContent='正在载入湖岸　'+pct+'%'
 $('progress').style.width=pct+'%'
}
async function download(key){
 const [url,len]=files[key]
 let last
 for(let attempt=0;attempt<3;attempt++){
  const ctl=new AbortController()
  let timer
  function watch(){clearTimeout(timer);timer=setTimeout(()=>ctl.abort(),30000)}
  try{
   watch()
   const res=await fetch(url,{cache:attempt?'reload':'default',signal:ctl.signal})
   if(!res.ok)throw Error('HTTP '+res.status)
   if(!res.body?.getReader){let b=new Uint8Array(await res.arrayBuffer());if(b.length!==len)throw Error('Length');received(key,len);return b}
   const data=new Uint8Array(len),reader=res.body.getReader()
   let n=0
   while(true){
    const {done,value}=await reader.read()
    if(done)break
    watch();data.set(value,n);n+=value.length;received(key,n)
   }
   if(n!==len)throw Error('Incomplete '+key)
   return data
  }catch(err){last=err;await new Promise(r=>setTimeout(r,400+attempt*700))}
  finally{clearTimeout(timer)}
 }
 throw last
}
async function read(id){
 const zipped=await download(id)
 let raw
 if(typeof DecompressionStream==='function'){
  const ds=new Blob([zipped]).stream().pipeThrough(new DecompressionStream('gzip'))
  raw=new Uint8Array(await new Response(ds).arrayBuffer())
 }else raw=gunzipSync(zipped)
 if(id==='model')geometry(raw,true)
 return raw.buffer
}
async function image(id,color=true){
 const bytes=await download(id)
 const url=URL.createObjectURL(new Blob([bytes],{type:id==='sprigs'?'image/png':color?'image/jpeg':'image/webp'}))
 try{
  const tex=await new T.TextureLoader().loadAsync(url)
  const limit=Math.min(renderer.capabilities.maxTextureSize,mobile?4096:8192)
  if(tex.image.width>limit){
   const surface=document.createElement('canvas')
   surface.width=limit;surface.height=Math.round(tex.image.height*limit/tex.image.width)
   const ctx=surface.getContext('2d');ctx.imageSmoothingQuality='high'
   ctx.drawImage(tex.image,0,0,surface.width,surface.height);tex.image=surface
  }
  tex.wrapS=T.RepeatWrapping
  if(color)tex.colorSpace=T.SRGBColorSpace;else tex.wrapT=T.RepeatWrapping
  return tex
 }finally{URL.revokeObjectURL(url)}
}
async function shareView(){
 const src=new URL(location.href);src.search=''
 const timed=guide&&['golden','afternoon','peaks'].includes(guide.which)
 const special=guide&&current===guide.id&&!sunTime.realtime&&(timed?(sunTime.glow||guide.which==='peaks'&&sunTime.peaks):!sunTime.glow&&sunTime.hour===guide.hour)
 src.hash=special?guide.which:String(current+1)
 if(mobile&&navigator.share)try{await navigator.share({title:'天鹅湖 · '+shots[current][1],url:src.href});return}catch(e){if(e.name==='AbortError')return}
 try{await navigator.clipboard.writeText(src.href);toast('已复制这个机位的链接')}
 catch{$('viewUrl').value=src.href;$('linkBox').showModal();$('viewUrl').select()}
}
