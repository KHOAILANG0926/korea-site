import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { CITY_SIZE, CHUNK, chunkAt, chunkSpaces, type Space } from './city'
import { random, surface, shadowTexture } from './materials'
import { streetscape } from './streetscape'
export type Zone={x0:number;x1:number;z0:number;z1:number}
export type Portal={id:string;name:string;address:string;x:number;z:number;space?:Space}
export type Decor='warm'|'green'|'minimal'
export type Condition='clear'|'cloudy'|'rain'|'snow'|'unknown'
export type World={scene:T.Scene;obstacles:Zone[];bounds:Zone;doors:Portal[];spawn:[number,number];update:(x:number,z:number)=>boolean;weather:(c:Condition,night:boolean)=>void;dispose:()=>void}
export const PLAYER_RADIUS=.29
export function blocked(x:number,z:number,obstacles:Zone[],bounds:Zone){
 const r=PLAYER_RADIUS;return x-r<bounds.x0||x+r>bounds.x1||z-r<bounds.z0||z+r>bounds.z1||obstacles.some(b=>x+r>b.x0&&x-r<b.x1&&z+r>b.z0&&z-r<b.z1)
}
export function move(x:number,z:number,dx:number,dz:number,obstacles:Zone[],bounds:Zone):[number,number]{
 const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.13));for(let i=0;i<n;i++){if(!blocked(x+dx/n,z,obstacles,bounds))x+=dx/n;if(!blocked(x,z+dz/n,obstacles,bounds))z+=dz/n}return [x,z]
}
type TreePart={geometry:T.BufferGeometry;material:T.Material}
let treePromise:Promise<TreePart[]>|undefined
const photos:Record<string,T.Texture>={}
const photoKeys=['plaster','plaster-normal','paving','paving-normal','paving-rough','wood','wood-normal','wood-rough','brick','brick-normal','brick-rough']
export function loadTree(){return treePromise??=(async()=>{const l=new GLTFLoader();l.setMeshoptDecoder(MeshoptDecoder);const texLoader=new T.TextureLoader();const [gltf,maps]=await Promise.all([l.loadAsync('/design/plaza/tree.glb'),Promise.all(photoKeys.map(k=>texLoader.loadAsync('/design/plaza/'+k+'.webp')))]);photoKeys.forEach((k,i)=>{const tex=maps[i];tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=4;if(!k.endsWith('normal')&&!k.endsWith('rough'))tex.colorSpace=T.SRGBColorSpace;photos[k]=tex});gltf.scene.updateMatrixWorld(true);const parts:TreePart[]=[];gltf.scene.traverse(o=>{if(o instanceof T.Mesh){const geometry=o.geometry.clone();for(const key of ["position","normal"]){const a=geometry.getAttribute(key);if(a){const xyz=new Float32Array(a.count*3);for(let i=0;i<a.count;i++){xyz[i*3]=a.getX(i);xyz[i*3+1]=a.getY(i);xyz[i*3+2]=a.getZ(i)}geometry.setAttribute(key,new T.BufferAttribute(xyz,3))}}geometry.applyMatrix4(o.matrixWorld);const material=o.material as T.MeshStandardMaterial;material.side=T.DoubleSide;parts.push({geometry,material})}});return parts})().catch(e=>{treePromise=undefined;throw e})}
const boxGeom=new T.BoxGeometry(1,1,1),rounded=new RoundedBoxGeometry(1,1,1,1,.09),cylGeom=new T.CylinderGeometry(1,1,1,16),sphere=new T.SphereGeometry(1,12,8),cone=new T.ConeGeometry(1,1,20)
const dummy=new T.Object3D()
type Batch={m:T.Material;g:T.BufferGeometry;transforms:T.Matrix4[];shadows:boolean}
function builder(container:T.Group){
 const batches=new Map<string,Batch>()
 const add=(g:T.BufferGeometry,m:T.Material,x:number,y:number,z:number,sx:number,sy:number,sz:number,rx=0,ry=0,rz=0,shadows=true)=>{
  const key=g.uuid+m.uuid+shadows;let b=batches.get(key);if(!b){b={g,m,transforms:[],shadows};batches.set(key,b)}
  dummy.position.set(x,y,z);dummy.rotation.set(rx,ry,rz);dummy.scale.set(sx,sy,sz);dummy.updateMatrix();b.transforms.push(dummy.matrix.clone())
 }
 const finish=()=>{for(const b of batches.values()){const mesh=new T.InstancedMesh(b.g,b.m,b.transforms.length);b.transforms.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.castShadow=b.shadows;mesh.receiveShadow=b.shadows;container.add(mesh)}}
 return {add,finish,box:(m:T.Material,x:number,y:number,z:number,sx:number,sy:number,sz:number,ry=0)=>add(boxGeom,m,x,y,z,sx,sy,sz,0,ry),round:(m:T.Material,x:number,y:number,z:number,sx:number,sy:number,sz:number,ry=0)=>add(rounded,m,x,y,z,sx,sy,sz,0,ry),cyl:(m:T.Material,x:number,y:number,z:number,r:number,h:number)=>add(cylGeom,m,x,y,z,r,h,r)}
}
function sign(name:string,bg:string){const c=document.createElement('canvas');c.width=512;c.height=112;const ctx=c.getContext('2d')!;ctx.fillStyle=bg;ctx.fillRect(0,0,512,112);ctx.strokeStyle='#e5cba5';ctx.lineWidth=5;ctx.strokeRect(8,8,496,96);ctx.fillStyle='#fff2d3';ctx.font='bold 47px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(name,256,56,472);const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;return new T.MeshBasicMaterial({map:texture})}
function createSky(){
 const geometry=new T.SphereGeometry(235,32,16)
 const material=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{night:{value:0},cloud:{value:0}},vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`
 varying vec3 v;uniform float night;uniform float cloud;
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
 void main(){vec3 d=normalize(v);float h=clamp(d.y,0.,1.);vec3 day=mix(vec3(.95,.87,.77),vec3(.35,.68,.88),pow(h,.42));vec3 sky=mix(day,vec3(.085,.13,.22)+h*.035,night);sky=mix(sky,vec3(.48,.53,.57),cloud*.72);
 vec2 p=d.xz/(max(.12,h)+.25)*4.;float n=noise(p)*.5+noise(p*2.)*.27+noise(p*4.)*.13+noise(p*8.)*.10;float c=smoothstep(.55,.76,n)*smoothstep(.03,.20,h);sky=mix(sky,mix(vec3(1.,.94,.85),vec3(.2,.24,.32),night),c*.83);gl_FragColor=vec4(sky,1.);}
 `})
 const sky=new T.Mesh(geometry,material);return sky
}
export function makeWorld(interior:Space|null,treeParts:TreePart[],decor:Decor='warm',overrides:Record<string,string>={}):World{
 const scene=new T.Scene();scene.fog=new T.FogExp2(0xcbd4cf,.006)
 // A soft hemispherical reflection field supports moist stone, glass and painted metal.
 const envCanvas=document.createElement('canvas');envCanvas.width=256;envCanvas.height=128
 const ec=envCanvas.getContext('2d')!,eg=ec.createLinearGradient(0,0,0,128)
 eg.addColorStop(0,'#90abb3');eg.addColorStop(.45,'#dfdace');eg.addColorStop(.55,'#8f8b72');eg.addColorStop(1,'#3b3c32');ec.fillStyle=eg;ec.fillRect(0,0,256,128)
 const environment=new T.CanvasTexture(envCanvas);environment.colorSpace=T.SRGBColorSpace;environment.mapping=T.EquirectangularReflectionMapping;scene.environment=environment;scene.environmentIntensity=.4
 const sky=createSky();if(!interior)scene.add(sky)
 const hemi=new T.HemisphereLight(0xfff2d6,0x9ca8a5,2.0),sun=new T.DirectionalLight(0xffdfac,3.0);scene.add(hemi,sun,sun.target)
 sun.position.set(-28,42,24);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.radius=3;Object.assign(sun.shadow.camera,{left:-35,right:35,top:35,bottom:-35,near:1,far:110});sun.shadow.normalBias=.04;sun.shadow.bias=-.00015
 const plaster={map:photos.plaster,normalMap:photos['plaster-normal'],normalScale:new T.Vector2(.5,.5)},paving={map:photos.paving,normalMap:photos['paving-normal'],normalScale:new T.Vector2(.9,.9),roughnessMap:photos['paving-rough']},wood={map:photos.wood,normalMap:photos['wood-normal'],normalScale:new T.Vector2(.65,-.65),roughnessMap:photos['wood-rough']},roofTex=surface('roof'),grassTex=surface('grass')
 const materials:T.Material[]=[]
 const M=(color:number,roughness=.85,maps:object={})=>{const m=new T.MeshStandardMaterial({color,roughness,...maps});materials.push(m);return m}
 const cream=M(0xffe7c9,.85,plaster),trim=M(0xf8ead4,.82,plaster),stone=M(0xf4f0e7,.78,paving),woodMat=M(0xd6b58f,.75,wood),dark=M(0x3f3630,.8,wood),metal=M(0x4f5350,.6),grass=M(0xffffff,.98,grassTex),glass=M(0x314b56,.26),warm=M(0xffc67a,.6,{emissive:0xdf8b35,emissiveIntensity:.9}),linen=M(0xf4e3c6),green=M(0x66826d),leaf=M(0x64883d),flower=[M(0xd77480),M(0xefb346),M(0x9a82c7),M(0xffe5c6)]
 const brick=M(0xd6c1ac,.85,{map:photos.brick,normalMap:photos['brick-normal'],normalScale:new T.Vector2(.65,-.65),roughnessMap:photos['brick-rough']})
 const waterMat=M(0x6c9ca9,.29,{metalness:.23});const windowCanvas=document.createElement('canvas');windowCanvas.width=256;windowCanvas.height=256;const wg=windowCanvas.getContext('2d')!;const wgGrad=wg.createLinearGradient(0,0,0,256);wgGrad.addColorStop(0,'#514537');wgGrad.addColorStop(.35,'#b57d46');wgGrad.addColorStop(.72,'#d9ad75');wgGrad.addColorStop(1,'#6a4a29');wg.fillStyle=wgGrad;wg.fillRect(0,0,256,256);for(let row=0;row<3;row++){wg.fillStyle='#604525';wg.fillRect(5,70+row*60,246,9);for(let col=0;col<9;col++){const xx=12+col*26,yy=45+row*60;wg.fillStyle=['#b98747','#d5b87a','#b47243','#c6a864'][col%4];wg.beginPath();wg.ellipse(xx,yy+12,11,13,0,0,Math.PI*2);wg.fill()}}wg.fillStyle='#c3d7d919';wg.beginPath();wg.moveTo(22,0);wg.lineTo(90,0);wg.lineTo(180,256);wg.lineTo(112,256);wg.fill();const windowMap=new T.CanvasTexture(windowCanvas);windowMap.colorSpace=T.SRGBColorSpace;const windowMat=M(0xffffff,.49,{map:windowMap,emissive:0x8b582b,emissiveIntensity:.4});const shadowMap=shadowTexture(),shadowMat=new T.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});materials.push(shadowMat)
 const gable=new T.Shape();gable.moveTo(-.5,0);gable.lineTo(0,1);gable.lineTo(.5,0);gable.closePath();const gableGeom=new T.ShapeGeometry(gable);const shadowGeom=new T.PlaneGeometry(1,1),signGeom=new T.PlaneGeometry(1,1),colorCache=new Map<string,T.MeshStandardMaterial>(),nameCache=new Map<string,T.MeshBasicMaterial>()
 const tint=(color:number,kind:'wall'|'roof')=>{let m=colorCache.get(kind+color);if(!m){m=M(color,.8,kind==='wall'?plaster:roofTex);colorCache.set(kind+color,m)}return m}
 const names=(name:string)=>{let m=nameCache.get(name);if(!m){m=sign(name,'#36574a');nameCache.set(name,m);materials.push(m)}return m}
 type Piece={group:T.Group;obstacles:Zone[];doors:Portal[];dispose?:()=>void}
 const chunks=new Map<string,Piece>();const obstacles:Zone[]=[],doors:Portal[]=[]
 const bounds=interior?{x0:-6.3,x1:6.3,z0:-5.75,z1:5.75}:{x0:-CITY_SIZE/2,x1:CITY_SIZE/2,z0:-CITY_SIZE/2,z1:CITY_SIZE/2}
 const ground=new T.Mesh(new T.PlaneGeometry(CITY_SIZE,CITY_SIZE),stone);ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);const uv=ground.geometry.attributes.uv;for(let k=0;k<uv.count;k++)uv.setXY(k,uv.getX(k)*125,uv.getY(k)*125)
 function piece(i:number,j:number):Piece{
  const group=new T.Group(),b=builder(group),obs:Zone[]=[],ps:Portal[]=[],r=random((i+20)*499+j+20)
  let detail:ReturnType<typeof streetscape>|undefined
  const X=i*CHUNK,Z=j*CHUNK
  function collision(x:number,z:number,w:number,d:number){obs.push({x0:x-w/2,x1:x+w/2,z0:z-d/2,z1:z+d/2})}
  function shade(x:number,z:number,w:number,d:number){b.add(shadowGeom,shadowMat,x,.025,z,w,d,1,-Math.PI/2,0,0,false)}
  function tree(x:number,z:number,s=1){const yaw=r()*Math.PI*2;for(const p of treeParts)b.add(p.geometry,p.material,x,0,z,s,s,s,0,yaw);shade(x,z,4*s,4*s);collision(x,z,.58*s,.58*s)}
  function bench(x:number,z:number,ry=0){for(let n=0;n<4;n++)b.round(woodMat,x,.51+n*.012,z+(n-1.5)*.105,1.7,.085,.1,ry)
   for(let n=0;n<3;n++)b.round(woodMat,x+Math.sin(ry)*.2,.73+n*.14,z+Math.cos(ry)*.2,1.7,.10,.07,ry)
   for(const dx of [-.66,.66])b.round(metal,x+Math.cos(ry)*dx,.24,z-Math.sin(ry)*dx,.13,.48,.49,ry)
   shade(x,z,2,1);collision(x,z,ry===0?1.8:.7,ry===0?.7:1.8)}
  function lamp(x:number,z:number){b.cyl(metal,x,.13,z,.18,.26);b.cyl(metal,x,1.72,z,.046,3.1);b.round(metal,x,3.25,z,.28,.10,.28);b.round(warm,x,3.45,z,.22,.31,.22);b.add(cone,metal,x,3.72,z,.21,.24,.21);shade(x,z,.6,.6)}
  function planter(x:number,z:number,w=1.5){b.round(woodMat,x,.23,z,w,.46,.78);b.box(dark,x,.46,z,w-.08,.055,.70);for(let k=0;k<22;k++){const dx=(r()-.5)*(w-.18),dz=(r()-.5)*.6,ht=.17+r()*.32;b.cyl(leaf,x+dx,.48+ht/2,z+dz,.018,ht);b.add(sphere,leaf,x+dx-.04,.54+ht*.55,z+dz,.11,.036,.07,0,r()*6);b.add(sphere,flower[k%4],x+dx,.48+ht,z+dz,.055,.07,.055)}shade(x,z,w+1,1.5);collision(x,z,w,.78)}
  function seating(x:number,z:number){b.cyl(woodMat,x,.73,z,.63,.09);b.cyl(metal,x,.33,z,.05,.66);for(const a of [0,Math.PI/2,Math.PI,3*Math.PI/2]){const xx=x+Math.cos(a)*.91,zz=z+Math.sin(a)*.91;b.round(woodMat,xx,.47,zz,.42,.08,.43,a);for(const dx of [-.15,.15])b.cyl(metal,xx+dx,.23,zz,.025,.46);b.round(woodMat,xx+Math.cos(a)*.2,.77,zz+Math.sin(a)*.2,.09,.42,.43,a)}
   b.cyl(woodMat,x,1.65,z,.035,3.3);b.add(cone,linen,x,2.91,z,1.65,.47,1.65);shade(x,z,3.1,3.1);collision(x,z,2.1,2.1)}
  function building(s:Space){
   const {x,z,w,d,front}=s,h=6.1+(s.kind==='home'?.3:0),wall=tint(s.color,'wall'),roof=tint(s.roof,'roof'),fz=z+front*(d/2+.06)
   b.box(wall,x,h/2,z,w,h,d);collision(x,z,w+.1,d+.1);shade(x,z,w+2,d+2)
   b.box(trim,x,.14,z,w+.16,.27,d+.17);b.box(trim,x,3.04,z,w+.19,.15,d+.19);b.box(trim,x,h-.09,z,w+.22,.21,d+.22)
   // Pitched tile roofs, edge flashings, eaves, chimney.
   const incline=Math.atan2(1.32,d/2),len=Math.hypot(d/2,1.32)
   if(s.id==="1-3"||s.id==="1-5"){b.box(trim,x,h+.16,z,w+.25,.31,d+.25);for(const side of [-1,1]){b.box(wall,x,h+.37,z+side*d/2,w,.49,.18);b.box(wall,x+side*w/2,h+.37,z,.18,.49,d)}b.round(metal,x-1.9,h+.52,z-1.4,1.05,.78,.76);b.box(cream,x-1.9,h+.97,z-1.4,1.15,.12,.85)}else{for(const side of [-1,1]){b.add(boxGeom,roof,x,h+.64,z+side*d/4,w+.52,.18,len+.31,side*incline)
    for(let n=0;n<Math.floor(w/.26);n++)b.add(cylGeom,roof,x-w/2-.11+n*.26,h+.72,z+side*d/4,.09,len+.25,.09,Math.PI/2+side*incline)
    b.add(boxGeom,trim,x,h+.01,z+side*(d/2+.14),w+.52,.15,.27)}
   for(const xx of [x-w/2,x+w/2])b.add(gableGeom,wall,xx,h,z,d,1.32,1,0,xx<x?-Math.PI/2:Math.PI/2)
   for(let n=0;n<Math.floor(w/.36);n++)b.add(cylGeom,roof,x-w/2+n*.36,h+1.36,z,.14,.36,.14,0,0,Math.PI/2)
   b.round(cream,x+w*.27,h+1.38,z-.4,.52,1.22,.52);b.box(trim,x+w*.27,h+2.02,z-.4,.70,.14,.70)}
   // Architectural windows on front/back and sides, trim and sill, illuminated interiors.
   for(const face of [-1,1])for(let n=0;n<3;n++){const xx=x-w/2+(n+.5)*w/3,zz=z+face*(d/2+.045)
    b.round(trim,xx,4.59,zz,1.30,1.62,.17);b.box(dark,xx,4.6,zz+face*.09,1.05,1.35,.07);b.box(n===1?glass:warm,xx,4.6,zz+face*.132,.90,1.20,.035)
    b.box(woodMat,xx,4.60,zz+face*.17,.065,1.24,.035);b.box(woodMat,xx,4.60,zz+face*.17,.91,.06,.035);b.round(trim,xx,3.85,zz+face*.12,1.40,.14,.32)
   }
   for(const side of [-1,1])for(let n=0;n<2;n++){const xx=x+side*(w/2+.04),zz=z+(n-.5)*d*.45;b.round(trim,xx,4.6,zz,.14,1.48,1.29);b.box(glass,xx+side*.09,4.6,zz,.06,1.23,1.03);b.box(woodMat,xx+side*.13,4.6,zz,.03,1.24,.055);b.box(woodMat,xx+side*.13,4.6,zz,.03,.055,1.03);b.round(trim,xx+side*.1,3.88,zz,.31,.14,1.34)}
   if(s.kind==='store'){
    // Deep storefront bays, colored awning, visible illuminated displays and props.
    for(const side of [-1,1]){const xx=x+side*w*.27
      b.box(dark,xx,1.48,fz,w*.35,2.68,.16);b.box(windowMat,xx,1.55,fz+front*.1,w*.32,2.38,.055)
      for(const k of [-.28,.28])b.box(woodMat,xx+k*w*.32,1.55,fz+front*.145,.075,2.45,.07)
      b.box(woodMat,xx,.86,fz+front*.19,w*.32,.11,.12)
      b.round(woodMat,xx,.39,fz+front*.65,w*.28,.78,.67)
      for(let q=0;q<12;q++){const fx=xx+(q%6-2.5)*w*.044,zz=fz+front*(.45+Math.floor(q/6)*.26);b.add(sphere,flower[(q+nSign(s.id))%4],fx,.87+r()*.08,zz,.09,.09,.09)}
    }
    const awning=s.x<0&&s.z<0?roof:green;const awningDepth=1.7
    for(let q=0;q<Math.floor(w/.45);q++){const xx=x-w/2+.25+q*.45;b.add(boxGeom,q%5===0?linen:awning,xx,2.92,fz+front*.84,.45,.08,awningDepth,front*.24);b.round(q%5===0?linen:awning,xx,2.67,fz+front*1.65,.45,.21,.08)}
    for(const side of [-1,1]){b.cyl(metal,x+side*w*.4,1.3,fz+front*1.55,.026,2.6)}
   }else{for(const side of [-1,1]){const xx=x+side*w*.27;b.round(trim,xx,1.7,fz,1.4,1.6,.16);b.box(warm,xx,1.69,fz+front*.11,1.14,1.34,.06);b.box(woodMat,xx,1.69,fz+front*.16,.065,1.34,.05)}}
   b.round(dark,x,1.25,fz,1.30,2.50,.19);b.box(glass,x,1.41,fz+front*.13,1.0,1.88,.07);b.box(woodMat,x,1.10,fz+front*.18,1.0,.08,.07);b.add(sphere,metal,x+.43,1.04,fz+front*.22,.06,.045,.05)
   b.box(trim,x,.055,fz+front*.47,1.75,.11,.65)
   b.box(woodMat,x,3.48,fz+front*.11,4.0,.84,.14)
   b.add(signGeom,names(s.name),x,3.48,fz+front*.16,3.8,.7,1,0,front===1?0:Math.PI,0,false)
   for(const side of [-1,1]){b.box(metal,x+side*1.24,2.34,fz+front*.24,.12,.19,.18);b.round(warm,x+side*1.24,2.12,fz+front*.29,.17,.24,.17)}
   ps.push({id:s.id,name:s.name,address:s.address,x,z:fz+front*1.2,space:s})
  }
  function nSign(id:string){return id.split('').reduce((a,v)=>a+v.charCodeAt(0),0)}
  if(!interior){
   if(j===-1){
    const water=waterMat;b.box(water,X,.025,Z,CHUNK, .06,26);b.box(stone,X,.06,Z-17,CHUNK,.14,8);b.box(stone,X,.06,Z+17,CHUNK,.14,8)
    for(const zz of [Z-13.6,Z+13.6])for(let k=-24;k<=24;k+=3){b.round(trim,X+k,.55,zz,.18,1.12,.18);b.box(woodMat,X+k+1.5,1.02,zz,2.75,.11,.11);if(k%6===0)lamp(X+k,zz+(zz>Z?1:-1)*1.3)}
    if(i%2===0){b.box(stone,X,.23,Z,6,.45,28);for(const side of [-1,1]){b.box(trim,X+side*3.1,.85,Z,.3,1.19,28);for(let k=-12;k<=12;k+=3)b.round(trim,X+side*3.1,1.13,Z+k,.38,.32,.38)}
      collision(X-14.4,Z,21.4,26);collision(X+14.4,Z,21.4,26)
    }else collision(X,Z,50,26)
    for(const zz of [Z-21,Z+21])for(const x of [X-18,X+18])tree(x,zz,.8)
   }else{
    for(const s of chunkSpaces(i,j))building({...s,name:overrides[s.id]?.trim()||s.name})
    if(i===0&&j===0){
     detail=streetscape({wood:woodMat,brick,trim,metal,glass,glow:warm,paint:green,foliage:leaf});group.add(detail.group);obs.push(...detail.obstacles)
     b.cyl(trim,0,.045,-2,5.4,.1);b.cyl(grass,0,.085,-2,4.98,.11);tree(0,-2,1.46)
     for(const [x,z,yaw] of [[0,2.3,0],[0,-6.3,0],[-4.3,-2,Math.PI/2],[4.3,-2,Math.PI/2]])bench(x,z,yaw)
     for(const [x,z] of [[-10,5.5],[-9.2,9],[10,1],[9.5,8],[-8,-14],[8,-14]]){if(z>0)seating(x,z);else planter(x,z)}
     for(const [x,z] of [[-6,13],[6,13],[-6,7],[6,7],[-7,-9],[7,-9],[-9,-18],[9,-18]]){tree(x,z,.78+r()*.22);if(z>5)planter(x+(x>0?1.1:-1.1),z+1,1.1)}
     planter(-5.7,6,1.8);planter(5.7,6,1.8)
    }else{
     for(const [x,z] of [[X-6,Z-12],[X+6,Z-12],[X-6,Z+12],[X+6,Z+12]])tree(x,z,.85+r()*.25)
     planter(X-4,Z+2);planter(X+4,Z+2);bench(X-5,Z-3,Math.PI/2);bench(X+5,Z-3,Math.PI/2)
    }
    for(const [x,z] of [[X-6,Z+18],[X+6,Z+18],[X-6,Z-18],[X+6,Z-18]])lamp(x,z)
   }
  }else{
   // Furnished, fully enclosed sample interiors; customization is preview-only.
   b.box(stone,0,-.11,0,13,.2,12);b.box(cream,0,2,-6,13,4,.25);b.box(cream,-6.5,2,0,.25,4,12);b.box(cream,6.5,2,0,.25,4,12);b.box(cream,-3.9,2,6,5.2,4,.25);b.box(cream,3.9,2,6,5.2,4,.25);b.box(cream,0,3.4,6,2.8,1.2,.25);b.box(trim,0,4.05,0,13,.15,12)
   b.box(woodMat,0,.04,0,12.7,.07,11.7)
   for(const x of [-3,3]){b.round(trim,x,2.5,-5.78,3.2,2.15,.17);b.box(warm,x,2.5,-5.66,3,2,.06);b.box(woodMat,x,2.5,-5.60,.07,2.0,.06);b.box(woodMat,x,2.5,-5.60,3,.06,.06)}
   for(const x of [-4.8,4.8]){b.cyl(metal,x,3.3,-.6,.028,1.2);b.add(cone,warm,x,2.73,-.6,.48,.35,.48)}
   if(interior.kind==='home'){
    const cloth=decor==='green'?green:decor==='minimal'?trim:linen
    b.round(woodMat,-3.6,.39,-2.6,2.5,.72,1.03);b.round(cloth,-3.6,.77,-2.6,2.43,.20,.93);b.round(cloth,-3.6,1.16,-3.02,2.45,.66,.25);b.round(cloth,-4.7,.94,-2.6,.25,.48,.94);b.round(cloth,-2.5,.94,-2.6,.25,.48,.94);collision(-3.6,-2.6,2.5,1.05)
    b.round(woodMat,2.8,.36,-3.7,2.2,.69,3.0);b.round(cloth,2.8,.76,-3.7,2.13,.19,2.9);b.round(trim,2.8,.92,-4.75,1.9,.14,.58);collision(2.8,-3.7,2.2,3.0)
    b.round(woodMat,-3.6,.42,-.9,1.7,.11,.7);for(const x of [-4.3,-2.9])b.cyl(metal,x,.19,-.9,.05,.38);collision(-3.6,-.9,1.7,.7)
    b.box(decor==='minimal'?cream:green,-.7,.075,-.8,3.5,.02,2.7)
    b.round(woodMat,5.7,.65,1.6,1.15,1.3,2.8);for(let k=0;k<4;k++)b.box(trim,5.1,.22+k*.29,1.6,.08,.20,2.6);collision(5.7,1.6,1.15,2.8)
    planter(-5.1,1.5,.85);planter(4.7,4.4,.85)
   }else{
    b.round(woodMat,-4.7,.78,-3.5,2.25,1.54,3.0);b.round(trim,-4.7,1.58,-3.5,2.3,.12,3.05);collision(-4.7,-3.5,2.25,3)
    for(const [x,z] of [[-2,0],[2,0],[3,-3]])seating(x,z)
    for(let q=0;q<10;q++)b.add(sphere,flower[q%4],-5.1+(q%5)*.21,1.72,-3.7+Math.floor(q/5)*.25,.11,.11,.11)
   }
   ps.push({id:'0',name:'광장으로',address:'0',x:0,z:4.9})
  }
  b.finish();scene.add(group);return {group,obstacles:obs,doors:ps,dispose:detail?.dispose}
 }
 if(interior){const p=piece(0,0);chunks.set('0,0',p);obstacles.push(...p.obstacles);doors.push(...p.doors);ground.visible=false;scene.background=new T.Color(0xd6c2a4);const ambient=new T.AmbientLight(0xffdfba,1.4);scene.add(ambient);sun.castShadow=false}
 let activeKey=''
 function update(x:number,z:number){
  if(interior)return false
  const [i,j]=chunkAt(x,z),key=i+','+j;if(key===activeKey)return false;activeKey=key
  const wanted=new Set<string>();for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++)if(Math.abs(a)<=5&&Math.abs(b)<=5){const k=a+','+b;wanted.add(k);if(!chunks.has(k))chunks.set(k,piece(a,b))}
  for(const [k,p] of chunks)if(!wanted.has(k)){p.group.traverse(o=>{if(o instanceof T.InstancedMesh)o.dispose()});scene.remove(p.group);p.dispose?.();chunks.delete(k)}
  obstacles.length=doors.length=0;for(const p of chunks.values()){obstacles.push(...p.obstacles);doors.push(...p.doors)}
  sky.position.set(x,0,z);sun.target.position.set(x,0,z);sun.position.set(x-28,42,z+24);sun.target.updateMatrixWorld();return true
 }
 if(!interior){
  // Distant Seoul hills/tower are landmarks, not walkable blocking objects.
  const landmarks=new T.Group(),b=builder(landmarks),hill=M(0x71916b),hill2=M(0x94ae8c),white=M(0xd9dfd3)
  for(let i=0;i<11;i++){b.add(sphere,i%2?hill:hill2,-190+i*38,-1,-226,37,17+(i%3)*8,29)}
  b.add(sphere,hill,85,-1,-203,40,27,35);b.cyl(white,85,36,-203,.75,23);b.cyl(metal,85,47.6,-203,2.8,1.6);b.cyl(white,85,51.7,-203,.24,7)
  b.finish();scene.add(landmarks);update(0,13)
 }
 const accents:T.PointLight[]=[]
 if(!interior)for(const [x,y,z,power] of [[-14,2.8,-12,14],[-15,2.8,0,16],[6,3.2,7,13]]){
  const light=new T.PointLight(0xffbd77,power,8,2);light.position.set(x,y,z);scene.add(light);accents.push(light)
 }
 function weather(c:Condition,night:boolean){if(interior)return;const overcast=c==='rain'||c==='snow'||c==='cloudy';sky.material.uniforms.night.value=night?1:0;sky.material.uniforms.cloud.value=overcast?1:0;hemi.intensity=night?.62:overcast?1.75:2;sun.intensity=night?.18:overcast?.88:3;sun.color.set(night?0xa9c2ed:overcast?0xdce1df:0xffdfac);(scene.fog as T.FogExp2).color.set(night?0x27384e:overcast?0xaebcc1:0xd1e1e8);(scene.fog as T.FogExp2).density=overcast?.013:.007;stone.roughness=c==='rain'?.35:.78;warm.emissiveIntensity=night?1.9:.65;accents.forEach((l,i)=>{l.intensity=(night?22:overcast?15:9)+(i===1?3:0)})}
 return {scene,obstacles,bounds,doors,spawn:interior?[0,4]:[0,13],update,weather,dispose:()=>{scene.traverse(o=>{if(o instanceof T.InstancedMesh)o.dispose()});for(const p of chunks.values())p.dispose?.();environment.dispose();ground.geometry.dispose();sky.geometry.dispose();sky.material.dispose();shadowGeom.dispose();signGeom.dispose();gableGeom.dispose();for(const m of materials){if(m instanceof T.MeshBasicMaterial&&m.map)m.map.dispose();m.dispose()}for(const s of [roofTex,grassTex]){s.map.dispose();s.bumpMap.dispose()}windowMap.dispose();sun.shadow.dispose();scene.clear()}}
}
