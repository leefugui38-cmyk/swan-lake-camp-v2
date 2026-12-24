// A small local A* on measured ground. All costs, clearances and waypoints are in metres.
export function route(from,to,clear,r=.08){
 const q=.22,range=Math.ceil(Math.hypot(from.x-to.x,from.z-to.z)/q)+45
 const frontier=[],seen=new Map(),free=new Map()
 function add(x,z,g,prev){
   const key=x+z*1001
   if(Math.abs(x)>range||Math.abs(z)>range||seen.has(key)&&seen.get(key)<=g)return
   const p={x:from.x+x*q,z:from.z+z*q}
   if(!free.has(key))free.set(key,!prev||clear(p))
   if(!free.get(key))return
   const h=Math.hypot(p.x-to.x,p.z-to.z),f=g+h*1.08
   seen.set(key,g)
   let a=0,b=frontier.length
   while(a<b){let m=(a+b)>>1;if(frontier[m].f>f)a=m+1;else b=m}
   frontier.splice(a,0,{p,x,z,g,prev,h,f})
 }
 add(0,0,0,null)
 for(let i=0;i<3300&&frontier.length;i++){
   const n=frontier.pop()
   if(n.h<=Math.max(.16,r)){
    const list=[]
    for(let t=n;t.prev;t=t.prev)list.unshift(t.p)
    if(r<.16)list.push({x:to.x,z:to.z})
    return list
   }
   for(const a of [-1,0,1])for(const b of [-1,0,1])if(a||b)add(n.x+a,n.z+b,n.g+q*(a*b?Math.SQRT2:1),n)
 }
 return null
}
