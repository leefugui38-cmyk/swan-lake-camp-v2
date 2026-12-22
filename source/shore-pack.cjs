// Drop the replaced V1 branches and leaf sprays from the downloadable GLB.
// Keep node indices stable for parent transforms and links to the swan rig.
module.exports=function prune(buf){
 const old=buf.readUInt32LE(12)+28,g=JSON.parse(buf.toString('utf8',20,old-8))
 const map=(items,used)=>{
  const m=new Map();items.forEach((v,i)=>{if(used.has(i))m.set(i,m.size)})
  return [items.filter((v,i)=>used.has(i)),m]
 }
 const remove=new Set(['LeafDetail','BranchWood','Leaves'])
 const bufferTrees=new Set(g.nodes.filter(n=>['09_Bark','09_CrownA','09_CrownB'].includes(n.name)).map(n=>n.mesh))
 let keep=new Set()
 g.meshes.forEach((m,i)=>{if(!bufferTrees.has(i)&&!m.primitives.some(p=>remove.has(g.materials[p.material].name)))keep.add(i)})
 if(g.meshes.length-keep.size!==23)throw Error('base geometry changed')
 let [models,M]=map(g.meshes,keep);g.meshes=models
 for(const n of g.nodes)if(n.mesh!=null){
   if(M.has(n.mesh))n.mesh=M.get(n.mesh)
   else {delete n.mesh; delete n.translation;delete n.rotation;delete n.scale;delete n.name}
 }
 let access=new Set()
 function refs(f){for(const m of g.meshes)for(const p of m.primitives){
   if(p.indices!=null)p.indices=f(p.indices)
   for(const k in p.attributes)p.attributes[k]=f(p.attributes[k])
 }}
 refs(i=>{access.add(i);return i})
 const [acc,A]=map(g.accessors,access);g.accessors=acc;refs(i=>A.get(i))
 const views=new Set([...g.images,...acc].map(a=>a.bufferView))
 const [bvs,V]=map(g.bufferViews,views);g.bufferViews=bvs
 for(const a of [...g.images,...acc])a.bufferView=V.get(a.bufferView)
 const body=[];let size=0
 for(const b of bvs){
  const ptr=old+(b.byteOffset||0),pad=(4-b.byteLength%4)%4
  body.push(buf.subarray(ptr,ptr+b.byteLength),Buffer.alloc(pad));b.byteOffset=size;size+=b.byteLength+pad
 }
 g.buffers[0].byteLength=size
 const txt=Buffer.from(JSON.stringify(g)),L=(txt.length+3)&~3
 const head=Buffer.alloc(28+L,32)
 buf.copy(head,0,0,20);head.writeUInt32LE(size+head.length,8);head.writeUInt32LE(L,12)
 txt.copy(head,20);head.writeUInt32LE(size,20+L);head.write('BIN\0',24+L)
 return Buffer.concat([head,...body])
}
