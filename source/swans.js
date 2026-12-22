import * as T from 'three'

const {sin,cos,PI}=Math

// In Blender the bow waves use slim mesh ribbons. In the game a translucent
// patch at the waterline adds spreading, broken wave crests and contact shade.
function wakeMaterial(seed){
  return new T.ShaderMaterial({
    name:'Moving swan ripples',transparent:true,depthWrite:false,clipping:true,
    uniforms:{time:{value:seed},light:{value:1},bend:{value:0},speed:{value:.5}},
    vertexShader:`
      varying vec2 local;
      #include <clipping_planes_pars_vertex>
      void main(){
        local=position.xz;
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader:`
      varying vec2 local;
      uniform float time,light,bend,speed;
      #include <clipping_planes_pars_fragment>
      void main(){
        #include <clipping_planes_fragment>
        float aft=max(0.,-local.x);
        float across=local.y+bend*aft*aft;
        float d=length(vec2(.626*max(0.,local.x),across))-.246;
        d-=.245*aft*aft/(.28+aft);
        float noise=sin(19.*local.y+3.*time+4.*local.x)*sin(15.*local.x-2.*time);
        float wave=cos(49.*d-3.5*time+1.5*aft+.39*noise);
        float foam=pow(.5+.5*wave,6.)*(.78+.21*noise);
        float crest=pow(.5-.5*wave,3.);
        float mask=smoothstep(-.085,.005,d)*(1.-smoothstep(.018,.34,d));
        mask*=(1.-smoothstep(.22,1.99,aft))*(1.-smoothstep(.39,.64,local.x));
        float ao=1.-smoothstep(.146,.34,length(local*vec2(.57,1.)));
        float glint=.46*foam*mask*(.67+.33*speed);
        float shade=.17*crest*mask+.58*ao;
        gl_FragColor=vec4(mix(vec3(.006,.024,.028),vec3(.70,.88,.91),glint/(.001+glint+shade))
          *(.025+.975*light),min(.72,glint+shade));
        #include <colorspace_fragment>
      }`
  })
}

export function createSwans(root,site){
  const birds=[],swimmers=[]
  const patch=new T.PlaneGeometry(2.68,3.42).rotateX(-PI/2).translate(-.68,.006,0)
  for(const [i,zone] of site.swans.entries()){
    const id=String(i+1).padStart(2,'0')
    const bird=root.getObjectByName('BlackSwan'+id)
    const body=bird.getObjectByName('SwanBody'+id)
    const neck=bird.getObjectByName('SwanNeck'+id)
    const wake=bird.getObjectByName('SwanWake'+id)
    bird.traverse(o=>{o.castShadow=false})
    birds.push(bird)
    const {x,y,rx,ry,start,turns,seed}=zone
    wake.geometry=patch
    wake.material=wakeMaterial(seed)
    const uniforms=wake.material.uniforms
    const a=new T.Vector2(),b=new T.Vector2(),p=new T.Vector2()
    let progress=0,age=0,interval=0,span=0,pace=1,goal=1,wander=0,offset=0
    // Same bounded curve and opening pose as the Blender scene. Every few
    // seconds a new random target changes pace and bends the next arc.
    function path(q,f,out){
      const heading=start+turns*q+.48*(sin(3*q+seed)-sin(seed))+.27*sin(5*q)
      const r=.855+.087*sin(2*q+f)+.051*sin(7*q+2*f)
      out.set(x+rx*(r*cos(heading)+.077*sin(q+f)+.052*sin(2*heading+f)),
              y+ry*(r*sin(heading)+.075*sin(3*q+f)+.061*cos(2*heading-f)))
    }
    swimmers.push((dt,daylight)=>{
      age+=dt
      interval+=dt
      while(interval>=span){
        interval-=span
        span=8+Math.random()*9
        pace=goal
        goal=.67+Math.random()*.63
        wander=offset
        offset=(Math.random()-.5)*.62
      }
      const k=interval/span,t=k*k*(3-2*k)
      const speed=pace+(goal-pace)*t,f=seed+wander+(offset-wander)*t
      progress+=dt*speed*PI/120
      path(progress,f,p)
      path(progress-.001,f,a)
      path(progress+.001,f,b)
      const dx=b.x-a.x,dy=b.y-a.y
      const bend=(dx*(a.y+b.y-2*p.y)-dy*(a.x+b.x-2*p.x))/Math.max(.0000001,(dx*dx+dy*dy)**1.5)
      bird.position.set(p.x,0,-p.y)
      bird.rotation.set(0,Math.atan2(dy,dx),0)
      const q=age*PI/120
      body.position.y=.006*sin(61*q+seed)
      body.rotation.z=-.014*sin(54*q+2*seed)
      neck.rotation.set(0,.27*sin(16*q+seed)+.13*sin(31*q+2*seed),
        -.045*sin(37*q+seed)-.16*Math.max(0,sin(9*q+seed))**10,'YZX')
      uniforms.bend.value=T.MathUtils.clamp(bend,-.16,.16)
      uniforms.speed.value=speed
      uniforms.time.value=age+seed
      uniforms.light.value=daylight
    })
  }
  function update(dt,daylight=1){
    for(const move of swimmers)move(dt,daylight)
  }
  update(0)
  return {birds,update}
}
