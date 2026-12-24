// West shore hikers. Adapted from 实景RPG策划/actors.js. X right, -Z forward. World scale is metres.
import * as T from 'three';




const TAU = Math.PI * 2;
const vertical = new T.Vector3(0, 1, 0);
const point = (x,y,z) => new T.Vector3(x,y,z);
const fabricCache = new Map();

function weave(coarse) {
  if (fabricCache.has(coarse)) return fabricCache.get(coarse);
  const n = 192, a = new Uint8Array(n*n*4);
  let seed=29593;
  for(let y=0;y<n;y++) for(let x=0;x<n;x++){
    seed=(1664525*seed+1013904223)>>>0;
    const thread = 3.4*Math.cos(TAU*x/3)+3.4*Math.cos(TAU*y/4+(x%4)*.28);
    const reinforcement = coarse && (x%24<2 || y%24<2) ? -11 : 0;
    const v = Math.max(0,Math.min(255,235+thread+reinforcement+((seed>>>20)/4095-.5)*13));
    const i=4*(x+y*n);a[i]=v;a[i+1]=v;a[i+2]=v;a[i+3]=255;
  }
  const tex=new T.DataTexture(a,n,n,T.RGBAFormat);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;tex.colorSpace=T.SRGBColorSpace;tex.needsUpdate=true;
  fabricCache.set(coarse,tex);return tex;
}
const basic=(c,rough=.82,metal=0)=>new T.MeshStandardMaterial({color:c,roughness:rough,metalness:metal});
function textile(c,coarse=true){const m=basic(c,.91);m.map=weave(coarse);m.side=T.DoubleSide;return m;}
const M={
 coat:textile(0xf46121),coatShade:textile(0xaf3b16),pants:textile(0x39383b),fold:textile(0x28272b),
 web:textile(0x363e38,false),hem:textile(0x958465,false),pack:textile(0xad6033),packSide:textile(0x83492c),
 packTop:textile(0xc67544),matRoll:textile(0x7f8970),lining:textile(0xdacfaf,false),hat:textile(0x565c50),
 skin:basic(0xcb906c,.74),hair:basic(0x3b2c23),eye:basic(0x29211d),
 leather:basic(0x5c4736,.66),rubber:basic(0x303332,.90),seam:basic(0xcfbf9d),
 iron:basic(0x595e58,.43,.56),aluminum:basic(0xb3b4a7,.36,.72),brass:basic(0xc4a370,.40,.40),
 red:textile(0xe3dbcc),redDark:textile(0xa69f91),blue:textile(0x505742),navy:textile(0x353c30),
 scarf:textile(0xf3ddb3,false), stripe:textile(0x356966,false), peach:basic(0xe4ad90), lipstick:basic(0xa85247),
 lip:basic(0x975548), shadow:basic(0x78453b), brown:basic(0x513531), glint:basic(0xffefd3),
};
function add(parent,geo,m){const o=new T.Mesh(geo,m);o.castShadow=o.receiveShadow=true;parent.add(o);return o;}
function group(parent,xyz=[0,0,0]) {const g=new T.Group();g.position.set(...xyz);parent.add(g);return g;}
function rounded(parent,m,xyz,r){
  const o=add(parent,new T.SphereGeometry(1,14,10),m);o.position.set(...xyz);o.scale.set(...r);return o;
}
function cuboid(parent,m,xyz,size){
  const o=add(parent,new T.BoxGeometry(...size),m);o.position.set(...xyz);return o;
}
function pole(parent,m,a,b,r0,r1=r0,seg=10){
  const A=point(...a),B=point(...b),dir=B.clone().sub(A),o=add(parent,new T.CylinderGeometry(r1,r0,dir.length(),seg),m);
  o.position.copy(A).add(B).multiplyScalar(.5);o.quaternion.setFromUnitVectors(vertical,dir.normalize());return o;
}
function cord(g,m,points,r=.004) {
  const curve = new T.CatmullRomCurve3(points.map(p=>point(...p)));
  return add(g,new T.TubeGeometry(curve,Math.max(4,(points.length-1)*4),r,5,false),m);
}
function patch(g,m,rows,cols,get,repeat=[1,1]){
  const pos=[],uv=[],index=[];
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    pos.push(...get(i/cols,j/rows));uv.push(i/cols*repeat[0],j/rows*repeat[1]);
    if(i<cols&&j<rows){let a=j*(cols+1)+i;index.push(a,a+1,a+cols+2,a,a+cols+2,a+cols+1);}
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(index);geo.computeVertexNormals();return add(g,geo,m);
}
// Horizontal measured sections: height, half-width, half-depth, front/back offset, side offset.
function shell(g,m,sections,options={}){
  const rings=[...sections].sort((a,b)=>a[0]-b[0]);
  const {exponent=1,ripple=0,phase=0,sides=24}=options;
  function sample(u,v){
    const y=rings[0][0]+v*(rings[rings.length-1][0]-rings[0][0]);
    let i=1;while(i<rings.length-1&&rings[i][0]<y)i++;
    const lo=rings[i-1],hi=rings[i],t=(y-lo[0])/(hi[0]-lo[0]||1);
    const at=k=>(lo[k]||0)+t*((hi[k]||0)-(lo[k]||0));
    const a=u*TAU,s=Math.sin(a),c=Math.cos(a);
    const folds=ripple*Math.sin(v*Math.PI)**.55*(.50*Math.sin(a*5+phase+y*7)+.34*Math.sin(a*3-y*57+phase)+.30*Math.sin(a*2+y*91));
    const signed=(n)=>Math.sign(n)*Math.pow(Math.abs(n),exponent);
    return [at(4)+signed(s)*(at(1)+folds),y,at(3)+signed(c)*(at(2)+folds)];
  }
  const n = Math.max(rings.length*3,10);
  const mesh=patch(g,m,n+4,sides,(u,v)=>{
    const row=Math.round(v*(n+4));
    if(row===0||row===n+4){
      const edge = rings[row ? rings.length-1 : 0];
      return [edge[4]||0, edge[0], edge[3]||0];
    }
    return sample(u,T.MathUtils.clamp((row-2)/n,0,1));
  },[3,2]);
  // Smooth the wrapped meridian's normals without merging its texture coordinates.
  const norm=mesh.geometry.attributes.normal,cols=sides+1;
  for(let k=0;k<norm.count;k+=cols){
    const a=point(norm.getX(k)+norm.getX(k+sides),norm.getY(k)+norm.getY(k+sides),norm.getZ(k)+norm.getZ(k+sides)).normalize();
    norm.setXYZ(k,a.x,a.y,a.z);norm.setXYZ(k+sides,a.x,a.y,a.z);
  }
  return mesh;
}
// Fold each rigid piece down to one indexed draw per surface type.
const surfaces=new Map();
function batch(group){
  const sets=new Map();
  for(const o of [...group.children]){
    if(!o.isMesh)continue;
    const m=o.material,k=m.map|| (m.metalness>.1?'metal':'matte');
    if(!surfaces.has(k))surfaces.set(k,new T.MeshStandardMaterial({
      map:m.map,vertexColors:true,side:m.side,roughness:m.roughness,metalness:m.metalness
    }));
    o.updateMatrix();o.geometry.applyMatrix4(o.matrix);
    if(!sets.has(k))sets.set(k,[]);
    sets.get(k).push(o);group.remove(o);
  }
  for(const [k,objects] of sets){
    const geo=new T.BufferGeometry(),indices=[];
    const count=objects.reduce((n,o)=>n+o.geometry.attributes.position.count,0);
    for(const key of ['position','normal','uv','color']){
      const size=key==='uv'?2:3;
      geo.setAttribute(key,new T.BufferAttribute(new Float32Array(count*size),size));
    }
    let offset=0;
    for(const o of objects){
      const src=o.geometry, n=src.attributes.position.count;
      for(const key of ['position','normal','uv']){
        const a=src.attributes[key];
        geo.attributes[key].array.set(a.array,offset*a.itemSize);
      }
      const c=o.material.color;
      if(src.attributes.color)geo.attributes.color.array.set(src.attributes.color.array,offset*3)
      else for(let i=0;i<n;i++)geo.attributes.color.setXYZ(offset+i,c.r,c.g,c.b);
      if(src.index){for(const id of src.index.array)indices.push(id+offset);}
      else for(let i=0;i<n;i++)indices.push(i+offset);
      src.dispose();offset+=n;
    }
    geo.setIndex(indices);add(group,geo,surfaces.get(k));
  }
}

function backpack(body){
  shell(body,M.packSide,[[-.014,.085,.071,.147],[.026,.146,.091,.163],[.12,.154,.109,.170],[.29,.153,.116,.176],[.401,.128,.095,.171],[.43,.082,.069,.176]],{exponent:.74,ripple:.004});
  shell(body,M.pack,[ [.050,.109,.043,.249],[.084,.124,.065,.246],[.174,.128,.069,.247],[.258,.125,.057,.248],[.307,.102,.031,.250] ],{exponent:.78,ripple:.003});
  shell(body,M.packTop,[[.324,.141,.088,.179],[.351,.158,.119,.176],[.388,.153,.125,.175],[.435,.134,.104,.172],[.455,.092,.071,.172]],{exponent:.75,ripple:.004});
  cord(body,M.web,[[-.123,.32,.24],[-.12,.30,.28],[0,.286,.298],[.126,.315,.254]],.0048);
  for(const s of [-1,1]){
    patch(body,M.web,14,2,(u,v)=>{const y=.326-.222*v;return [s*.091+(u-.5)*.023,y,.295+.011*Math.sin(v*Math.PI)+.007*v];});
    cuboid(body,M.rubber,[s*.092,.21,.306],[.031,.026,.014]);cuboid(body,M.brass,[s*.092,.211,.314],[.023,.004,.003]);
    cord(body,M.web,[[s*.104,.397,.180],[s*.143,.467,.08],[s*.14,.47,-.036],[s*.113,.347,-.12],[s*.139,.202,-.081],[s*.146,.096,.120]],.017);
    cord(body,M.hem,[[s*.147,.134,.206],[s*.158,.155,.154],[s*.149,.165,.093]],.010);
    cuboid(body,M.rubber,[s*.151,.165,.098],[.024,.027,.015]);
  }
  cord(body,M.web,[[-.043,.44,.162],[-.034,.478,.154],[.032,.478,.154],[.046,.44,.162]],.008);
  cord(body,M.hem,[[-.14,.32,.229],[-.102,.316,.28],[0,.325,.291],[.102,.316,.28],[.14,.32,.229]],.003);
  cord(body,M.packSide,[[-.11,.109,.278],[-.05,.127,.305],[0,.132,.311],[.05,.127,.305],[.11,.109,.278]],.0032);
  for(const side of [-1,1]){
    cord(body,M.hem,[[side*.152,.205,.128],[side*.159,.204,.178],[side*.143,.227,.238]],.007);
    cuboid(body,M.rubber,[side*.151,.217,.216],[.014,.023,.028]);
    pole(body,M.brass,[side*.102,.214,.317],[side*.102,.195,.317],.0028);
    cord(body,M.web,[[side*.112,.146,.09],[side*.119,.091,.179],[side*.121,.045,.219],[side*.121,.042,.238]],.008);
  }
  pole(body,M.aluminum,[.164,.083,.172],[.165,.246,.190],.033,.034,16);
  pole(body,M.rubber,[.165,.246,.190],[.165,.27,.192],.025,.024,12);
  cord(body,M.web,[[.164,.255,.179],[.164,.283,.169],[.164,.28,.207],[.164,.255,.205]],.004);
  // A foam mat rolled around its core and compressed by two webbing straps.
  pole(body,M.matRoll,[-.200,-.015,.205],[.2,-.015,.205],.063,.064,26);
  for(const s of [-1,1]){
    pole(body,M.web,[s*.12-.01,-.015,.205],[s*.12+.01,-.015,.205],.065,.065,22);
    const spiral=[];for(let i=0;i<42;i++){let a=i*.32,r=.010+i*.00110;spiral.push([s*.201,-.015+Math.sin(a)*r,.205+Math.cos(a)*r]);}cord(body,M.hem,spiral,.0017);
  }
  cuboid(body,M.lining,[0,.375,.302],[.056,.032,.004]);
  for(const s of [-1,1])cord(body,M.packSide,[[s*.020,.366,.305],[s*.003,.385,.305],[s*-.004,.377,.305]],.0013);

}
import {makeHand,solveArm} from './touch.js'
import {sitPose,liftPose,sipPose} from './weight.js'
import {solveLegs,stride,feetState} from './feet.js'
const clamp=T.MathUtils.clamp,mix=T.MathUtils.lerp
/**
 * The caller moves and yaws root. One scene unit = 1 m.
 * update(dt, {time, speed, sit, bend, look, left, right}) uses seconds,
 * normalized action amounts, local head yaw in radians and XYZ grip targets.
 * hand("left"|"right") returns the resulting grip in root-local metres.
 */

import {fitSkin} from './skinrig.js'
export function person(guest,model){
  const root=new T.Group(),frame=group(root),hips=group(frame),body=group(hips),head=group(body,[0,.651,.020]),faceModel=group(head,[0,.055,-.016]);
  const scale=guest?.927:1;
  frame.scale.setScalar(scale);root.name=guest?'阿禾':'西岸背包客';
  const skin=basic(guest?0xdfa88b:0xc79070,.75);
  const gait=feetState(),pack=guest?null:new T.Group();
  if(pack){backpack(pack);batch(pack)}
  const limbs=[-1,1].map(s=>{
    const thigh=group(hips,[s*(guest?.0906:.096),0,0]),shin=group(thigh,[0,-.431,0]),foot=group(shin,[0,-.406,0])
    const arm=group(body,[s*(guest?.176:.171),.488,.01]),elbow=group(arm,[s*(guest?.064:.072),-.288,.019])
    const lower=point(s*(guest?-.001:.016),-.276,guest?-.097:-.101)
    return {s,thigh,shin,foot,arm,elbow,hand:makeHand(frame,s,skin),home:arm.position.clone(),shoulderRest:elbow.position.clone().normalize(),wristRest:lower.clone().normalize(),upper:elbow.position.length(),lower}
  })
  const rig=fitSkin(model,root,guest,scale,limbs,hips,body,head,skin)
  let phase=0,clock=0,first=true,yaw=0;
  function update(dt=0,o={}){
    dt=clamp(dt,0,.1);
    clock=o.time??clock+dt;
    const t=clock+(guest?3.5:0),sit=clamp(o.sit||0,0,1),bend=clamp(o.bend||0,0,1);
    const balance=stride(gait,limbs,dt,o,scale)
    const footwork=balance.speed
    const swing=balance.drive
    const walk=footwork*(1-sit)
    const blend=first||dt===0?1:1-Math.exp(-dt*12)
    first=false
    phase=Math.asin(clamp(swing,-1,1))
    yaw=mix(yaw,clamp((o.look||0)-balance.twist*.083,-1.24,1.24),blend)
    const breathe=Math.sin(t*2.34)
    const lean=o.lift!=null?liftPose(o.lift):null
    const seating=o.seatPhase!=null?sitPose(o.seatPhase):null
    const tea=sipPose(o.sipping||0)
    const low=o.low||0
    const seat=.43/scale+.096+(guest?.0377:.0227)/scale+(o.seatY||0)/scale
    const drop=lean?lean.drop:(o.desk?.21:.435)*bend
    const back=lean?lean.back:(o.desk?.134:.084)*bend
    const spine=lean?lean.lean:bend*mix(o.desk?1.66:1.21,.46,sit)
    const stand=.94-.42*low-drop+walk*(-.048+.037*balance.vertical)+.0018*breathe
    const seatedY=seating?mix(.94,seat,seating.drop/.43):mix(stand,seat,sit)
    const shift=balance.weight*mix(.040,.023,walk)
    hips.position.set(shift+.0025*(1-walk)*Math.sin(t)+(lean?.roll||0)*.48,
      seatedY-tea.drop, (back+.122*low)*(1-sit)+tea.back)
    const incline=(seating?seating.lean:0)+tea.lean
    const roll=(seating?.roll||lean?.roll||0)+tea.roll
    body.rotation.set(-.005-.078*walk-spine-incline+.004*breathe,
      .24*yaw-.089*swing,.010*balance.twist-.32*shift+roll+.003*Math.sin(t*1.9),'YXZ')
    const nod=(lean?lean.head:o.nod||0)+(seating?.head||0)+tea.head
    head.rotation.set(.012+.019*Math.sin(t*1.43)-.06*sit+(lean?0:.16*bend)-nod,
      .76*yaw+.021*Math.sin(t*.91)+.068*swing,.012*Math.sin(t*1.25),'YXZ')

    solveLegs(limbs,hips,dt,o,phase,sit,walk,Math.max(bend,.87*low),scale)
    for(const l of limbs)solveArm(l,body,l.s<0?o.left:o.right,sit,phase+(l.s<0?0:Math.PI),walk*(1-.91*(o.clearance||0)),bend,scale)
    rig.update(t,o.view)
  }
  function hand(side){return limbs[side==='left'?0:1].hand.position.clone().multiplyScalar(scale)}
  update(0);first=true;
  return {root,update,hand,limbs,hips,head,faceModel,gait,pack,finish:rig.finish};
}
