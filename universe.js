// Three.js r186.1, locally bundled ES module. All scene distances use the same world units.
import * as THREE from '/orbital-portfolio/assets/three.module.js'

function randomStream(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// Sample the original arms by brightness. Each sample has an independent
// elevation, with a thicker stellar bulge near the core and a sparse outer halo.
function galaxy(image) {
  const size = 768
  const map = document.createElement('canvas')
  map.width = map.height = size
  const ctx = map.getContext('2d')
  ctx.drawImage(image,-.105*size,0,1.16*size,size)
  const pixels = ctx.getImageData(0,0,size,size).data
  const random = randomStream(127)
  const positions = [], colors = [], sizes = []
  function point(x,y,z,r,g,b,radius) {
    positions.push(x,y,z)
    colors.push(r,g,b)
    sizes.push(radius)
  }
  for (let i=0; i<480000; i++) {
    const x = random()-.63
    const y = .48-random()
    const radius = Math.hypot(x,y)
    if (radius > .47 || y < -.4+x*.32) continue
    const index = (Math.floor((.48-y)*size)*size + Math.floor((x+.63)*size))*4
    const r = pixels[index]/255, g = pixels[index+1]/255, b = pixels[index+2]/255
    const luminance = Math.max(r,g,b)
    if (random() > luminance*.92 || luminance < .045) continue
    const z = (random()+random()+random()-1.5)*(.34+1.18*Math.exp(-radius*14))
    const intensity = .36+.82*random()
    // A distant dust lane gives the system a fixed stellar backdrop.
    point(x*108-24,y*78+9+x*29,z-42, r*intensity*.36,g*intensity*.36,b*intensity*.36,random()<.12 ? 22+random()*22 : 3+random()*3)
  }
  for (let i=0; i<6500; i++) {
    const a = random()*Math.PI*2
    const h = random()*2-1
    const radius = 19+random()*38
    const ring = Math.sqrt(1-h*h)*radius
    const v = .15+random()*.65
    point(ring*Math.cos(a),ring*Math.sin(a),radius*h,v*.8,v*.91,v,2+random()*6)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  geo.setAttribute('tint',new THREE.Float32BufferAttribute(colors,3))
  geo.setAttribute('radius',new THREE.Float32BufferAttribute(sizes,1))
  const material = new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    uniforms:{scale:{value:1}},
    vertexShader:`
      attribute vec3 tint;
      attribute float radius;
      uniform float scale;
      varying vec4 color;
      void main(){
        vec4 eye = modelViewMatrix * vec4(position,1.);
        gl_Position = projectionMatrix * eye;
        float size = scale * radius / max(2.,-eye.z);
        gl_PointSize = clamp(size,1.,38.);
        color = vec4(tint, min(size,1.) * (radius > 8. ? .19 : .98)
                 * smoothstep(.1,2.4,-eye.z));
      }`,
    fragmentShader:`
      varying vec4 color;
      void main(){
        vec2 d = gl_PointCoord * 2. - 1.;
        float glow = max(0.,1.-dot(d,d));
        gl_FragColor = vec4(color.rgb, color.a*glow*glow);
      }`
  })
  return new THREE.Points(geo,material)
}

// The same three-dimensional noise field wraps continuously around the poles.
const noise = `
float hash(vec3 p) {
  p = fract(p*.1031);
  p += dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
float valueAt(vec3 p) {
  vec3 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  vec3 x=vec3(1,0,0), y=x.zxy, z=x.yzx;
  return mix(mix(mix(hash(i),hash(i+x),f.x),mix(hash(i+y),hash(i+x+y),f.x),f.y),
             mix(mix(hash(i+z),hash(i+x+z),f.x),mix(hash(i+y+z),hash(i+1.),f.x),f.y),f.z);
}
float terrain(vec3 p) {
  float h=0., a=.5;
  for(int j=0;j<7;j++){
    h+=a*valueAt(p);
    p=p.yzx*2.08+vec3(2.4,1.3,9.);
    a*=.5;
  }
  return h;
}`
const vertex = `
varying vec3 local,normalWorld,world;
void main(){
  local=position;
  normalWorld=normalize(mat3(modelMatrix)*normal);
  world=(modelMatrix*vec4(position,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`

function planetMaterial(index, ringed, clock) {
  const palette = [0x41bdb4,0xe5b47a,0xb47eba,0x8293ce,0xe8a567,0x668eb7,0xb76f49,
    0x7fac75,0xaea195,0xbb84d0,0xbdb576,0x7387c8,0xda8255,0x759999,0xc57893]
  return new THREE.ShaderMaterial({
    uniforms: {
      base: {value:new THREE.Color(palette[index % palette.length])},
      highlight:{value:0}, seed:{value:index+1}, gas:{value:ringed}, time:clock
    },
    vertexShader:vertex,
    fragmentShader:noise+`
    varying vec3 local,normalWorld,world;
    uniform vec3 base;
    uniform float seed,time,highlight;
    uniform bool gas;
    void main(){
      vec3 n=normalize(normalWorld), p=normalize(local), v=normalize(cameraPosition-world);
      vec3 light=normalize(-world);
      vec3 q=p*(3.+mod(seed,3.))+seed*4.;
      float h=terrain(q);
      float detail=terrain(q*6.+h*3.);
      vec3 albedo;
      if(gas){
        float latitude=p.y+.048*(detail-.5)+.07*(h-.5);
        float band=terrain(vec3(latitude*46.,seed,1.));
        float stripe=sin(latitude*55.+h*5.)*.1+sin(latitude*230.)*.035;
        albedo=mix(base*.32,base*1.25+vec3(.31),clamp(band+stripe+detail*.32-.18,0.,1.));
      }else{
        float coast=smoothstep(.467,.50,h+detail*.072);
        vec3 sea=mix(base*.09,base*.69,smoothstep(.3,.48,h));
        vec3 land=mix(base*.45,vec3(.9,.77,.57),detail*.95);
        albedo=mix(sea,land,coast);
        float peaks=smoothstep(.64,.8,h*.68+detail*.32);
        albedo=mix(albedo,vec3(.89,.94,.98),max(peaks,smoothstep(.84,1.,abs(p.y)+.17*detail)));
        float clouds=terrain(p*6.+vec3(h*.92,time*.006,seed));
        albedo=mix(albedo,vec3(.92,.97,1.),smoothstep(.555,.74,clouds)*.81);
      }
      float facing=max(0.,dot(n,v));
      float day=smoothstep(-.15,.85,dot(n,light)+.12*(detail-.5));
      float fill=max(0.,dot(n,normalize(vec3(-.6,.7,.5))));
      vec3 hue=normalize(base+vec3(.09,.2,.3));
      vec3 lit=albedo*(.072+.21*fill+vec3(1.38,1.18,1.)*day);
      lit+=hue*pow(1.-facing,3.1)*(.35+day*.8);
      lit+=highlight*vec3(1.,.51,.18)*(.14+pow(1.-facing,2.)*1.6);
      gl_FragColor=vec4(lit,1.);
      #include <colorspace_fragment>
    }`
  })
}

function glow(radius, tint, solar=false) {
  const material = new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    uniforms:{tint:{value:tint},solar:{value:solar},radius:{value:radius}},
    vertexShader:`
      varying vec2 offset;
      void main(){
        offset=position.xy;
        vec4 center=modelViewMatrix*vec4(0.,0.,0.,1.);
        gl_Position=projectionMatrix*(center+vec4(offset,0.,0.));
      }`,
    fragmentShader:`
      varying vec2 offset;
      uniform vec3 tint;
      uniform float radius;
      uniform bool solar;
      void main(){
        float d=max(0.,length(offset)/radius-1.);
        float halo=solar ? .95*exp(-d*5.)+.42*exp(-d*1.25)+.12*exp(-d*.52) : .6*exp(-d*16.);
        if (solar) {
          float a=atan(offset.y,offset.x);
          float rays=sin(a*128.+sin(a*31.))*sin(a*77.)+sin(a*43.);
          halo+=.11*rays*exp(-d*3.);
        }
        gl_FragColor=vec4(tint,halo);
      }`
  })
  return new THREE.Mesh(new THREE.RingGeometry(0,radius*(solar?6:1.55),96),material)
}

function createSun(clock) {
  const sun = new THREE.Mesh(new THREE.SphereGeometry(.55,72,48),new THREE.ShaderMaterial({
    uniforms:{time:clock}, vertexShader:vertex,
    fragmentShader:noise+`
      uniform float time;
      varying vec3 local,normalWorld,world;
      void main(){
        vec3 p=normalize(local);
        float h=terrain(p*9.+time*.028);
        float cells=terrain(p*50.+h*5.);
        float limb=1.-max(0.,dot(normalize(normalWorld),normalize(cameraPosition-world)));
        float heat=clamp(.24+h*.73+(cells-.5)*1.5-limb*.25,0.,1.);
        gl_FragColor=vec4(1.,.32+.68*heat,.035+.76*pow(heat,2.),1.);
      }`
  }))
  sun.add(glow(.55,new THREE.Color(1,.38,.085),true))
  return sun
}

function saturnRings(clock) {
  const rings = new THREE.Mesh(new THREE.RingGeometry(.192,.34,144),new THREE.ShaderMaterial({
    uniforms:{time:clock}, side:THREE.DoubleSide,transparent:true,depthWrite:false,
    vertexShader:vertex,
    fragmentShader:`
      varying vec3 local,world;
      uniform float time;
      void main(){
        float r=(length(local.xy)-.192)/.148;
        float bands=.62+.18*sin(89.*r)+.11*sin(434.*r)+.06*sin(977.*r);
        float gap=smoothstep(.018,.03,abs(r-.67))*smoothstep(.005,.012,abs(r-.89));
        float density=gap*smoothstep(0.,.16,r)*(1.-smoothstep(.92,1.,r));

        float dust=.96+.04*sin(atan(local.y,local.x)*16.+r*23.-time*.23);
        gl_FragColor=vec4(mix(vec3(.48,.35,.23),vec3(1.,.91,.73),bands)*dust,density*bands);
      }`
  }))
  rings.rotation.x = Math.PI/2
  return rings
}

// Separate orbital periods preserve spacing between planets sharing a track.
const tracks = [
  {radius:1.67,count:3,phase:2.33,period:105},
  {radius:2.94,count:3,phase:1.51,period:155},
  {radius:4.22,count:4,phase:.35,period:214},
  {radius:5.54,count:5,phase:.84,period:287}
]
const tilt=.82
const roll=.21
function orbitPosition(star,seconds) {
  const a=star.phase+seconds*2*Math.PI/star.track.period
  const x=star.track.radius*Math.cos(a)
  const y=star.track.radius*Math.sin(a)
  star.planet.position.set(x,y,0).applyQuaternion(star.track.rotation)
}

export async function createUniverse(atlas,stars) {
  const image = new Image()
  image.src = '/orbital-portfolio/assets/galaxy.webp'
  await image.decode()
  const renderer = new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'})
  const canvas = renderer.domElement
  canvas.setAttribute('aria-hidden','true')
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(47,1,.012,100)
  const clock={value:0}
  const sun = {radius:0}
  const cloud = galaxy(image)
  scene.add(cloud,createSun(clock))
  const sphere = new THREE.SphereGeometry(.153,64,40)
  const ringed = ['ParTab','low-light-image-enhancement','AbaloneGame','BankAccount','Butterfly-Scape-VHDL']
  let index=0
  for (const track of tracks) {
    const guide = new THREE.Mesh(new THREE.RingGeometry(track.radius-.006,track.radius+.006,384),
      new THREE.MeshBasicMaterial({color:0xc2e9ee,side:THREE.DoubleSide,transparent:true,opacity:.27,depthWrite:false}))
    guide.rotation.set(tilt,0,roll,'ZXY')
    track.guide=guide
    track.normalRing=guide.geometry
    track.brightRing=new THREE.RingGeometry(track.radius-.018,track.radius+.018,384)
    track.rotation=guide.quaternion.clone()
    scene.add(guide)
    for (let slot=0;slot<track.count;slot++,index++) {
      const star=stars[index]
      if (!star) break
      star.track=track
      star.phase=track.phase+slot*2*Math.PI/track.count
      star.ringed=ringed.includes(star.node.dataset.id)
      const material=planetMaterial(index,star.ringed,clock)
      const planet=new THREE.Mesh(sphere,material)
      planet.scale.setScalar(1.24)
      planet.rotation.set(.25+index%4*.11,0,(index%2 ? 1 : -1)*(.24+index%3*.12),'ZXY')
      planet.add(glow(.153,material.uniforms.base.value.clone().addScalar(.16)))
      if (star.ringed) planet.add(saturnRings(clock))
      star.planet=planet
      orbitPosition(star,0)
      scene.add(planet)
    }
  }
  function advance(dt) {
    clock.value+=dt/1000
    stars.forEach((star,i)=>{
      orbitPosition(star,clock.value)
      star.planet.rotation.y=clock.value*(.044+.008*(i%5))
    })
  }
  const orientation = new THREE.Quaternion()
  const rotation = new THREE.Quaternion()
  const axis = new THREE.Vector3()
  const projected = new THREE.Vector3()
  let overview
  function rotate(dx,dy) {
    const length = Math.hypot(dx,dy)
    if (!length) return
    axis.set(dy,dx,0).normalize()
    orientation.multiply(rotation.setFromAxisAngle(axis,-length)).normalize()
  }
  function sweep(separation) {
    // An off-axis approach keeps the path away from the luminous center.
    return new THREE.Vector3(.13,.14,0).multiplyScalar(Math.min(1,separation*2)).applyQuaternion(orientation)
  }
  function direction(angle) {
    return orientation.clone().premultiply(rotation.setFromAxisAngle(axis.set(0,0,1),angle))
  }
  function resize(w,h) {
    camera.aspect=w/h
    overview = Math.max(13.6,15.2/camera.aspect)
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.65))
    renderer.setSize(w,h)
    cloud.material.uniforms.scale.value = Math.min(18,Math.max(9,h/44))*renderer.getPixelRatio()
  }
  function render(view,angle,lift,shiftX,shiftY,target) {
    // Offset the optical center so the planet and its label clear the inspector.
    camera.projectionMatrix.elements[8] = -2 * shiftX
    camera.projectionMatrix.elements[9] = 2 * shiftY
    camera.quaternion.copy(direction(angle))
    const distance = overview / view.zoom + lift
    camera.position.set(0,0,distance).applyQuaternion(camera.quaternion)
    camera.position.x += view.x*10
    camera.position.y += view.y*10
    camera.position.z += view.z*10
    // Keep an edge-on flight from crossing the stellar surface.
    if (camera.position.length() < .72) camera.position.setLength(.72)
    camera.updateMatrixWorld()
    const pixels = renderer.domElement.clientHeight * camera.projectionMatrix.elements[5] / 2
    projected.set(0,0,0).applyMatrix4(camera.matrixWorldInverse)
    sun.radius = -.55*pixels/projected.z
    projected.applyMatrix4(camera.projectionMatrix)
    sun.x = (1+projected.x)*renderer.domElement.clientWidth/2
    sun.y = (1-projected.y)*renderer.domElement.clientHeight/2
    let highlightedTrack
    for (const star of stars) {
      star.planet.visible = !star.node.hidden
      if (!star.planet.visible) continue
      const highlighted = star.node === target
      star.planet.material.uniforms.highlight.value = highlighted ? 1 : 0
      if (highlighted) highlightedTrack = star.track
      projected.copy(star.planet.position).applyMatrix4(camera.matrixWorldInverse)
      star.radius = -(star.ringed ? .34 : .153)*star.planet.scale.x*pixels/projected.z
      projected.applyMatrix4(camera.projectionMatrix)
      star.u = projected.x/2
      star.v = -projected.y/2
      star.behind = projected.z < -1 || projected.z > 1
    }
    for (const track of tracks) {
      const bright = highlightedTrack === track
      track.guide.geometry = bright ? track.brightRing : track.normalRing
      track.guide.material.color.setHex(bright ? 0xffb36e : 0xc2e9ee)
      track.guide.material.opacity = bright ? .85 : .32 * Math.max(0,1-view.framing*1.6)
    }
    renderer.render(scene,camera)
  }
  atlas.prepend(canvas)
  atlas.classList.add('spatial')
  return {sun, render, resize, sweep, advance, rotate, orientation, direction, get overview(){return overview}}
}
