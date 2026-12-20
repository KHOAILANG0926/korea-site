import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { random } from './materials'
import type { Zone } from './world'

/** Close-range art pass, confined to the central square and its west connecting alley. */
export function streetscape(m: { wood:T.Material; brick:T.Material; trim:T.Material; metal:T.Material; glass:T.Material; glow:T.Material; paint:T.Material; foliage:T.Material }) {
 const group=new T.Group(),obstacles:Zone[]=[],r=random(581),owned:T.Material[]=[],geometries:T.BufferGeometry[]=[]
 const geometry=<G extends T.BufferGeometry>(g:G)=>{geometries.push(g);return g}
 const box=geometry(new T.BoxGeometry(1,1,1)),round=geometry(new RoundedBoxGeometry(1,1,1,2,.045)),cylinder=geometry(new T.CylinderGeometry(1,1,1,14)),ball=geometry(new T.SphereGeometry(1,16,10)),torus=geometry(new T.TorusGeometry(1,.15,8,24)),plane=geometry(new T.PlaneGeometry(1,1))
 const material=(color:number,extra:T.MeshStandardMaterialParameters={})=>{const mat=new T.MeshStandardMaterial({color,roughness:.75,...extra});owned.push(mat);return mat}
 const teal=material(0x527a76,{metalness:.32,roughness:.38}),rubber=material(0x292d29),pot=material(0x8a5b41),soil=material(0x35372a),cloth=material(0x526759),linen=material(0xe1d1ae),foliage=[m.foliage,material(0x476140),material(0x70814b)]
 const batches=new Map<string,{g:T.BufferGeometry;m:T.Material;transforms:T.Matrix4[]}>(),dummy=new T.Object3D()
 function add(g:T.BufferGeometry,mat:T.Material,x:number,y:number,z:number,sx=1,sy=1,sz=1,rx=0,ry=0,rz=0){
  const key=g.uuid+mat.uuid;if(!batches.has(key))batches.set(key,{g,m:mat,transforms:[]})
  dummy.position.set(x,y,z);dummy.scale.set(sx,sy,sz);dummy.rotation.set(rx,ry,rz);dummy.updateMatrix();batches.get(key)!.transforms.push(dummy.matrix.clone())
 }
 const cube=(mat:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,ry=0)=>add(box,mat,x,y,z,w,h,d,0,ry)
 const collision=(x:number,z:number,w:number,d:number)=>obstacles.push({x0:x-w/2,x1:x+w/2,z0:z-d/2,z1:z+d/2})
 function pipe(points:T.Vector3[],radius=.035){const g=geometry(new T.TubeGeometry(new T.CatmullRomCurve3(points),points.length*5,radius,6,false));add(g,m.metal,0,0,0)}
 const leafShape=new T.Shape();leafShape.moveTo(0,-.5);leafShape.quadraticCurveTo(.42,-.1,0,.5);leafShape.quadraticCurveTo(-.42,-.1,0,-.5)
 const leaf=geometry(new T.ShapeGeometry(leafShape,7));const p=leaf.attributes.position
 for(let i=0;i<p.count;i++)p.setZ(i,.14*Math.sin((p.getY(i)+.5)*Math.PI));leaf.computeVertexNormals()
 foliage.forEach(mat=>{if(mat instanceof T.MeshStandardMaterial)mat.side=T.DoubleSide})
 function plant(x:number,z:number,scale=1){
  add(cylinder,pot,x,.25*scale,z,.24*scale,.5*scale,.24*scale)
  add(torus,pot,x,.49*scale,z,.25*scale,.25*scale,.25*scale,Math.PI/2)
  add(cylinder,soil,x,.47*scale,z,.205*scale,.025,.205*scale)
  for(let i=0;i<56;i++){const a=i*2.399,spread=r()*.32*scale,h=(.65+r()*.55)*scale
   add(leaf,foliage[i%3],x+Math.cos(a)*spread,h,z+Math.sin(a)*spread,.18*scale,.33*scale,.2*scale,r()*1.5,a,r()*.8)
  }
  collision(x,z,.55*scale,.55*scale)
 }
 // Rounded kerbstones, mortar gaps and strips of exposed masonry make facades read in depth.
 for(const s of [{x:-15,z:-6,w:10,d:9},{x:15,z:-6,w:10,d:9},{x:-16,z:13,w:10,d:9},{x:16,z:13,w:10,d:9}]){
  for(const face of [-1,1]){
   const z=s.z+face*(s.d/2+.11)
   for(const dx of [-1,1])cube(m.brick,s.x+dx*s.w*.29,.48,z,s.w*.4,.88,.10)
   for(let n=0;n<16;n++)add(round,m.trim,s.x-s.w/2+.3+n*.625,.065,z+face*.18,.60,.13,.32)
  }
  for(const side of [-1,1]){
   const x=s.x+side*(s.w/2+.1)
   cube(m.brick,x,.48,s.z,.12,.88,s.d)
   pipe([new T.Vector3(x,5.9,s.z-2.5),new T.Vector3(x+side*.17,5.5,s.z-2.5),new T.Vector3(x+side*.17,.35,s.z-2.5),new T.Vector3(x+side*.4,.15,s.z-2.5)])
   for(const y of [1,2.5,4.5])cube(m.metal,x+side*.17,y,s.z-2.5,.17,.04,.15)
  }
 }
 // Two different frontages along the existing four-metre-wide alley; no replacement city plan.
 for(const face of [-1,1]){
  const z=face===1?-14.44:-10.56
  const y=face===1?1.6:1.48
  for(const x of [-18,-12]){
   const blue=face===1&&x===-18
   cube(m.wood,x,y,z,2.02,2.65,.20)
   cube(blue?teal:m.glass,x,y,z+face*.13,1.78,2.4,.045)
   if(!blue){for(let k=0;k<9;k++)cube(m.wood,x-.8+k*.2,y,z+face*.18,.035,2.42,.045);for(const yy of [.36,1.5,2.72])cube(m.wood,x,yy,z+face*.2,1.85,.065,.07)}
   else{cube(m.trim,x,2.25,z+face*.17,1.4,.035,.035);cube(m.metal,x+.62,1.17,z+face*.2,.04,.22,.06)}
   add(round,m.trim,x,2.98,z+face*.1,2.24,.14,.42)
   // Sloped shallow canopies with front hems, brackets and visible timber undersides.
   add(box,x===-18?cloth:linen,x,3.09,z+face*.48,2.3,.055,1,face*.16)
   cube(m.wood,x,2.93,z+face*.87,2.38,.12,.09)
   for(const dx of [-.95,.95])pipe([new T.Vector3(x+dx,2.52,z),new T.Vector3(x+dx,2.93,z+face*.83)])
   cube(m.metal,x+1.1,2.8,z+face*.2,.07,.06,.5)
   add(ball,m.glow,x+1.1,2.72,z+face*.42,.065,.09,.065)
   add(cylinder,m.metal,x+1.1,2.83,z+face*.42,.18,.045,.18)
  }
  // Fine balcony rails and corbel supports, above the pedestrian path.
  const bx=face===1?-15:-18
  cube(m.trim,bx,3.38,z+face*.36,2.6,.13,.8)
  cube(m.wood,bx,4.25,z+face*.72,2.65,.055,.055)
  for(let k=0;k<13;k++)cube(m.metal,bx-1.2+k*.2,3.81,z+face*.72,.022,.85,.022)
  for(const dx of [-1,1])cube(m.trim,bx+dx,3.15,z+face*.21,.12,.42,.35)
 }
 // Air conditioner: housing, louvres, fan ring, brackets and insulated service pipes.
 cube(m.trim,-10.7,3.7,-10.76,1.25,.76,.45)
 for(let k=0;k<11;k++)cube(m.metal,-10.7,3.4+k*.055,-11.01,1.08,.018,.025)
 add(torus,m.metal,-10.42,3.7,-11.04,.24,.24,.24)
 for(const x of [-11.12,-10.28])cube(m.metal,x,3.25,-10.8,.08,.1,.65)
 pipe([new T.Vector3(-10.15,3.5,-10.8),new T.Vector3(-9.95,3.3,-10.8),new T.Vector3(-9.95,1,-10.8)],.045)
 // Cables sag above head height, with varying endpoints and thickness.
 for(let n=0;n<5;n++)pipe([new T.Vector3(-20,5+n*.18,-14.4),new T.Vector3(-15,4.15+n*.1,-12.5),new T.Vector3(-10,5.5+n*.13,-10.55)],.012+n*.0015)
 for(const [x,z,s] of [[-19.4,-14,.85],[-17,-14.05,.6],[-10.5,-14,.7],[-19,-11,.65],[-9.5,2,1.1],[9.6,3,.95]])plant(x,z,s)
 // Parked scooter, composed of curved panels, rubber tyres, metal hubs and mirrors.
 const sx=-17.7,sz=-11.12
 for(const dx of [-.55,.6]){
  add(torus,rubber,sx+dx,.28,sz,.25,.25,.25)
  add(torus,m.metal,sx+dx,.28,sz,.15,.15,.15)
  add(cylinder,m.metal,sx+dx,.28,sz,.045,.13,.045,Math.PI/2)
 }
 add(ball,teal,sx-.35,.63,sz,.48,.29,.25)
 add(ball,teal,sx+.49,.81,sz,.12,.42,.23)
 add(round,rubber,sx-.3,.91,sz,.63,.12,.43)
 cube(teal,sx+.05,.38,sz,.85,.1,.42)
 cube(m.metal,sx+.48,1.25,sz,.06,.05,.68)
 add(ball,m.glass,sx+.61,1.1,sz,.065,.11,.13)
 for(const dz of [-.34,.34]){pipe([new T.Vector3(sx+.48,1.25,sz+dz),new T.Vector3(sx+.43,1.54,sz+dz)]);add(ball,m.metal,sx+.43,1.54,sz+dz,.09,.06,.025)}
 collision(sx,sz,1.65,.55)
 // Crates and service boxes placed against the wall, never across the alley.
 for(let n=0;n<3;n++){
  const x=-12+n*.48,z=-10.94
  cube(m.wood,x,.2,z,.43,.4,.45)
  for(let k=0;k<3;k++)cube(m.metal,x,.1+k*.1,z-.23,.37,.018,.018)
  collision(x,z,.43,.45)
 }
 for(const [x,z] of [[-19.8,-10.8],[19.8,-6]]){cube(m.paint,x,1.1,z,.4,.5,.18);cube(m.metal,x,1.1,z-.1,.015,.45,.02)}
 // A warm hanging sign uses a real name, not a parcel number.
 const c=document.createElement('canvas');c.width=512;c.height=192;const ctx=c.getContext('2d')!
 ctx.fillStyle='#31443c';ctx.fillRect(0,0,512,192);ctx.strokeStyle='#a68c65';ctx.lineWidth=5;ctx.strokeRect(12,12,488,168)
 ctx.fillStyle='#e8d2aa';ctx.font='bold 58px sans-serif';ctx.textAlign='center';ctx.fillText('온기 찻집',256,112)
 const signMap=new T.CanvasTexture(c);signMap.colorSpace=T.SRGBColorSpace
 const signMat=material(0xffffff,{map:signMap,emissive:0xb89157,emissiveMap:signMap,emissiveIntensity:.25})
 cube(m.wood,-10.25,3.27,-12.35,.12,.85,1.8)
 add(plane,signMat,-10.17,3.27,-12.35,1.74,.78,1,0,Math.PI/2)
 pipe([new T.Vector3(-10.25,3.75,-11.65),new T.Vector3(-10.25,4,-10.5)])
 for(const b of batches.values()){
  const mesh=new T.InstancedMesh(b.g,b.m,b.transforms.length);b.transforms.forEach((v,i)=>mesh.setMatrixAt(i,v));mesh.castShadow=true;mesh.receiveShadow=true;mesh.computeBoundingSphere();group.add(mesh)
 }
 return {group,obstacles,dispose:()=>{geometries.forEach(g=>g.dispose());owned.forEach(mat=>mat.dispose());signMap.dispose()}}
}
