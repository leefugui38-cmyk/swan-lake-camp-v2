// Field furniture and tea service. All dimensions in metres, Y up, -Z forward.
import * as T from 'three';

const V = a => new T.Vector3(...a);
const UP = V([0,1,0]), HALF = Math.PI / 2;
const iron=0x374039, brass=0xdeac64, bronze=0x9e613b, rubber=0x252924;
const bone=0xffefcd, green=0x245451, rust=0xbc6039, walnut=0x915335;

// Tileable, deterministic grain and woven canvas, including for the offline build.
function texture(wood){
  const n=256, bytes=new Uint8Array(n*n*4);
  let seed=913;
  for(let y=0;y<n;y++) for(let x=0;x<n;x++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const rand=seed/4294967296-.5, u=x*Math.PI/128, v=y*Math.PI/128;
    const phase=v*13 + .97*Math.sin(u+Math.sin(v*3))+.38*Math.sin(u*2-v*5);
    const value=wood?
      234+8*Math.sin(phase)+5*Math.sin(phase*3+Math.sin(u))+rand*13-17*Math.pow(.5+.5*Math.cos(phase*2),11):
      237+rand*17+5*Math.sin(u*64)+5*Math.cos(v*64)-(x%32<2||y%32<2?11:0);
    const i=(y*n+x)*4;
    bytes[i]=bytes[i+1]=bytes[i+2]=Math.min(255,value);
    bytes[i+3]=255;
  }
  const t=new T.DataTexture(bytes,n,n);
  t.wrapS=t.wrapT=T.RepeatWrapping;
  t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;
  t.colorSpace=T.SRGBColorSpace;t.generateMipmaps=true;t.needsUpdate=true;
  return t;
}
const surface=(roughness,metalness=0,options={})=>
  new T.MeshStandardMaterial({vertexColors:true,roughness,metalness,...options});
const matte=surface(.81), metal=surface(.34,.52), glaze=surface(.24,.1);
const oak=surface(.56,0,{map:texture(true)});
const cloth=surface(.91,0,{map:texture(false),side:T.DoubleSide});
const light=surface(.48,0,{emissive:0xffac50,emissiveIntensity:1.25});

function grid(nx,ny,point,repeat=[1,1]){
  const p=[],uv=[],idx=[];
  for(let j=0;j<=ny;j++) for(let i=0;i<=nx;i++){
    p.push(...point(i/nx,j/ny));uv.push(i/nx*repeat[0],j/ny*repeat[1]);
    const a=i+j*(nx+1);
    if(i<nx&&j<ny) idx.push(a,a+1,a+nx+2,a,a+nx+2,a+nx+1);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(idx);g.computeVertexNormals();return g;
}

// Four bevel rings and flat caps retain the glints along board edges.
function board([w,h,d],r,grain){
  const b=Math.min(r*.59,h*.36),x=w*.5-r,z=d*.5-r;
  const p=[],idx=[],uv=[];
  for(const [y,radius] of [[-h*.5,r-b],[-h*.5+b,r],[h*.5-b,r],[h*.5,r-b]]){
    for(let i=0;i<16;i++){
      const j=i>>2,a=(j+(i%4)/3)*HALF;
      const X=(j<2?x:-x)+Math.sin(a)*radius,Z=(j===0||j===3?z:-z)+Math.cos(a)*radius;
      p.push(X,y,Z);
      uv.push((w>d?X:Z)*1.74,(w>d?Z:X)*5.8+y*4+grain);
      const k=p.length/3-1,l=i===15?k-15:k+1;
      if(k<48) idx.push(k,l,l+16,k,l+16,k+16);
      if(i>0&&i<15){if(k<16)idx.push(0,l,k);if(k>=48)idx.push(48,k,l);}
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(idx);g.computeVertexNormals();return g;
}

// Combine all fixed parts with the same finish into a single indexed mesh.
function model(name){
  const parts=new Map();
  function add(m,c,g,pos=[0,0,0],rot){
    if(rot){if(rot.isQuaternion)g.applyQuaternion(rot);else g.rotateY(rot);}
    g.translate(...pos);
    let part=parts.get(m);
    if(!part) parts.set(m,part={p:[],n:[],uv:[],rgb:[],idx:[]});
    const a=g.attributes,base=part.p.length/3,col=new T.Color(c);
    part.p.push(...a.position.array);part.n.push(...a.normal.array);
    if(m.map)part.uv.push(...a.uv.array);
    for(let i=0;i<a.position.count;i++)part.rgb.push(col.r,col.g,col.b);
    for(const i of g.index.array)part.idx.push(i+base);
    g.dispose();
  }
  function bar(m,c,a,b,r,end=r,n=10){
    const dir=V(b).sub(V(a)),q=new T.Quaternion().setFromUnitVectors(UP,dir.clone().normalize());
    add(m,c,new T.CylinderGeometry(end,r,dir.length(),n),V(a).addScaledVector(dir,.5).toArray(),q);
  }
  function tube(m,c,points,r,n=7,steps=3){
    const path=new T.CatmullRomCurve3(points.map(V));
    add(m,c,new T.TubeGeometry(path,(points.length-1)*steps,r,n,false));
  }
  function slab(m,c,pos,size,r=.005,rot=0){
    const g=r?board(size,r,pos[0]*7+pos[2]*4):new T.BoxGeometry(...size);
    add(m,c,g,pos,rot);
  }
  function turn(m,c,pos,profile,n=32){
    add(m,c,new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),n),pos);
  }
  function bead(m,c,pos,[x,y,z],n=12){
    add(m,c,new T.SphereGeometry(1,n,8).scale(x,y,z),pos);
  }
  function ring(m,c,pos,r,width,n=32){
    add(m,c,new T.TorusGeometry(r,width,6,n).rotateX(HALF),pos);
  }
  function finish(){
    const group=new T.Group();group.name=name;
    for(const [m,a] of parts){
      const g=new T.BufferGeometry();
      for(const [attr,data] of [['position',a.p],['normal',a.n],['uv',a.uv],['color',a.rgb]]){
        if(data.length)g.setAttribute(attr,new T.Float32BufferAttribute(data,attr==='uv'?2:3));
      }
      g.setIndex(a.idx);
      const mesh=new T.Mesh(g,m);
      mesh.castShadow=m!==light;mesh.receiveShadow=true;
      group.add(mesh);
    }
    return group;
  }
  return {add,bar,tube,slab,turn,bead,ring,finish};
}

export function chair(guest=false){
  const {add,bar,tube,slab,finish}=model(guest?'Amber field chair':'Sage field chair');
  const canvas=guest?0xd99a50:0x839475,hem=guest?0xa05b36:0x495e4d;
  const frame=guest?0x59504a:iron;
  // Cross braces, hinge bolts, and elongated rubber shoes.
  for(const side of [-1,1]){
    for(const s of [-1,1]){
      const x=s*.26,z=side*.22;
      bar(metal,frame,[x,.019,z+s*.012],[-x,.42,z+s*.012],.012);
      slab(matte,rubber,[x,.014,z],[.046,.028,.064],.008);
      bar(metal,bronze,[x,.024,z-.022],[x,.024,z+.022],.014);
      bar(metal,frame,[s*.254,.419,z],[s*.281,.419,z],.023);
      bar(metal,brass,[s*.281,.419,z],[s*.285,.419,z],.008);
    }
    bar(metal,bronze,[0,.219,side*.187],[0,.219,side*.248],.022);
    bar(metal,brass,[0,.219,side*.247],[0,.219,side*.253],.010);
    const x=side*.268;
    bar(metal,frame,[x,.030,-.222],[x,.030,.222],.011);
    bar(metal,frame,[x,.429,-.232],[x,.429,.228],.014);
    bar(metal,frame,[x,.411,-.207],[x,.608,-.17],.011);
    bar(metal,frame,[x,.407,.202],[x,.885,.287],.013);
    bar(metal,frame,[x,.594,-.192],[x,.594,.236],.009);
    slab(oak,0xcd8a52,[x,.612,.020],[.059,.024,.462],.016);
    for(const z of [-.171,.214]){
      bar(metal,brass,[x,.623,z],[x,.625,z],.005);
      bar(metal,bronze,[x,.584,z],[x,.603,z],.015);
    }
    bar(matte,rubber,[x,.873,.285],[x,.895,.289],.015);
  }

  // Sling panels sag between their rails. Raised hems and bindings follow the fabric.
  const seat=(u,v)=>[(u-.5)*.54,.430+.013*(2*u-1)**2+.004*Math.cos(v*Math.PI)**2-.008*T.MathUtils.smoothstep(v,.838,1),.225-.45*v];
  const back=(u,v)=>[(u-.5)*.54,.635+v*.246-.009*Math.sin(Math.PI*u),
    .243+.045*v+.030*Math.sin(Math.PI*u)*(.7+.3*Math.sin(Math.PI*v))];
  for(const panel of [seat,back]){
    add(cloth,canvas,grid(18,8,panel,[3,2]));
    for(const s of [0,1]){
      const pt=(u,v)=>{const p=panel(u,v);p[panel===back?2:1]+=.002;return p;};
      tube(matte,hem,Array.from({length:11},(_,i)=>panel(i/10,s)),.005,7,1);
      tube(matte,0xddc398,Array.from({length:11},(_,i)=>pt(i/10,s ? .952 : .048)),.001,5,1);
      tube(matte,hem,[panel(s,0),panel(s,.5),panel(s,1)],.015,9);
      const u=s ? .968 : .032;
      tube(matte,hem,[panel(u,0),panel(u,.5),panel(u,1)],.003);
    }
  }
  // Reinforced rear carry loop and stitched leather mountain patch.
  for(const sign of [-1,1]){
    const x=sign*.165
    for(const dx of [-.068,.068])bar(metal,bronze,[x+dx,.855,.29],[x+dx,.855,.385],.009)
    bar(oak,walnut,[x-.068,.855,.385],[x+.068,.855,.385],.012)
    for(const dx of [-.063,.063])bar(metal,brass,[x+dx-.004,.855,.385],[x+dx+.004,.855,.385],.013)
  }
  const patch=(u,v,offset=.0016)=>{
    const [x,y,z]=back(u,v);
    return [x,y,z+offset];
  };
  add(matte,0x855133,grid(8,3,(u,v)=>patch(.40+.20*u,.465+.20*v)));
  for(const s of [-1,1]){
    add(matte,hem,grid(3,2,(u,v)=>patch(.5+s*.160+(u-.5)*.058,.825+v*.140,.003)));
    tube(matte,bone,[[.069,.52],[.026,.62],[-.009,.52]].map(([u,v])=>patch(.5+s*u,v,.003)),.002,5,1);
  }
  return finish();
}

export function table(){
  const {add,bar,tube,slab,turn,bead,ring,finish}=model('Folding tea table');
  // Collapsible leg frames and hinged stays.
  for(const s of [-1,1]){
    slab(metal,iron,[0,.658,s*.325],[1.05,.044,.030],.007);
    slab(metal,iron,[s*.505,.658,0],[.04,.044,.622],.007);
    bar(metal,iron,[s*.447,.143,-.256],[s*.447,.143,.256],.011);
    for(const t of [-1,1]){
      const z=.256*t;
      bar(metal,iron,[s*.456,.014,z],[s*.406,.641,z],.015);
      bar(metal,bronze,[s*.438,.233,z],[s*.436,.268,z],.017);
      bar(metal,rubber,[s*.456,0,z],[s*.456,.041,z],.020,.018);
      bar(metal,bronze,[s*.406,.626,z-.024],[s*.406,.626,z+.024],.028);
      bar(metal,brass,[s*.428,.367,z],[s*.199,.638,z],.006);
      bar(metal,iron,[s*.317,.499,z-.011],[s*.317,.499,z+.011],.013);
      bar(metal,brass,[s*.500,.673,t*.318],[s*.500,.681,t*.318],.007);
      slab(metal,bronze,[s*.409,.651,t*.325],[.061,.043,.034],.005);
      bar(metal,brass,[s*.409,.652,t*.34],[s*.409,.652,t*.344],.009);
    }
  }
  for(const x of [-.23,.23]){
   for(const dx of [-.073,.073])bar(metal,bronze,[x+dx,.64,.323],[x+dx,.64,.43],.01)
   bar(oak,walnut,[x-.073,.64,.43],[x+.073,.64,.43],.012)
  }
  const teak=[0xd69658,0xe0a76b,0xd79861,0xca8852];
  for(let j=0;j<8;j++){
    const z=(j-3.5)*.077;
    slab(oak,teak[j%4],[-.18,.6635,z],[.616,.032,.074],.005);
    for(const x of [-.472,.112]) bar(metal,bronze,[x,.678,z],[x,.6805,z],.0035);
  }
  // Recessed olive insert. Its trivet and the walnut tray sit flush beneath the props.
  slab(metal,0x5b6857,[.31,.658,0],[.356,.04,.614],.009);
  for(const x of [.168,.432]){
    for(let i=0;i<6;i++)slab(metal,rubber,[x,.678,i*.022+.137],[.045,.001,.008],.003);
  }
  const hot=[.30,.679,0];
  bar(metal,rubber,[.30,.676,0],hot,.119,.119,44);
  for(const r of [.076,.113])ring(metal,bronze,hot,r,.0016,44);
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4;
    slab(metal,iron,[.3+Math.sin(a)*.081,.679,Math.cos(a)*.081],[.011,.002,.084],.003,a);
  }
  for(let i=0;i<10;i++)slab(oak,i%2?walnut:0x784c33,[-.0925,.679,.030+i*.022],[.429,.002,.021],.001);
  for(const s of [-1,1]){
    slab(oak,walnut,[-.0925,.684,.129+s*.114],[.452,.008,.010],.003);
    slab(oak,walnut,[-.0925+s*.220,.688,.129],[.011,.016,.224],.003);
    tube(metal,brass,[[-.154,.685,.129+s*.114],[-.149,.688,.129+s*.114],[-.035,.688,.129+s*.114],[-.030,.685,.129+s*.114]],.0024);
    ring(metal,brass,[-.09+s*.11,.680,.11-s*.038],.061,.0012);
  }

  // Small glazed plate, three scored buns, sesame, and a sprig of fresh leaves.
  const plate=[-.261,.68,-.145];
  turn(glaze,bone,plate,[[0,0],[.068,0],[.078,.004],[.11,.017],[.114,.021],[.111,.024],[.079,.011],[0,.010]],40);
  ring(glaze,green,[-.261,.702,-.145],.110,.002,40);
  for(const [x,z] of [[-.307,-.128],[-.220,-.123],[-.259,-.193]]){
    const buns=[[0,0],[.03,0],[.036,.006],[.039,.017],[.036,.026],[.030,.031],[.021,.034],[0,.035]];
    turn(matte,0xe7a04d,[x,.692,z],buns,20);
    for(const s of [-1,0,1]){
      const p=x+s*.011;
      tube(matte,0xb96930,[[p-.009,.721,z-.020],[p,.727-Math.abs(s)*.001,z],[p+.009,.721,z+.020]],.0016,5,4);
    }
    for(let i=0;i<6;i++)bead(matte,bone,[x+.012*Math.sin(i*2.3),.727,z+.012*Math.cos(i*2.3)],[.001,.0009,.002],5);
  }
  tube(matte,0x6c7431,[[-.431,.683,-.216],[-.397,.686,-.149],[-.386,.683,-.062]],.0017);
  for(let i=0;i<5;i++){
    const angle=(i%2?-1:1)*(.72+i*.1);
    const geo=new T.SphereGeometry(1,9,4).scale(.012,.0028,.035);
    geo.rotateX(-.15);geo.rotateY(angle);
    const x=-.406+i*.005+.03*Math.sin(angle),z=-.20+.028*i+.03*Math.cos(angle);
    // A short stem connects each blade to the central branch.
    bar(matte,0x6c7431,[x,.685,z],[x-.03*Math.sin(angle),.684,z-.03*Math.cos(angle)],.001);
    // Keep the leaves clear of the wood as they curl up from the stem.
    add(matte,i%2?0x7a923b:0x506d34,geo,[x,.688,z]);
  }
  turn(glaze,green,[-.065,.68,-.197],[[0,0],[.043,0],[.049,.006],[.049,.087],[.045,.095],[0,.095]]);
  turn(metal,brass,[-.065,.68,-.197],[[.049,.080],[.051,.082],[.051,.094],[.045,.099],[0,.099]]);
  ring(metal,brass,[-.065,.694,-.197],.049,.0013);
  ring(metal,brass,[-.065,.753,-.197],.049,.0008);
  for(const s of [-1,1]){
    bead(metal,brass,[-.065,.733,-.197+s*.049],[.004,.004,.001]);
    for(const d of [-1,1])tube(metal,brass,[[.022,.714],[.009,.727],[-.004,.714]].map(
      ([x,y])=>[d*x-.065,y,-.197+s*Math.sqrt(.0493**2-x*x)]),.0012,6);
  }
  bead(matte,walnut,[-.065,.783,-.197],[.016,.008,.016]);
  bar(metal,brass,[-.122,.686,-.057],[.033,.686,-.092],.0031);
  bead(metal,brass,[-.121,.688,-.056],[.023,.005,.014]);
  return finish();
}

export function kettle(){
  const {add,bar,tube,turn,ring,bead,finish}=model('Enamel kettle');
  const origin=[0,0,0];
  turn(metal,bronze,origin,[[0,0],[.074,0],[.084,.002],[.089,.009],[.091,.018]],40);
  turn(glaze,green,origin,[[.086,.007],[.093,.017],[.098,.035],[.098,.071],[.095,.096],
    [.088,.113],[.076,.128],[.062,.134],[.059,.138],[.059,.144],[0,.144]],40);
  ring(metal,brass,[0,.018,0],.093,.0021,40);
  ring(glaze,bone,[0,.098,0],.094,.0017,40);
  ring(glaze,bone,[0,.103,0],.0923,.0009,40);
  turn(metal,brass,origin,[[.057,.139],[.064,.142],[.064,.147],[.059,.148],[0,.148]]);
  turn(glaze,green,origin,[[.060,.148],[.057,.152],[.045,.157],[.025,.161],[0,.162]]);
  bar(metal,brass,[0,.161,0],[0,.17,0],.012,.009);
  turn(matte,walnut,origin,[[.009,.165],[.017,.169],[.018,.174],[.014,.18],[0,.181]],20);
  bar(metal,rubber,[.039,.157,0],[.039,.159,0],.003);
  for(const s of [-1,1]){
    bar(metal,bronze,[s*.068,.125,0],[s*.070,.148,0],.011,.008);
    bar(metal,brass,[s*.070,.145,-.013],[s*.070,.145,.013],.008);
    tube(metal,iron,[[s*.070,.145,0],[s*.082,.179,0],[s*.081,.209,0],
      [s*.066,.238,0],[s*.055,.248,0],[s*.035,.249,0]],.0049,10);
    bar(metal,brass,[s*.055,.249,0],[s*.062,.249,0],.011,.010,14);
    // Inlaid sun above a pair of ridgelines, visible on either side.
    bead(metal,brass,[.001,.077,s*.098],[.006,.006,.0015]);
    for(const d of [-1,1]){
      const path=[[-.031,.052],[-.012,.069],[.005,.052]].map(([x,y])=>[d*x,y,s*Math.sqrt(.0984**2-x*x)]);
      tube(metal,brass,path,.0015,6,3);
    }
  }
  bar(oak,0xb67644,[-.056,.249,0],[.056,.249,0],.012,.012,16);

  // Sweep a tapering swan neck with an open, rolled lip. The last section defines
  // the pour origin, so the stream tracks the rim under arbitrary rotations.
  const spout=V([-.176,.153,0]);
  const spine=new T.CubicBezierCurve3(V([-.077,.048,0]),V([-.147,.058,0]),V([-.133,.123,0]),spout);
  function neck(u,v,r){
    const a=u*4*HALF,t=spine.getTangent(v),p=spine.getPoint(v);
    return [p.x+r*t.y*Math.cos(a),p.y-r*t.x*Math.cos(a),-r*Math.sin(a)];
  }
  add(glaze,green,grid(20,16,(u,v)=>neck(u,v,.010+.022*(1-v)**1.8)));
  add(metal,brass,grid(20,4,(u,v)=>neck(u,.933+.067*v,.011+.001*v)));
  const t=spine.getTangent(1),q=new T.Quaternion().setFromUnitVectors(UP,t);
  add(metal,brass,new T.TorusGeometry(.010,.002,7,24).rotateX(HALF),spout.toArray(),q);
  add(matte,0x171b18,new T.CircleGeometry(.009,20).rotateX(-HALF),spout.toArray(),q);
  const g=finish();
  g.userData.spout=spout;
  g.userData.grip=V([0,.249,0]);
  return g;
}

export function cup(guest=false){
  const {turn,ring,tube,bead,finish}=model(guest?'Amber cup':'Jade cup');
  const c=guest?rust:green;
  turn(glaze,bone,[0,0,0],[[0,.001],[.033,0],[.039,.002],[.041,.007],[.044,.021],
    [.047,.075],[.047,.079],[.044,.079],[.041,.021],[.038,.011],[.031,.008],[0,.008]]);
  turn(glaze,c,[0,0,0],[[.038,.001],[.042,.006],[.0435,.015],[.044,.018],[.042,.018]]);
  ring(glaze,c,[0,.0795,0],.046,.0025);
  ring(glaze,c,[0,.071,0],.047,.001);
  // Opposed stainless loops let two people share the weight before letting go.
  for(const s of [-1,1]){
    tube(glaze,c,[[s*.04545,.062,0],[s*.0525,.063,0],[s*.058,.088,0],[s*.065,.118,0],[s*.086,.122,0],[s*.091,.119,0],[s*.092,.104,0]],.006,10)
    tube(glaze,c,[[s*.0424,.013,0],[s*.073,.0065,0],[s*.086,.0065,0],[s*.091,.009,0],[s*.092,.018,0]],.006,10)
    tube(glaze,c,[[s*.092,.017,0],[s*.092,.0585,0],[s*.092,.106,0]],.006,12)
  }
  for(const s of [-1,1]){
    bead(glaze,c,[0,.051,s*.0458],[.005,.005,.001]);
    for(const d of [-1,1])tube(glaze,c,[[d*.019,.034,s*.0414],[d*.008,.045,s*.0452],[-d*.004,.034,s*.045]],.0015,6,3);
  }
  const g=finish();
  // A shallow raised meniscus catches the sky around the darker amber centre.
  const profile=[[1,.035,0x73320e],[.973,.007,0xc88b3a],[.923,0,0xb55c17],[.795,0,0x873407],[0,0,0x5f2406]];
  const tea=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),32);
  const colors=[];
  for(let i=0;i<=32;i++)for(const [, , color] of profile)colors.push(...new T.Color(color).toArray());
  tea.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const liquid=new T.Mesh(tea,surface(.13,.07,{emissive:0x1b0701}));
  liquid.material.side=T.DoubleSide;liquid.name='Tea';liquid.receiveShadow=true;g.add(liquid);
  g.userData.fill=f=>{
    const k=T.MathUtils.clamp(f,0,1);
    liquid.visible=k>0;
    liquid.position.y=.011+.060*k;
    liquid.scale.setScalar(.0408+.0032*k);
  };
  g.userData.fill(0);
  return g;
}

export function lantern(){
  const {turn,bead,tube,ring,bar,finish}=model('Brass camp lantern');
  const p=[0,0,0];
  turn(glaze,0x3f5145,p,[[0,0],[.056,0],[.064,.004],[.064,.011],[.059,.016],[.054,.038],[.046,.046],[0,.046]]);
  ring(metal,brass,[0,.011,0],.062,.0028);
  turn(metal,bronze,p,[[.042,.044],[.049,.048],[.048,.053],[.037,.058],[0,.058]]);
  bar(metal,bronze,[0,.027,0],[0,.027,.064],.011,.008);
  bar(metal,brass,[0,.027,.061],[0,.027,.069],.011);
  turn(light,0xffe4a9,p,[[.033,.055],[.040,.068],[.043,.083],[.033,.143],[.031,.161],[0,.161]]);
  for(const s of [-1,1]){
    tube(metal,iron,[[s*.045,.025,0],[s*.063,.049,0],[s*.063,.142,0],[s*.051,.169,0],[s*.034,.174,0]],.006,8);
    for(const d of [-1,1]){
      tube(metal,brass,[[s*.038,.051,0],[s*.030,.080,d*.032],[s*.009,.113,d*.041],
        [-s*.017,.143,d*.032],[-s*.034,.162,0]],.0015,6);
    }
    bead(metal,brass,[s*.052,.164,.006],[.006,.006,.003]);
  }
  turn(glaze,0x3f5145,p,[[0,.157],[.049,.157],[.056,.161],[.053,.165],[.036,.173],[.031,.182],[.031,.196],[.038,.199],[.036,.203],[.016,.210],[0,.210]]);
  ring(metal,brass,[0,.162,0],.055,.002);
  for(let i=0;i<14;i++){
    const a=i*Math.PI/7;
    bead(matte,0x171c19,[.031*Math.sin(a),.189,.031*Math.cos(a)],[.003,.005,.003],6);
  }
  tube(metal,bronze,[[-.053,.165,0],[-.065,.222,0],[-.046,.270,0],[0,.288,0],[.046,.270,0],[.065,.222,0],[.053,.165,0]],.002,7,5);
  return finish();
}
