// Original parametric camping equipment and articulated figure. World scale is metres.
import * as T from './assets/three.js';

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
 coat:textile(0xa88453),coatShade:textile(0x897047),pants:textile(0x4e5144),fold:textile(0x3c4139),
 web:textile(0x373d35,false),hem:textile(0x756e51,false),pack:textile(0x985b39),packSide:textile(0x754831),
 packTop:textile(0xa46a45),matRoll:textile(0x727b63),lining:textile(0xb5a686,false),
 hat:textile(0xa49b7a),skin:basic(0xb9886e,.74),hair:basic(0x3e322a),eye:basic(0x322b27),
 leather:basic(0x594a3a,.66),rubber:basic(0x343631,.90),seam:basic(0xbeb396),
 iron:basic(0x595e58,.43,.56),aluminum:basic(0xb3b4a7,.36,.72),brass:basic(0xa08b5e,.40,.40),
 wood:basic(0x917355,.76),tape:textile(0x706a4f,false),canvas:textile(0xd3c5a1),base:textile(0x3f493f),wire:basic(0xc7bea3),
 amber:textile(0xae7745),inner:textile(0x7c7662),lampGreen:basic(0x556050,.53,.23),
 bulb:new T.MeshStandardMaterial({color:0xf0dcab,emissive:0xffb94c,emissiveIntensity:.52,roughness:.37})
};
function add(parent,geo,m){const o=new T.Mesh(geo,m);o.castShadow=o.receiveShadow=true;parent.add(o);return o;}
function group(parent,xyz=[0,0,0]) {const g=new T.Group();g.position.set(...xyz);parent.add(g);return g;}
function rounded(parent,m,xyz,r){
  const o=add(parent,new T.SphereGeometry(1,20,14),m);o.position.set(...xyz);o.scale.set(...r);return o;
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
  const {exponent=1,ripple=0,phase=0,sides=32}=options;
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
  const mesh=patch(g,m,Math.max(rings.length*3,18),sides,sample,[4,3]);
  // Smooth the wrapped meridian's normals without merging its texture coordinates.
  const norm=mesh.geometry.attributes.normal,cols=sides+1;
  for(let k=0;k<norm.count;k+=cols){
    const a=point(norm.getX(k)+norm.getX(k+sides),norm.getY(k)+norm.getY(k+sides),norm.getZ(k)+norm.getZ(k+sides)).normalize();
    norm.setXYZ(k,a.x,a.y,a.z);norm.setXYZ(k+sides,a.x,a.y,a.z);
  }
  return mesh;
}
// One draw per rigid material island. Joints retain their independent local transforms.
function batch(group){
  const sets=new Map();
  for(const o of [...group.children]){
    if(!o.isMesh)continue;
    o.updateMatrix();const geo=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
    geo.applyMatrix4(o.matrix);let set=sets.get(o.material);if(!set)sets.set(o.material,set=[]);
    set.push(geo);group.remove(o);o.geometry.dispose();
  }
  for(const [mat,parts] of sets){
    const geo=new T.BufferGeometry();
    for(const key of ['position','normal','uv']){
      const ar=parts.map(p=>p.attributes[key]);const size=ar[0].itemSize;
      const out=new Float32Array(ar.reduce((a,p)=>a+p.count*size,0));let offset=0;
      for(const p of ar){out.set(p.array,offset);offset+=p.count*size;}
      geo.setAttribute(key,new T.BufferAttribute(out,size));
    }
    for(const p of parts)p.dispose();add(group,geo,mat);
  }
}
function boot(foot){
  // Upper, rand and sole follow separate toe, arch and heel profiles.
  shell(foot,M.rubber,[[-.108,.057,.139,-.047],[-.103,.064,.145,-.049],[-.078,.065,.145,-.051],[-.073,.062,.141,-.051]],{exponent:.75});
  shell(foot,M.leather,[[-.079,.062,.142,-.050],[-.054,.063,.140,-.051],[-.023,.059,.124,-.046],[.011,.057,.095,-.022],[.053,.053,.065,.001],[.094,.052,.057,.006]],{exponent:.83,ripple:.0014});
  for(let i=0;i<4;i++){const y=-.027+i*.021,z=-.135+i*.024;
    cord(foot,M.hem,[[-.030,y+.002,z],[0,y+.014,z-.002],[.029,y+.012,z+.013]],.0027);
    cord(foot,M.hem,[[.030,y+.002,z],[0,y+.014,z-.002],[-.029,y+.012,z+.013]],.0027);}
  cord(foot,M.web,[[-.018,.076,.059],[0,.103,.071],[.018,.077,.061]],.006);
  for(let i=0;i<6;i++)cuboid(foot,M.rubber,[0,-.108,-.161+i*.044],[.102,.008,.022]);
  batch(foot);
}
function backpack(body){
  shell(body,M.packSide,[[-.014,.085,.071,.147],[.026,.146,.091,.163],[.12,.154,.109,.170],[.29,.153,.116,.176],[.43,.128,.095,.171],[.462,.082,.069,.176]],{exponent:.74,ripple:.004});
  shell(body,M.pack,[ [.050,.109,.043,.249],[.084,.124,.065,.246],[.174,.128,.069,.247],[.258,.125,.057,.248],[.307,.102,.031,.250] ],{exponent:.78,ripple:.003});
  shell(body,M.packTop,[[.324,.141,.088,.179],[.351,.158,.119,.176],[.388,.153,.125,.175],[.435,.134,.104,.172],[.455,.092,.071,.172]],{exponent:.75,ripple:.004});
  cord(body,M.web,[[-.123,.32,.24],[-.12,.30,.28],[0,.286,.298],[.126,.315,.254]],.0048);
  for(const s of [-1,1]){
    const belt=patch(body,M.web,14,2,(u,v)=>{const y=.326-.222*v;return [s*.091+(u-.5)*.023,y,.287+.017*Math.sin(v*Math.PI)+.007*v];});
    cuboid(body,M.rubber,[s*.092,.21,.306],[.031,.026,.014]);cuboid(body,M.brass,[s*.092,.211,.314],[.023,.004,.003]);
    cord(body,M.web,[[s*.104,.397,.180],[s*.150,.467,.085],[s*.172,.455,-.035],[s*.18,.347,-.090],[s*.152,.202,-.105],[s*.127,.096,.109]],.015);
    cord(body,M.hem,[[s*.147,.134,.206],[s*.158,.155,.154],[s*.149,.165,.093]],.010);
    cuboid(body,M.rubber,[s*.151,.165,.098],[.024,.027,.015]);
  }
  // A foam mat rolled around its core and compressed by two webbing straps.
  pole(body,M.matRoll,[-.200,-.015,.205],[.2,-.015,.205],.063,.064,26);
  for(const s of [-1,1]){
    pole(body,M.web,[s*.12-.01,-.015,.205],[s*.12+.01,-.015,.205],.065,.065,22);
    const spiral=[];for(let i=0;i<42;i++){let a=i*.32,r=.010+i*.00110;spiral.push([s*.201,-.015+Math.sin(a)*r,.205+Math.cos(a)*r]);}cord(body,M.hem,spiral,.0017);
  }
  cuboid(body,M.lining,[0,.375,.302],[.056,.032,.004]);
  for(const s of [-1,1])cord(body,M.packSide,[[s*.020,.366,.305],[s*.003,.385,.305],[s*-.004,.377,.305]],.0013);
  // One brushed steel water bottle carried in the side pocket.
  pole(body,M.aluminum,[.153,.041,.19],[.154,.171,.195],.031,.030,16);
  pole(body,M.rubber,[.154,.166,.195],[.154,.187,.195],.022,.020,12);
}
export function traveller(){
  const root=new T.Group(),body=group(root),head=group(body,[0,.530,-.008]),limbs=[];
  shell(body,M.pants,[[-.075,.09,.082],[.005,.150,.10],[.085,.154,.103],[.134,.126,.087]],{exponent:.90,ripple:.0034});
  shell(body,M.coat,[[.078,.150,.103],[.090,.162,.111],[.13,.157,.11],[.23,.145,.101],[.32,.163,.118,-.005],[.396,.184,.116,-.003],[.465,.205,.098,.002],[.487,.164,.082],[.508,.087,.071]],{exponent:.92,ripple:.0047});
  shell(body,M.coatShade,[[.478,.076,.068],[.502,.091,.076],[.541,.077,.064]],{ripple:.002});
  cord(body,M.web,[[0,.493,-.073],[0,.403,-.119],[-.002,.265,-.109],[0,.105,-.109]],.003);
  for(const s of [-1,1])cord(body,M.coatShade,[[s*.143,.157,-.059],[s*.109,.198,-.089],[s*.092,.223,-.098]],.004);
  shell(body,M.skin,[[.474,.05,.049],[.529,.054,.05],[.57,.058,.050]]);
  backpack(body);
  shell(head,M.skin,[[.003,.039,.047,-.027],[.026,.061,.070,-.018],[.061,.076,.084,-.010],[.085,.081,.088,-.006],[.13,.083,.094,.001],[.172,.075,.085,.007],[.205,.049,.06,.008],[.215,.01,.025]],{sides:40});
  rounded(head,M.skin,[0,.084,-.096],[.020,.027,.019]);
  for(const s of [-1,1]){
    rounded(head,M.skin,[s*.081,.088,.002],[.012,.026,.014]);
    cord(head,M.hair,[[s*.018,.118,-.09],[s*.038,.122,-.086],[s*.057,.117,-.073]],.0026);
    rounded(head,M.eye,[s*.035,.107,-.088],[.012,.0033,.002]);
  }
  const hair=rounded(head,M.hair,[0,.112,.022],[.083,.093,.083]);hair.rotation.x=-.19;
  shell(head,M.hat,[[.139,.097,.110],[.152,.097,.111],[.179,.092,.107],[.211,.085,.094],[.224,.063,.075],[.229,.02,.03]],{ripple:.0018,phase:2});
  shell(head,M.web,[[.144,.098,.112],[.165,.097,.111]],{sides:40});
  patch(head,M.hat,7,64,(u,v)=>{const a=u*TAU,rad=.096+v*(.044+.024* Math.max(0,-Math.cos(a)));return [rad*Math.sin(a),.146-.020*v+.009*v*Math.cos(2*a+.5),rad*Math.cos(a)*1.18];});
  for(const f of [.85,.96]){let a=[];for(let j=0;j<=40;j++){let t=j*TAU/40,r=.096+f*(.044+.024*Math.max(0,-Math.cos(t)));a.push([r*Math.sin(t),.147-.020*f+.009*f*Math.cos(2*t+.5),r*Math.cos(t)*1.18]);}cord(head,M.hem,a,.0011);}
  for(const s of [-1,1]){
    const thigh=group(body,[s*.089,0,0]),shin=group(thigh,[0,-.43,0]),foot=group(shin,[0,-.423,0]);
    shell(thigh,M.pants,[[-.44,.068,.066,-.008],[-.414,.075,.076,-.012],[-.35,.076,.079,-.012],[-.24,.081,.092,-.008],[-.13,.096,.099,.005],[0,.10,.106,.007],[.042,.085,.095,.004]],{ripple:.0045,phase:s*.7});
    shell(shin,M.pants,[[-.384,.052,.057,.004],[-.358,.061,.067,.004],[-.316,.060,.064,.007],[-.215,.061,.073,.016],[-.12,.068,.081,.010],[-.053,.070,.072,.003],[.022,.068,.071,-.001]],{ripple:.0051,phase:s});
    const pocket=cuboid(thigh,M.fold,[s*.082,-.147,.008],[.019,.119,.087]);pocket.rotation.z=-s*.035;
    boot(foot);batch(shin);batch(thigh);
    const arm=group(body,[s*.182,.445,0]),elbow=group(arm,[s*.041,-.261,.001]);
    shell(arm,M.coat,[[-.274,.055,.056,.001,s*.041],[-.212,.060,.065,0,s*.035],[-.102,.068,.075,.001,s*.017],[-.036,.072,.080,.001,s*.009],[.021,.061,.063,0],[.036,.028,.036,0]],{ripple:.0033,phase:s});
    shell(elbow,M.coat,[[-.243,.041,.040,-.004],[-.224,.052,.049,-.003],[-.160,.053,.058],[ -.074,.056,.062],[.012,.054,.058]],{ripple:.004,phase:1+s});
    shell(elbow,M.coatShade,[[-.249,.042,.040,-.004],[-.229,.050,.046]],{ripple:.001});
    rounded(elbow,M.skin,[.003*s,-.291,-.010],[.032,.057,.029]);rounded(elbow,M.skin,[-.017*s,-.274,-.032],[.014,.028,.013]);
    batch(elbow);batch(arm);limbs.push({thigh,shin,foot,arm,elbow,s});
  }
  batch(head);batch(body);root.name='穿行湖岸的背包客';
  function animate(t,speed){
    const v=Math.max(0,Math.min(1,speed));const sway=Math.sin(t)*v;
    body.position.set(.014*sway,.950+.011*v*Math.cos(2*t),0);
    body.rotation.z=-.021*sway;head.rotation.y=.029*sway;
    for(const l of limbs){
      const phase=t+(l.s<0?0:Math.PI),stride=.222*Math.sin(phase)*v;
      const lifted=Math.pow(Math.max(0,-Math.cos(phase)),1.55)*.092*v;
      const ankle=.112+lifted;
      const bottom=body.position.y-ankle;
      const distance=Math.min(.852,Math.sqrt(stride*stride+bottom*bottom));
      const thighAngle=Math.atan2(-stride,bottom)+Math.acos(T.MathUtils.clamp((.43**2+distance**2-.423**2)/(2*.43*distance),-1,1));
      const kneeAngle=-Math.acos(T.MathUtils.clamp((distance**2-.43**2-.423**2)/(2*.43*.423),-1,1));
      l.thigh.rotation.x=thighAngle;l.shin.rotation.x=kneeAngle;
      l.foot.rotation.x=-thighAngle-kneeAngle+lifted*.93;
      l.arm.rotation.x=.07+.29*v*Math.sin(phase);l.arm.rotation.z=l.s*.017;
      l.elbow.rotation.x=.13+.13*v*(1+Math.sin(phase));
    }
  }
  animate(0,0);return {root,animate};
}

const propCache=new Map();
function instance(parent,key,build){
  if(!propCache.has(key)){
    const model=new T.Group();build(model);batch(model);
    for(const mesh of model.children)if(mesh.material.transparent)mesh.castShadow=false;
    propCache.set(key,model);
  }
  const o=propCache.get(key).clone(true);parent.add(o);return o;
}
function trim(m,c=.82) {
  const a=m.clone();a.color.multiplyScalar(c);return a;
}
function sampledPath(g,material,count,sample,radius){
  const pts=Array.from({length:count+1},(_,i)=>sample(i/count));
  return cord(g,material,pts,radius);
}
function materialTile(width,height,sample){
  const bytes=new Uint8Array(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=(y*width+x)*4,c=sample(x,y);
    bytes.set(c,i);bytes[i+3]=c[3]??255;
  }
  const texture=new T.DataTexture(bytes,width,height);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;
  texture.generateMipmaps=true;texture.colorSpace=T.SRGBColorSpace;texture.needsUpdate=true;
  return texture;
}
const mosquitoNet=new T.MeshStandardMaterial({
  color:0x4b4a3f,side:T.DoubleSide,transparent:true,opacity:.68,depthWrite:false,roughness:.96,
  map:materialTile(32,32,(x,y)=>{
    const fil=Math.abs(Math.sin((x+y)*Math.PI/8))<.44||Math.abs(Math.sin((x-y)*Math.PI/8))<.44;
    return [230,230,225,fil?236:36];
  })
});
const zipper=basic(0x534939,.54,.30);
const guyline=textile(0xb3a378,false);
const lampCore=new T.MeshStandardMaterial({color:0xffd18d,emissive:0xffab4d,emissiveIntensity:2.0,roughness:.65});
const ply=M.wood.clone();
ply.color.setHex(0xa37e56);
ply.map=materialTile(128,256,(x,y)=>{
  const phase=x/128*TAU,z=y/256*TAU;
  const knots=Math.cos(phase*3+.45*Math.sin(z))+.36*Math.cos(phase*9+.75*Math.cos(z));
  const rings=.55*Math.sin(phase*16+knots*3)+.35*Math.sin(phase*39+knots*8)+.22*Math.cos(phase*54+Math.sin(z)*2);
  const v=220+24*rings+6*Math.sin(phase+Math.sin(z));return [v,v-2,v-6];
});
const innerWarm=textile(0xada17e);innerWarm.emissive.setHex(0xe29345);innerWarm.emissiveIntensity=.65;
// A low inner light scatters through the sleeping compartment's ochre nylon.
innerWarm.emissiveMap=materialTile(128,128,(x,y)=>{
  const dx=(x/127-.63)*1.52,dy=(y/127-.48)*1.1;
  const v=Math.round(237*Math.exp(-8*(dx*dx+dy*dy))+10);
  return [v,v,v];
});
const mixPoint=(a,b,t)=>a.map((n,i)=>T.MathUtils.lerp(n,b[i],t));
const fabricLoader=new T.TextureLoader();
const flyWeave=fabricLoader.load(new URL('./assets/tent-fly-weave.webp',import.meta.url).href);
const flyNormal=fabricLoader.load(new URL('./assets/tent-fly-normal.webp',import.meta.url).href);
flyWeave.colorSpace=T.SRGBColorSpace;
for(const map of [flyWeave,flyNormal]){
  map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(.61,.60);map.anisotropy=4;
}
export function tent(parent,colour=M.amber){
  const tint=colour?.color?.getHex()??M.amber.color.getHex();
  return instance(parent,'tent-'+tint,g=>{
    const fly=textile(tint);fly.map=flyWeave;fly.normalMap=flyNormal;fly.normalScale.set(.36,.36);fly.roughness=.76;
    fly.color.lerp(new T.Color(0x947a50),.34);
    const shade=trim(fly,.83),skirt=textile(0x5d5949),binding=textile(0x514b3c);
    const poles=basic(0x997959,.40,.58);
    const litFly=fly.clone();
    litFly.emissive.setHex(0xfbaf56);litFly.emissiveIntensity=.31;
    litFly.emissiveMap=materialTile(128,128,(x,y)=>{
      const d=((x/127-.36)*1.5)**2+((y/127-.75)*.86)**2;
      const v=3+210*Math.exp(-7*d);return [v,v,v];
    });
    litFly.emissiveMap.repeat.set(1/5,1/4);
    litFly.emissiveMap.wrapS=litFly.emissiveMap.wrapT=T.ClampToEdgeWrapping;
    // Each frame has its own rise, reach, rake and foot width. Unsupported bays bow inward under tension.
    const frames=[[-2.00,.71,.55,-.32],[-1.18,1.30,1.38,-.09],[.03,1.46,1.74,.04],[1.01,1.37,1.56,.22]];
    function panel(side,bay,u,v){
      const [z,w,h,rake]=mixPoint(frames[bay],frames[bay+1],v);
      const a=u*Math.PI/2,arch=Math.cos(a),s=Math.sin(a),span=Math.sin(Math.PI*v);
      const tension=Math.sin(Math.PI*u)*span;
      // Bias-cut panels propagate small diagonal puckers away from pegs and frame sleeves.
      const pleat=.024*Math.sin(32*u+12*v+2*bay)*Math.exp(-5*Math.abs(u-.8+.32*v))*tension
        +.008*Math.sin(53*u-16*v+side)*tension;
      return [side*(w*s-.048*tension+pleat),.118+h*arch**1.29-.099*span*(.27+.73*arch)-.031*tension+pleat,z+arch*rake];
    }
    for(const side of [-1,1]){
      for(let bay=0;bay<3;bay++){
        patch(g,bay===2?litFly:fly,24,24,(u,v)=>panel(side,bay,u*.79,v),[5,4]);
        patch(g,shade,18,13,(u,v)=>panel(side,bay,.79+u*.21,v),[2,4]);
        patch(g,skirt,16,4,(u,v)=>{let p=panel(side,bay,1,u);p[1]-=.089*v;p[0]+=side*.012*v;return p;},[5,1]);
        sampledPath(g,binding,16,t=>panel(side,bay,.79,t),.0038);
        for(const k of [0,.99]){
          // Reinforcing triangles disperse the tension at the lower fly attachments.
          patch(g,skirt,5,6,(u,v)=>{const vv=k===0?.14*u*(1-v):1-.14*u*(1-v);const p=panel(side,bay,.86+.14*u,vv);p[0]+=.004*side;return p;});
        }
      }
      for(let i=0;i<frames.length;i++){
        const bay=Math.min(i,2),v=i===3?1:0;
        const spine=t=>{const p=panel(side,bay,t,v);p[0]+=.012*side;p[1]+=.012;return p;};
        sampledPath(g,poles,18,spine,.012);
        for(const [start,end] of [[.015,.365],[.421,.735],[.791,.974]]){
          sampledPath(g,binding,10,t=>spine(start+(end-start)*t),.024);
        }
        const foot=spine(1);
        cord(g,M.web,[foot,[foot[0]+side*.087,.071,foot[2]],[foot[0]+side*.125,.055,foot[2]]],.008);
      }
      // Floating storm hood covers a vent on both flanks, with a shadowed mesh mouth underneath.
      const vent=(u,v)=>{
        const a=.29+.29*u,b=.52+(v-.5)*(.15+.48*u);
        const p=panel(side,1,a,b);p[0]+=side*(.018+.10*u*Math.sin(v*Math.PI));p[1]+=.023;
        return p;
      };
      patch(g,shade,13,14,vent,[2,2]);
      patch(g,mosquitoNet,3,12,(u,v)=>mixPoint(vent(1,u),panel(side,1,.59,.52+(u-.5)*.63),v),[6,2]);
      sampledPath(g,binding,10,t=>vent(1,t),.006);
      // Two guy lines per side with a separate line lock and tilted steel stake at each end.
      for(const i of [1,2]){
        const p=panel(side,i,.60,0),end=[side*(2.22+(i-1)*.09),.047,p[2]+(i===1?-.46:.53)];
        const mid=mixPoint(p,end,.58);mid[1]-=.018;
        cord(g,guyline,[p,mid,end],.0047);
        const lock=mixPoint(p,end,.78);pole(g,M.iron,lock,[lock[0]+side*.037,lock[1]-.023,lock[2]],.009,.009,6);
        pole(g,M.aluminum,[end[0]+side*.023,.002,end[2]],[end[0]-side*.033,.118,end[2]+.023],.009);
      }
      // The front fly projects over the footprint. One half is rolled back exposing the asymmetric entry.
      const opening=side===1?.24:.79;
      const foot=[side*(side===1?1.17:.42),.058,side===1?1.86:2.20];
      const peak=panel(side,2,0,1);
      function porch(u,v){
        const edge=panel(side,2,u,1);
        const diag=mixPoint(peak,foot,u);
        diag[1]-=.088*Math.sin(Math.PI*u);
        const w=v*(side===1?opening+(1-opening)*(1-u)**2:1);
        const p=mixPoint(edge,diag,w);
        const sag=Math.sin(w*Math.PI)*Math.sin(u*Math.PI);
        p[1]-=.071*sag;p[2]+=.016*sag*Math.sin(v*22+u*27);return p;
      }
      patch(g,side===1?shade:fly,22,24,porch,[4,4]);
      sampledPath(g,binding,20,t=>porch(t,1),side===1?.021:.009);
      if(side===1){
        for(const t of [.46,.74]){const p=porch(t,1);pole(g,M.web,[p[0]-.021,p[1],p[2]-.009],[p[0]+.020,p[1],p[2]+.017],.013);}
      }
      const stake=porch(1,1),peg=[stake[0]+side*.17,.041,stake[2]+.22];
      cord(g,guyline,[stake,peg],.004);pole(g,M.aluminum,[peg[0],.005,peg[2]],[peg[0]-.017*side,.099,peg[2]-.023],.008);
      // Separate mesh inner arch, cut away to leave an opening on the right.
      const front=(u,v)=>{
        const p=panel(side,2,u,.88),openingWidth=(side===1?.72:.27)*Math.sin(.5*Math.PI*u);
        return [p[0]*(1-v)+side*openingWidth*v,.122+(p[1]-.122)*.89,p[2]-.105+.019*Math.sin(u*Math.PI)*v];
      };
      patch(g,mosquitoNet,17,16,front,[14,14]);
      sampledPath(g,zipper,16,t=>front(t,1),.009);
    }
    for(const side of [-1,1]){
      patch(g,shade,14,16,(u,v)=>{const from=panel(side,0,u,0);return mixPoint(from,[side*.17,.037,-2.49],v);},[3,2]);
    }
    // A visible inner chamber, sleeping quilt, seams and a warm hanging light give depth to the entrance.
    patch(g,innerWarm,13,21,(u,v)=>{
      const f=2*u-1;
      return [1.21*f,.11+v*(1.32*Math.sqrt(Math.max(0,1-f*f))),-.96-.061*Math.sin(Math.PI*u)*Math.sin(Math.PI*v)];
    });
    patch(g,skirt,10,20,(u,v)=>[(u*2-1)*(1.26+.10*Math.sin(Math.PI*v)),.058,-1.52+2.67*v],[5,5]);
    for(const s of [-1,1])patch(g,M.base,7,12,(u,v)=>[s*(1.26+.10*Math.sin(Math.PI*u)),.057+.13*v,-1.52+2.67*u],[4,1]);
    const mat=rounded(g,M.matRoll,[-.38,.124,-.19],[.36,.059,1.02]);mat.rotation.y=.06;
    for(let i=0;i<9;i++){
      const z=-.72+i*.164,rad=Math.sqrt(Math.max(.35,1-((z+.12)/1.13)**2));
      rounded(g,i%3===1?M.packSide:M.pack,[-.38,.18,z],[.336*rad,.118*rad,.136]);
    }
    rounded(g,M.lining,[-.38,.181,-1.00],[.259,.085,.144]);
    cord(g,M.web,[[.12,1.61,.70],[.13,1.26,.69]],.006);
    pole(g,M.iron,[.13,1.245,.69],[.13,1.267,.69],.055,.032);
    rounded(g,lampCore,[.13,1.201,.69],[.045,.056,.045]);
  });
}
export function chair(parent){
  return instance(parent,'chair',g=>{
    const canvas=M.canvas,w=.302,stitch=textile(0xaca48b,false);
    const seat=(u,v)=>{
      const x=2*u-1,belly=1-x*x,fold=Math.sin(28*u+12*v)*.004*belly*Math.sin(v*Math.PI);
      return [x*(w+.012*v),.483-.057*belly-.038*Math.sin(v*Math.PI)*belly+.014*v+fold,.269-.475*v];
    };
    const back=(u,v)=>{
      const x=2*u-1,belly=1-x*x,fold=.008*Math.sin(25*u-8*v)*Math.sin(v*Math.PI)*belly;
      return [x*(w+.015*(1-v)),.493+.462*v-.056*belly*(1-v)-.012*belly*v,-.206-.10*v-.050*belly*Math.sin(v*Math.PI)+fold];
    };
    for(const side of [-1,1]){
      pole(g,ply,[side*.324,.035,-.338],[side*.324,.633,.261],.021,.020,12);
      pole(g,ply,[side*.323,.033,.337],[side*.323,.971,-.304],.022,.019,12);
      // Flat, rounded hardwood armrests with tapered ends.
      const arm=rounded(g,ply,[side*.336,.633,.010],[.034,.021,.302]);
      arm.rotation.x=.035;
      for(const z of [-.335,.335])rounded(g,M.rubber,[side*.323,.026,z],[.025,.025,.029]);
      for(const [y,z] of [[.343,-.027],[.607,.237],[.631,-.077]]){
        pole(g,M.iron,[side*.343,y,z],[side*.352,y,z],.017,.017,14);
        pole(g,M.brass,[side*.350,y,z],[side*.355,y,z],.009,.012,14);
      }
      pole(g,M.iron,[side*.319,.343,-.027],[side*.321,.594,.231],.010,.009);
    }
    for(const [y,z] of [[.473,.253],[.480,-.203],[.928,-.294],[.226,-.145]])pole(g,ply,[-.326,y,z],[.326,y,z],.018);
    patch(g,canvas,19,25,seat,[4,3]);patch(g,canvas,19,25,back,[4,3]);
    for(const surface of [seat,back]){
      for(const f of [0,1]){
        const inward=f===0?1:-1;
        patch(g,M.lining,18,4,(u,v)=>{const p=surface(f+inward*.038*u,v);p[1]+=.0025;p[2]+=.0025;return p;},[1,3]);
        for(const offset of [.010,.029]){
          sampledPath(g,stitch,16,t=>{const p=surface(f+inward*offset,t);p[1]+=.004;p[2]+=.004;return p;},.0013);
        }
      }
    }
    sampledPath(g,M.lining,24,u=>seat(u,0),.010);
    sampledPath(g,M.lining,24,u=>back(u,1),.012);
    // Rear organizer sags under its own weight between two stitched sides.
    patch(g,canvas,13,17,(u,v)=>{const p=back(.16+.68*u,.17+.29*v);p[2]-=.015+.047*v*Math.sin(Math.PI*u);return p;},[2,2]);
  });
}
export function lamp(parent){
  return instance(parent,'lantern',g=>{
    const enamel=M.lampGreen,metal=M.brass;
    shell(g,enamel,[[.008,.098,.098],[.015,.117,.117],[.025,.121,.121],[.049,.119,.119],[.065,.108,.108],[.086,.098,.098],[.102,.078,.078]]);
    for(const [y,r] of [[.021,.120],[.056,.112],[.106,.085],[.313,.097],[.333,.102]]){
      const hoop=add(g,new T.TorusGeometry(r,.0032,6,44),y<.07?enamel:metal);hoop.rotation.x=Math.PI/2;hoop.position.y=y;
    }
    shell(g,metal,[[.091,.069,.069],[.100,.086,.086],[.111,.086,.086],[.121,.067,.067],[.134,.055,.055]],{sides:36});
    const glass=new T.MeshPhysicalMaterial({color:0xe2d4b1,metalness:.04,roughness:.16,transparent:true,opacity:.27,side:T.DoubleSide,depthWrite:false,clearcoat:1});
    shell(g,glass,[[.117,.055,.055],[.131,.065,.065],[.161,.078,.078],[.194,.082,.082],[.238,.079,.079],[.292,.064,.064],[.314,.061,.061]],{sides:48});
    pole(g,metal,[0,.108,0],[0,.150,0],.040,.029);
    shell(g,lampCore,[[.144,.026,.026],[.151,.034,.034],[.177,.035,.035],[.233,.027,.027],[.250,.020,.020],[.255,.008,.008]]);
    for(let i=0;i<8;i++){
      const a=TAU*i/8;
      pole(g,metal,[.034*Math.sin(a),.147,.034*Math.cos(a)],[.028*Math.sin(a),.239,.028*Math.cos(a)],.0027);
    }
    shell(g,enamel,[[.298,.057,.057],[.307,.081,.081],[.314,.100,.100],[.326,.107,.107],[.335,.103,.103],[.344,.079,.079],[.353,.062,.062],[.370,.060,.060],[.381,.049,.049],[.388,.025,.025],[.389,.002,.002]]);
    for(let i=0;i<7;i++){
      const a=TAU*i/7;
      const vent=rounded(g,M.rubber,[.060*Math.sin(a),.36,.060*Math.cos(a)],[.012,.004,.003]);vent.rotation.y=a;
    }
    for(const s of [-1,1]){
      cord(g,enamel,[[s*.084,.064,0],[s*.105,.104,0],[s*.104,.251,0],[s*.094,.296,0],[s*.057,.319,0]],.011);
      const p=s*.095;pole(g,metal,[p,.311,-.009],[p,.311,.011],.013);
      cord(g,M.iron,[[s*.066,.117,.022],[s*.053,.161,.060],[-s*.038,.261,.066],[-s*.071,.309,.016]],.0034);
    }
    cord(g,M.iron,[[-.094,.31,0],[-.110,.405,.009],[-.076,.486,.02],[-.025,.519,.026],[.035,.517,.025],[.089,.477,.018],[.111,.404,.009],[.094,.31,0]],.0046);
    pole(g,M.iron,[0,.070,.094],[0,.070,.116],.013,.012);
    pole(g,metal,[0,.070,.112],[0,.070,.126],.018,.017,12);
  });
}
