// Coordinates in metres, clockwise from lake-facing left. Time is in seconds.
import * as T from 'three';

const PI = Math.PI, TAU = 2 * PI, V = T.Vector3;
const NX = 76, NZ = 64, stride = NX + 1, grid = stride * (NZ + 1);
const length = 4.9, depth = 4.1;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
const up = new V(0, 1, 0);
let sharedCanvas;

// Sew the details in UV space, so the hem, panels and stitches track even the
// smallest wrinkles. The texture is opaque on both sides of the sheet.
function canvasMap() {
  if (sharedCanvas) return sharedCanvas;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  const W = c.width = 1568, H = c.height = 1312; // 320 texels per metre
  const b = c.getContext('2d');
  const rect = (color,x,y,w,h) => { b.fillStyle = color; b.fillRect(x,y,w,h); };
  function line(ink, width, coords, dashed = false) {
    b.beginPath(); b.moveTo(coords[0], coords[1]);
    for (let i=2;i<coords.length;i+=2) b.lineTo(coords[i],coords[i+1]);
    b.lineWidth=width; b.strokeStyle=ink; b.setLineDash(dashed ? [3,2] : []); b.stroke();
  }
  rect('#eadbbd',0,0,W,H);
  const gradient = b.createRadialGradient(W*.45,H*.48,120,W*.45,H*.48,W*.68);
  gradient.addColorStop(0,'#fff3cf55'); gradient.addColorStop(1,'#8e643633');
  rect(gradient,0,0,W,H);
  for(let i=1;i<4;i++){
    const x=W*i/4;
    rect('#6c563c40',x-5,0,10,H);
    rect('#fff2cf6b',x-3,0,6,H);
    for(const s of [-1,1]) line('#7f704caa',1,[x+s*3,0,x+s*3,H],true);
  }
  for(let s=0;s<2;s++){
    b.save();
    if(s){b.translate(W,H);b.rotate(PI)}
    for(const [color,d] of [['#987551',21],['#cba77b',19],['#705238',14],['#895f3d',12]]){
      rect(color,0,0,W,d); rect(color,0,0,d,H);
    }
    for (const a of [4,10,17]) line('#e7ccb0',1,[a,H,a,a,W,a],true);
    for(const end of [0,1]){
      b.save();
      if(end){b.translate(W,0);b.scale(-1,1)}
      b.beginPath();b.moveTo(0,0);b.lineTo(182,0);b.quadraticCurveTo(111,111,0,182);b.fillStyle='#977654';b.fill();
      b.beginPath();b.moveTo(0,0);b.lineTo(155,0);b.quadraticCurveTo(107,107,0,155);b.fillStyle='#535744';b.fill();
      for (const r of [148,172]){
        b.beginPath();b.moveTo(0,r);b.quadraticCurveTo(r*.64,r*.64,r,0);
        b.strokeStyle='#f0d6aa';b.lineWidth=1.1;b.setLineDash([3,2]);b.stroke();
      }
      for (const a of [0,.7854,PI/2]) {
        b.save(); b.rotate(a);
        const d=a===0 ? 10 : a>1 ? -10 : 0;
        rect('#393e35',0,d-9,142,18);
        for (let i=0;i<142;i+=2) rect('#998a644d',i,d-9,1,18);
        line('#d3bd91',1,[4,d-6,138,d-6,138,d+6,4,d+6],true);
        line('#b49c76',1,[104,d-6,138,d+6,104,d+6,138,d-6],true);
        b.restore();
      }
      b.restore();
    }
    // Small embroidered pair of peaks on the opposite corners.
    rect('#504f3d',204,20,66,32);
    line('#e4d5aa',2,[212,45,227,27,240,45,252,32,263,45]);
    line('#ce8849',2,[220,45,230,34,239,45]);
    b.restore();
  }
  for(let i=0;i<W;i+=10) rect('#66563414',i,0,1,H);
  for(let i=0;i<H;i+=10) rect('#66563415',0,i,W,1);
  const texture=new T.CanvasTexture(c);
  texture.colorSpace=T.SRGBColorSpace; texture.flipY=false; texture.anisotropy=4;
  sharedCanvas=texture;
  return texture;
}

function geometry(n,indices,uv) {
  const g=new T.BufferGeometry();
  for(const k of ['position','normal'])g.setAttribute(k,
    new T.BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage));
  if(uv)g.setAttribute('uv',new T.BufferAttribute(uv,2));
  g.setIndex(indices);
  return g;
}
function mesh(root,g,m,name) {
  const o=new T.Mesh(g,m); o.name=name;
  o.castShadow=o.receiveShadow=true; root.add(o);
  return o;
}

function membrane(root) {
  const rim=[],index=[], n=grid+4*(NX+NZ);
  const uv=new Float32Array(n*2), basis=new Float32Array(grid*8);
  // Fixed phase fields let the wind move smoothly across every panel without
  // resampling noise, trig functions or allocating vectors every frame.
  const waves=new Float32Array(grid*6), fixed=new Float32Array(grid*3);
  const catenary = u => (Math.cosh(1.21)-Math.cosh(1.21*(2*u-1)))/(Math.cosh(1.21)-1);
  const space = u => u - .40*Math.sin(TAU*u)/TAU;
  for(let j=0;j<=NZ;j++)for(let i=0;i<=NX;i++){
    const k=j*stride+i,u=space(i/NX),v=space(j/NZ),a=catenary(u),b=catenary(v);
    uv[2*k]=u;uv[2*k+1]=v;
    if(i<NX && j<NZ)index.push(k,k+stride,k+1, k+1,k+stride,k+stride+1);
    const x=(u-.5)*length,z=(v-.5)*depth,dx=length*.5-Math.abs(x),dz=depth*.5-Math.abs(z);
    const r=Math.hypot(dx,dz),angle=Math.atan2(dz,dx);
    const taper=1-Math.exp(-5*r),falloff=Math.exp(-r*1.42)*taper;
    // The fan folds converge at the eyelets. Suppress frequencies smaller
    // than the local triangles instead of pinching the fabric into spikes.
    const folds=falloff*(.038*Math.sin(11*angle+r*1.7)*Math.min(1,r/.26)
                       +.015*Math.sin(21*angle-r*2.1)*Math.min(1,r/.48));
    const curl=.011*Math.exp(-18*Math.min(dx,dz))*taper;
    basis.set([(1-u)*(1-v),u*(1-v),u*v,(1-u)*v,a,b,folds,curl],k*8);
    const flutter=(.023+.028*(1-a*b))*taper;
    const phases=[x*2.7+z*1.15, x*4.8-z*3.9+Math.sin(z*1.4)*.8, x*10.1+z*7.6];
    for(let f=0;f<3;f++){
      const amp=flutter*[1,.45,.20][f];
      waves[6*k+f*2]=Math.sin(phases[f])*amp;
      waves[6*k+f*2+1]=Math.cos(phases[f])*amp;
    }
  }
  // Return the binding down over the edge; seen end-on it still has thickness.
  for(let i=0;i<NX;i++)rim.push(i);
  for(let j=0;j<NZ;j++)rim.push(j*stride+NX);
  for(let i=NX;i>0;i--)rim.push(NZ*stride+i);
  for(let j=NZ;j>0;j--)rim.push(j*stride);
  for(let i=0;i<rim.length;i++){
    const k=grid+i*2,l=grid+((i+1)%rim.length)*2;
    index.push(k,l,k+1, k+1,l,l+1);
    for(const t of [0,1]){
      uv[(k+t)*2]=uv[rim[i]*2];uv[(k+t)*2+1]=uv[rim[i]*2+1];
    }
  }
  const map=canvasMap();
  const g=geometry(n,index,uv);
  const surface=mesh(root,g,new T.MeshStandardMaterial({
    color:map?0xffffff:0xe9d9ba,map,side:T.DoubleSide,roughness:.92,metalness:0
  }),'Canvas • four sewn panels');
  surface.userData.cloth=true;
  const pos=g.attributes.position,norm=g.attributes.normal,p=pos.array;
  const amp=new Float32Array(grid);
  function shape(H,L){
    for(let k=0;k<grid;k++){
      const m=k*8,w0=basis[m],w1=basis[m+1],w2=basis[m+2],w3=basis[m+3];
      const loose=w0*L[0]+w1*L[1]+w2*L[2]+w3*L[3];
      const support=w0*H[0]+w1*H[1]+w2*H[2]+w3*H[3];
      const a=basis[m+4],b=basis[m+5];
      const sag=(.135*a+.112*b-.056*a*b)*(1+loose*.65);
      fixed[3*k]=(uv[k*2]-.5)*(length-(.48+loose*.093)*b);
      fixed[3*k+1]=support-sag+basis[m+6]*(.75+loose*1.55)-basis[m+7];
      fixed[3*k+2]=(uv[k*2+1]-.5)*(depth-(.61+loose*.113)*a);
      amp[k]=.66+.84*loose;
    }
  }
  function animate(t,wind) {
    const gust=wind*(.81+.19*Math.sin(1.33*t));
    const a=Math.cos(t*3.3)*gust,b=-Math.sin(t*3.3)*gust,c=Math.cos(t*5.5)*gust,
      d=-Math.sin(t*5.5)*gust,e=Math.cos(t*8.9)*gust,f=-Math.sin(t*8.9)*gust;
    for(let k=0;k<grid;k++){
      const i=k*3,j=k*6;
      const movement=amp[k]*(a*waves[j]+b*waves[j+1]+c*waves[j+2]+d*waves[j+3]+e*waves[j+4]+f*waves[j+5]);
      p[i]=fixed[i]+movement*.16;p[i+1]=fixed[i+1]+movement;p[i+2]=fixed[i+2]+movement*.082;
    }
    for(let k=0;k<rim.length;k++){
      const a=3*rim[k],s=grid+k*2;
      pos.setXYZ(s,p[a],p[a+1],p[a+2]);
      pos.setXYZ(s+1,p[a],p[a+1]-.014,p[a+2]);
    }
    // Symmetric derivatives avoid triangulation artefacts at the folds.
    for(let j=0,k=0;j<=NZ;j++)for(let i=0;i<=NX;i++,k++){
      const l=3*(i?k-1:k),r=3*(i===NX?k:k+1),h=3*(j?k-stride:k),s=3*(j===NZ?k:k+stride);
      const ax=p[r]-p[l],ay=p[r+1]-p[l+1],az=p[r+2]-p[l+2];
      const bx=p[s]-p[h],by=p[s+1]-p[h+1],bz=p[s+2]-p[h+2];
      const x=by*az-bz*ay,y=bz*ax-bx*az,z=bx*ay-by*ax;
      const q=1/Math.sqrt(x*x+y*y+z*z);
      norm.setXYZ(k,x*q,y*q,z*q);
    }
    for(let i=0;i<rim.length;i++){
      const l=3*rim[(i+rim.length-1)%rim.length],r=3*rim[(i+1)%rim.length];
      const x=p[r+2]-p[l+2],z=p[l]-p[r],m=1/Math.sqrt(x*x+z*z);
      norm.setXYZ(grid+2*i,x*m,0,z*m);norm.setXYZ(grid+2*i+1,x*m,0,z*m);
    }
    pos.needsUpdate=true;norm.needsUpdate=true;
  }
  return {shape,animate,geometry:g};
}

// Telescopic sections, rail collars and grips share one extension curve.
function hardware(root, poles, anchors, base, soil) {
  const metal=new T.MeshStandardMaterial({roughness:.47, metalness:.41});
  const cylinders=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,12),metal,200);
  const blocks=new T.InstancedMesh(new T.BoxGeometry(),metal,64);
  cylinders.name='Telescoping alloy poles and stakes'; blocks.name='Cam locks and tabs';
  for(const o of [cylinders,blocks]){
    o.castShadow=o.receiveShadow=true; root.add(o);
  }
  const matrix=new T.Matrix4(),q=new T.Quaternion(),color=new T.Color();
  const center=new V(),scale=new V(),dir=new V();
  function place(batch,tint){
    batch.setColorAt(batch.count,color.setHex(tint));
    batch.setMatrixAt(batch.count++,matrix.compose(center,q,scale));
  }
  function shaft(x,y,z,r,dx,dy,dz,tint) {
    const dist=dir.set(dx,dy,dz).length();
    q.setFromUnitVectors(up,dir.multiplyScalar(1/dist));
    center.set(x+dx*.5,y+dy*.5,z+dz*.5);
    scale.set(r,dist,r);
    place(cylinders,tint);
  }
  const rubber=0x292e29,bronze=0xc99857,alloy=0xbabbb0,safety=0xf2983c;
  return function adjust(top){
    cylinders.count=blocks.count=0;
    for(let i=0;i<4;i++){
      const [x,z]=poles[i],[a,b]=anchors[i],y=base[i],h=top[i];
      const r=Math.hypot(a-x,b-z),dx=(a-x)/r,dz=(b-z)/r,theta=Math.atan2(dx,dz);
      const joint=y+.908, middle=y+1.13+.425*clamp((h-y-1.30)/1.26,0,1);
      function tube(t,rad,size,col){shaft(x,t,z,rad,0,size,0,col)}
      function clip(t,rad,w,height,d,col){
        center.set(x+rad*dx,t,z+rad*dz);scale.set(w,height,d);
        q.setFromAxisAngle(up,theta);place(blocks,col);
      }
      tube(y-.042,.036,.132,rubber);
      tube(y+.081,.031,.022,bronze);
      tube(y+.10,.025,joint-y-.10,0x484e45);
      tube(joint,.021,middle-joint,0x838576);
      tube(middle,.017,h-middle,0xb0aa94);
      for(let j=0;j<3;j++)tube(y+.028+j*.013,.038,.005,0x55574d);
      for(const level of [joint,middle]){
        const radius=level===joint?.034:.03;
        tube(level-.058,radius,.068,rubber);
        tube(level-.048,radius+.002,.009,bronze);
        tube(level-.002,radius+.001,.009,alloy);
        clip(level-.028,radius,.044,.041,.030,0x3b403b);
        clip(level-.054,radius+.02,.023,.089,.015,i===1?safety:bronze);
        shaft(x+dx*(radius+.016)-dz*.016,level-.019,z+dz*(radius+.016)+dx*.016,.008,dz*.032,0,-dx*.032,alloy);
        if(level===middle)for(let j=0;j<4;j++)clip(level+.038+j*.021,.016,.008+(j%2)*.006,.003,.003,0x383d39);
      }
      tube(h-.084,.023,.046,rubber);tube(h-.042,.034,.025,bronze);
      tube(h-.018,.044,.021,0x3e453e);tube(h+.002,.033,.009,bronze);
      tube(h+.01,.013,.079,alloy);
      for(let j=0;j<3;j++)tube(h+.021+j*.012,.024,.011,safety);
      tube(h+.071,.022,.016,rubber);
      // Outward-raked steel stake, hook and hammer head.
      const floor=soil[i];
      shaft(a-.076*dx,floor-.085,b-.076*dz,.015,dx*.096,.25,dz*.096,alloy);
      shaft(a+.012*dx,floor+.153,b+.012*dz,.032,dx*.009,.022,dz*.009,safety);
      shaft(a+.01*dx,floor+.13,b+.01*dz,.009,-dx*.054,-.016,-dz*.054,rubber);
      shaft(a-.044*dx,floor+.114,b-.044*dz,.009,-dx*.005,-.03,-dz*.005,rubber);
    }
    for(const o of [cylinders,blocks]){
      o.instanceMatrix.needsUpdate=o.instanceColor.needsUpdate=true;
    }
  };
}

// Four guy lines plus their doubled-back tails in one dynamic mesh. Keep the
// slack line above the actual ground, including midway between stake and pole.
function rigging(root,poles,anchors,ground,soil){
  const along=Array.from({length:37},(_,j)=>j/36);
  along.splice(27,1,.738,.739,.742,.75,.758,.761,.762);
  const steps=along.length-1, lock=30, sides=6, rings=steps+1+steps-lock+1;
  const count=4*rings*sides,indices=[],tints=new Float32Array(count*3),uv=new Float32Array(count*2);
  const heights=[],cells=[],sideX=[],sideZ=[],slip=[];
  const main=new T.Color(0xe98726),dye=new T.Color(0xffc75e);
  const dark=new T.Color(0x363c36),brass=new T.Color(0xd8b273);
  for(let j=0;j<sides;j++){sideX.push(Math.cos(TAU*j/sides));sideZ.push(Math.sin(TAU*j/sides))}
  for(let i=0;i<4;i++){
    const [x,z]=poles[i],[a,b]=anchors[i], floor=[];
    for(const f of along)floor.push(ground(x+(a-x)*f,z+(b-z)*f)+.016);
    heights.push(floor);
    for(let k=0;k<rings;k++){
      for(let j=0;j<sides;j++){
        const s=(i*rings+k)*sides,d=s+j,e=s+(j+1)%sides;
        let color=(j%3===0)?dye:main;
        if(Math.abs(k-lock)<=1)color=dark;
        if(Math.abs(k-lock)===2)color=brass;
        color.toArray(tints,3*d);
        uv[2*d]=(j+.5)/sides;
        uv[2*d+1]=along[k<=steps?k:lock+k-steps-1]*25;
        if(k!==steps&&k<rings-1)indices.push(d,e,d+sides,d+sides,e,e+sides);
      }
    }
  }
  for(let j=0;j<rings;j++)cells.push(new V());
  for(let j=0;j<=steps;j++){
    const f=along[j];
    slip.push(4*f*(1-f));
  }
  // Counter-wound strands and a short contrasting tracer in each repeat.
  const braid=new Uint8Array(12*48*4);
  for(let y=0;y<48;y++)for(let x=0;x<12;x++){
    const k=(x+y*12)*4,v=(y+x)%8,w=(y+12-x)%8;
    const a=(x+y)%24<3?152:236+14*Math.cos(v*PI/4)+5*Math.cos(w*PI/4);
    braid[k]=braid[k+1]=braid[k+2]=a;braid[k+3]=255;
  }
  const map=new T.DataTexture(braid,12,48,T.RGBAFormat);
  map.wrapS=map.wrapT=T.RepeatWrapping;map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;map.needsUpdate=true;
  const g=geometry(count,indices,uv);g.setAttribute('color',new T.BufferAttribute(tints,3));
  mesh(root,g,new T.MeshStandardMaterial({map,vertexColors:true,roughness:.81}),'Braided guy ropes');
  const P=g.attributes.position,N=g.attributes.normal;
  const dir=new V(),a1=new V(),a2=new V(),n=new V();
  const belay=new V(),axis=new V()
  function animate(t,wind,H,L){
    for(let i=0;i<4;i++){
      const [x,z]=poles[i],[a,b]=anchors[i],dx=a-x,dz=b-z,d=Math.hypot(dx,dz);
      const h=H[i]+.041,y=soil[i]+.103,loose=L[i];
      const sway=(.009+.08*loose)*wind*Math.sin(t*4.8+i*1.6);
      for(let k=0;k<=steps;k++){
        const u=along[k],s=slip[k],off=s*(sway+.055*loose);
        const drop=s*(.025+loose*.47);
        cells[k].set(x+u*dx+off*dz/d,Math.max(heights[i][k],h+(y-h)*u-drop),z+u*dz-off*dx/d);
        if(k>=lock){
          const v=(u-.75)*4,offset=.012+.032*Math.sin(v*PI);
          const extra=cells[steps+1+k-lock].copy(cells[k]);
          extra.x+=offset*dz/d;extra.z-=offset*dx/d;
          extra.y+=.014*Math.sin(v*PI);
        }
      }
      if(i===1){belay.copy(cells[lock]);axis.subVectors(cells[lock+1],cells[lock-1]).normalize()}
      for(let k=0;k<rings;k++){
        const first=k===0||k===steps+1,last=k===steps||k===rings-1;
        dir.subVectors(cells[last?k:k+1],cells[first?k:k-1]).normalize();
        a1.crossVectors(dir,up).normalize();a2.crossVectors(dir,a1);
        const r=Math.abs(k-lock)<=1?.025:Math.abs(k-lock)===2?.022:k>steps?.005:.007;
        for(let j=0;j<sides;j++){
          const v=(i*rings+k)*sides+j;
          n.copy(a1).multiplyScalar(sideX[j]).addScaledVector(a2,sideZ[j]);
          N.setXYZ(v,n.x,n.y,n.z);
          P.setXYZ(v,cells[k].x+r*n.x,cells[k].y+r*n.y,cells[k].z+r*n.z);
        }
      }
    }
    P.needsUpdate=N.needsUpdate=true;
  }
  return {animate,geometry:g,belay,axis};
}

// Small contact shadows ground the slim feet even with coarse or disabled
// realtime shadows. Sample the local slope only during construction.
function contactShade(root,poles,anchors,ground){
  const xyz=[],rgba=[],indices=[],sides=12;
  for(let i=0;i<8;i++){
    const [px,pz]=poles[i%4],[ax,az]=anchors[i%4];
    const x=i<4?px:ax+(px-ax)*.022,z=i<4?pz:az+(pz-az)*.022;
    const r=i<4?.15:.095;
    const y=ground(x,z)+.005,sx=(ground(x+r,z)-ground(x-r,z))*.5,sz=(ground(x,z+r)-ground(x,z-r))*.5;
    for(const d of [0,.30,.58,1]){
      const n=xyz.length/3;
      for(let j=0;j<sides;j++){
        const a=Math.cos(j*TAU/sides)*d,b=Math.sin(j*TAU/sides)*d;
        xyz.push(x+a*r,y+a*sx+b*sz,z+b*r);
        rgba.push(.017,.011,.006,.65*(1-d)**2);
        const l=n+j,h=n+(j+1)%sides;
        if(d)indices.push(l-sides,h-sides,l,l,h-sides,h);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgba,4));g.setIndex(indices);
  const m=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false});
  const o=new T.Mesh(g,m);o.name='Foot and peg contact';root.add(o);
}

export function canopy(ground){
  const root=new T.Group();root.name='Lakeside shelter';
  const poles=[[-2.45,-2.05],[2.45,-2.05],[2.45,2.05],[-2.45,2.05]];
  const anchors=poles.map(([x,z])=>[Math.sign(x)*3.95,Math.sign(z)*3.30]);
  const base=poles.map(([x,z])=>ground(x,z)),soil=anchors.map(([x,z])=>ground(x,z));
  const sheet=membrane(root),adjust=hardware(root,poles,anchors,base,soil);
  const lines=rigging(root,poles,anchors,ground,soil);
  contactShade(root,poles,anchors,ground);
  const H=[],L=[];
  let previousWind=-1,previousTime=-1;
  function update(time,heights,tension,wind=0){
    let rods=false,ropes=false;
    for(let i=0;i<4;i++){
      const h=base[i]+clamp(heights[i],1.3,2.65),l=1-clamp(tension[i],0,1);
      if(H[i]!==h)rods=true;
      if(L[i]!==l)ropes=true;
      H[i]=h;L[i]=l;
    }
    wind=clamp(wind,0,1);
    if(!rods&&!ropes&&wind===previousWind&&(!wind||time===previousTime))return;
    if(rods)adjust(H);
    if(rods||ropes)sheet.shape(H,L);
    sheet.animate(time,wind);lines.animate(time,wind,H,L);
    previousTime=time;previousWind=wind;
  }
  update(0,[2.4,1.3,2.35,2.35],[.92,0,.92,.92],0);
  // Conservative bounds for the full range of extensions and wind amplitudes.
  const low=Math.min(...base,...soil),high=Math.max(...base,...soil)+2.85;
  const center=new V(0,(low+high)/2,0),r=Math.hypot(4.12,3.45,(high-low)/2);
  for(const o of root.children){
    const obj=o.isInstancedMesh?o:o.geometry;
    obj.boundingSphere=new T.Sphere(center.clone(),r);
  }
  return {root,update,poles,anchors,lines};
}
