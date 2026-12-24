const serve=require('./serve.cjs')
const {spawn}=require('node:child_process')
const path=require('node:path')
;(async()=>{
 const {srv,url}=await serve(0,true)
 const args=process.argv.slice(2)
 try{
  const child=spawn(process.execPath,[path.join(__dirname,'check.cjs'),url,args.includes('--mobile')?'mobile':'desktop',...args],{stdio:'inherit'})
  process.exitCode=await new Promise((r,j)=>child.once('error',j).once('exit',code=>r(code??1)))
 }finally{srv.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
