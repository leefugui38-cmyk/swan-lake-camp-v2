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
    const model=new T.Group();build(model);batch(model);propCache.set(key,model);
  }
  const o=propCache.get(key).clone(true);parent.add(o);return o;
}
function trim(m,c=.82) {
  const a=m.clone();a.color.multiplyScalar(c);return a;
}
export function tent(parent,colour=M.amber){
  const tint=colour?.color?.getHex()??M.amber.color.getHex();
  return instance(parent,'tent-'+tint,g=>{
    const fly=textile(tint);fly.color.lerp(new T.Color(0xaa9978),.23);
    const panelM=trim(fly,.90), edge=trim(fly,.67);
    const w=1.48,h=1.74,depth=1.40;
    // A catenary ridge and convex shoulders profile the tensioned flysheet.
    function outline(side,u,v){
      const az=u*Math.PI/2,pressure=Math.sin(Math.PI*v);
      const xx=w*Math.sin(az)*(.99+.015*pressure);
      const droop=.10*pressure*Math.pow(1-u,1.2);
      const fold=.018*Math.sin(v*9*Math.PI+u*3)*Math.sin(az*2)**2*pressure;
      return [side*(xx+.038*Math.sin(az*2)*pressure+fold),.105+h*Math.cos(az)**1.42-droop+fold,depth*(2*v-1)];
    }
    for(const side of [-1,1]){
      patch(g,fly,30,24,(u,v)=>outline(side,u,v),[7,7]);
      patch(g,edge,2,32,(v,t)=>{const p=outline(side,1,v);return [p[0],.028+t*.078,p[2]];},[7,1]);
      for(const k of [0,.34,.67,1]){
        const line=[];for(let j=0;j<=22;j++){let p=outline(side,j/22,k);p[0]+=side*.003;p[1]+=.003;line.push(p);}
        cord(g,k===0||k===1?M.base:panelM,line,k===0||k===1?.010:.0045);
      }
      const hem=[];for(let j=0;j<=24;j++)hem.push(outline(side,.984,j/24));cord(g,M.tape,hem,.006);
      for(const end of [-1,1]){
        const anchor=outline(side,.68,end===1?.90:.1),peg=[side*(w+.61),.065,end*(depth+.54)];
        cord(g,M.wire,[anchor,[(anchor[0]+peg[0])/2,(anchor[1]+peg[1])/2-.02,(anchor[2]+peg[2])/2],peg],.0055);
        pole(g,M.aluminum,[peg[0]+side*.029,.018,peg[2]],[peg[0]-side*.026,.14,peg[2]+.016],.011);
      }
      // Partially rolled-back doors expose the mesh inner and a groundsheet.
      patch(g,panelM,17,19,(u,v)=>{
        const out=outline(side,v,1),rollX=side*w*.68*v**.71;
        return [out[0]*(1-u)+rollX*u,out[1]+u*.025*Math.sin(2*Math.PI*v),depth+.007+.026*Math.sin(Math.PI*u)*Math.sin(Math.PI*v)];
      },[4,3]);
      const door=[];for(let i=0;i<=19;i++){let v=i/19,p=outline(side,v,1);door.push([side*w*.68*v**.71,p[1]+.025*Math.sin(2*Math.PI*v),depth+.014]);}
      cord(g,M.tape,door,.007);
      const back=patch(g,M.inner,16,18,(u,v)=>{const p=outline(side,u,0);return [p[0]*.95,.08+v*(p[1]-.08)*.96,-depth+.06];},[5,5]);
      // A bathtub floor follows the interior perimeter.
      cuboid(g,M.base,[side*(w-.072),.106,.02],[.035,.123,depth*1.91]);
    }
    cuboid(g,M.base,[0,.042,-.015],[w*1.93,.07,depth*1.95]);
    const pad=rounded(g,M.matRoll,[-.46,.121,.03],[.35,.066,.98]);pad.rotation.y=.023;
    const quilt=rounded(g,M.packSide,[-.46,.224,-.20],[.32,.105,.76]);quilt.rotation.y=-.032;
    for(let i=0;i<6;i++){
      const z=-.66+i*.19,hw=.28*Math.sqrt(Math.max(0,1-((z+.2)/.76)**2));
      cord(g,M.pack,[[-.46-hw,.224,z],[-.46,.309,z+.021],[-.46+hw,.224,z]],.0035);
    }
    const ridge=[];for(let j=0;j<=26;j++){let p=outline(1,0,j/26);ridge.push([0,p[1]+.006,p[2]]);}cord(g,edge,ridge,.014);
    pole(g,M.aluminum,[0,.045,depth-.10],[0,h+.11,depth-.10],.015,.012);
    for(const s of [-1,1]){
      cord(g,M.wire,[[0,h+.10,s*depth],[0,.76,s*(depth+.70)],[0,.056,s*(depth+1.20)]],.0055);
      pole(g,M.aluminum,[0,.015,s*(depth+1.2)],[.024,.13,s*(depth+1.23)],.010);
    }
  });
}
export function chair(parent){
  return instance(parent,'chair',g=>{
    const canvas=M.canvas,rail=M.wood,w=.309;
    for(const s of [-1,1]){
      pole(g,rail,[s*.324,.038,-.335],[s*.324,.638,.256],.024,.024);
      pole(g,rail,[s*.321,.034,.335],[s*.321,.994,-.30],.025,.023);
      pole(g,rail,[s*.336,.650,-.252],[s*.336,.640,.278],.031,.032);
      pole(g,M.iron,[s*.364,.346,-.010],[s*.377,.346,-.010],.021,.021);
      for(const z of [-.335,.335])rounded(g,M.rubber,[s*.323,.027,z],[.028,.025,.030]);
      pole(g,M.iron,[s*.320,.335,-.003],[s*.320,.627,.251],.010);
    }
    pole(g,rail,[-.322,.472,.234],[.322,.472,.234],.018);
    pole(g,rail,[-.32,.926,-.270],[.32,.926,-.27],.020);
    const seat=(u,v)=>[(2*u-1)*w,.473-.041*Math.sin(Math.PI*u)-.016*Math.sin(Math.PI*v),.255-.439*v];
    const back=(u,v)=>[(2*u-1)*w,.432+.503*v-.024*Math.sin(Math.PI*u),-.186-.105*v-.038*Math.sin(Math.PI*u)*Math.sin(Math.PI*v)];
    patch(g,canvas,12,12,seat,[3,3]);patch(g,canvas,12,12,back,[3,3]);
    for(const f of [.025,.975]){
      const a=[],b=[];for(let j=0;j<=15;j++){a.push(seat(f,j/15));b.push(back(f,j/15));}cord(g,M.hem,[...a,...b],.0031);
    }
  });
}
export function lamp(parent){
  return instance(parent,'lantern',g=>{
    shell(g,M.lampGreen,[[.013,.105,.105],[.023,.127,.127],[.049,.125,.125],[.066,.106,.106],[.103,.094,.094],[.111,.079,.079]]);
    shell(g,M.brass,[[.101,.081,.081],[.111,.096,.096],[.125,.089,.089]],{sides:28});
    shell(g,M.bulb,[[.12,.062,.062],[.139,.077,.077],[.185,.078,.078],[.242,.071,.071],[.293,.066,.066],[.315,.058,.058]],{sides:32});
    shell(g,M.lampGreen,[[.300,.063,.063],[.309,.084,.084],[.32,.109,.109],[.332,.111,.111],[.342,.081,.081],[.368,.064,.064],[.381,.059,.059],[.386,.038,.038]]);
    for(let i=0;i<3;i++){
      const a=i*TAU/3+.35;
      cord(g,M.iron,[[.091*Math.sin(a),.095,.091*Math.cos(a)],[.086*Math.sin(a),.144,.086*Math.cos(a)],[.073*Math.sin(a),.31,.073*Math.cos(a)]],.0047);
    }
    cord(g,M.iron,[[-.096,.327,0],[-.109,.438,0],[-.060,.505,0],[0,.518,0],[.071,.496,0],[.105,.421,0],[.097,.327,0]],.0052);
    pole(g,M.brass,[0,.065,.100],[0,.066,.120],.014,.019);
  });
}
