import * as THREE from 'three'

export type Zone = { x0: number; x1: number; z0: number; z1: number }
export type Portal = { id: '1-1' | '1-2' | '0'; name: string; x: number; z: number }
export type World = { scene: THREE.Scene; obstacles: Zone[]; bounds: Zone; doors: Portal[]; spawn: [number, number]; dispose: () => void }
export const PLAYER_RADIUS = 0.36
export function blocked(x: number, z: number, obstacles: Zone[], bounds: Zone) {
  const r = PLAYER_RADIUS
  return x-r < bounds.x0 || x+r > bounds.x1 || z-r < bounds.z0 || z+r > bounds.z1 ||
    obstacles.some(b => x+r>b.x0 && x-r<b.x1 && z+r>b.z0 && z-r<b.z1)
}
export function move(x: number, z: number, dx: number, dz: number, obstacles: Zone[], bounds: Zone): [number, number] {
  // Axis-separated collision allows movement along walls. Small steps prevent tunneling.
  const n=Math.max(1, Math.ceil(Math.hypot(dx,dz)/0.15))
  for(let i=0;i<n;i++){
    if(!blocked(x+dx/n,z,obstacles,bounds)) x+=dx/n
    if(!blocked(x,z+dz/n,obstacles,bounds)) z+=dz/n
  }
  return [x,z]
}
const rng = (seed:number) => { let a=seed; return () => { a=(Math.imul(a,1664525)+1013904223)>>>0; return a/4294967296 } }
const material = (color:number, roughness=.85) => new THREE.MeshStandardMaterial({ color, roughness })
function stoneTexture() {
  const c=document.createElement('canvas');c.width=c.height=512
  const g=c.getContext('2d')!, rand=rng(29)
  g.fillStyle='#a89f91';g.fillRect(0,0,512,512)
  for(let j=0;j<8;j++) for(let i=-1;i<8;i++){
    const x=i*84+(j%2)*42,y=j*64, v=rand()*24
    g.fillStyle=`rgb(${190+v},${180+v},${164+v})`;g.fillRect(x+1,y+1,82,62)
    g.fillStyle='#ffffff25';g.fillRect(x+2,y+2,80,2)
  }
  for(let i=0;i<45000;i++){const shade=rand()>.5?255:30;g.fillStyle=`rgba(${shade},${shade},${shade},0.045)`;g.fillRect(rand()*512,rand()*512,1+rand()*2,1+rand()*2)}
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(8,8);t.anisotropy=4;return t
}
export function makeWorld(interior: '1-1'|'1-2'|null): World {
  const scene=new THREE.Scene();scene.background=new THREE.Color(0xb8dce9);scene.fog=new THREE.Fog(0xc6e0e8,40,114)
  const obstacles:Zone[]=[], doors:Portal[]=[], signs:THREE.Mesh[]=[]
  const mat={
    stone: new THREE.MeshStandardMaterial({map:stoneTexture(),roughness:1}),
    cream:material(0xe7d4b3), salmon:material(0xc99e87), sage:material(0xa5ad8b), white:material(0xf2e7d3),
    wood:material(0x875b3b), dark:material(0x53463b), roof:material(0xa85d42), blue:material(0x5b7980), green:material(0x597c52),
    leaf:material(0x60883e), leaf2:material(0x91ad4d), leaf3:material(0xb5c668), bark:material(0x725035),
    glass:new THREE.MeshStandardMaterial({color:0x41646d,roughness:.23,metalness:.15}),
    amber:new THREE.MeshStandardMaterial({color:0xffc67d,emissive:0xe9a34b,emissiveIntensity:.35,roughness:.6}),
    lawn:material(0x8aaa57), pavement:material(0xc0b6a2), water: new THREE.MeshStandardMaterial({color:0x6faebc,roughness:.28,metalness:.16}),
    black:material(0x3c4946), linen:material(0xf0dfba), flowers:material(0xd0888d), purple:material(0x8775ae),
  }
  const geom={box:new THREE.BoxGeometry(1,1,1),leaf:new THREE.IcosahedronGeometry(1,1),cylinder:new THREE.CylinderGeometry(1,1,1,12),cone:new THREE.ConeGeometry(1,1,14),sphere:new THREE.SphereGeometry(1,12,8)}
  type Batch={ geo:THREE.BufferGeometry; material:THREE.Material; matrices:THREE.Matrix4[]; shadow:boolean }
  const batches=new Map<string,Batch>(), dummy=new THREE.Object3D()
  function add(g:keyof typeof geom,m:THREE.Material,x:number,y:number,z:number,sx:number,sy:number,sz:number,rx=0,ry=0,rz=0,shadow=true){
    const key=g+ m.uuid + shadow;let b=batches.get(key)
    if(!b){b={geo:geom[g],material:m,matrices:[],shadow};batches.set(key,b)}
    dummy.position.set(x,y,z);dummy.scale.set(sx,sy,sz);dummy.rotation.set(rx,ry,rz);dummy.updateMatrix();b.matrices.push(dummy.matrix.clone())
  }
  function box(m:THREE.Material,x:number,y:number,z:number,sx:number,sy:number,sz:number,ry=0){add('box',m,x,y,z,sx,sy,sz,0,ry)}
  function cyl(m:THREE.Material,x:number,y:number,z:number,r:number,h:number){add('cylinder',m,x,y,z,r,h,r)}
  function collider(x:number,z:number,w:number,d:number){obstacles.push({x0:x-w/2,x1:x+w/2,z0:z-d/2,z1:z+d/2})}
  const rand=rng(42)
  function tree(x:number,z:number,s=1){
    cyl(mat.bark,x,1.9*s,z,.18*s,3.8*s)
    for(let i=0;i<7;i++){const a=i*2.399;add('cylinder',mat.bark,x+Math.cos(a)*.45*s,2.85*s,z+Math.sin(a)*.45*s,.065*s,1.65*s,.065*s, Math.sin(a)*.57,0,-Math.cos(a)*.57)}
    for(let i=0;i<24;i++){const a=i*2.399,rad=(.5+rand()*1.1)*s;add('leaf',[mat.leaf,mat.leaf2,mat.leaf3][i%3],x+Math.cos(a)*rad,(3.8+rand()*1.4)*s,z+Math.sin(a)*rad,(.65+rand()*.6)*s,(.6+rand()*.55)*s,(.65+rand()*.6)*s,0,rand()*6)}
    collider(x,z,.6*s,.6*s)
  }
  function bench(x:number,z:number,ry=0){
    for(const dx of [-.65,.65])box(mat.black,x+Math.cos(ry)*dx,.23,z-Math.sin(ry)*dx,.13,.46,.43,ry)
    box(mat.wood,x,.51,z,1.65,.105,.48,ry)
    box(mat.wood,x+Math.sin(ry)*.19,.86,z+Math.cos(ry)*.19,1.65,.32,.075,ry)
    collider(x,z,ry===0?1.7:.6,ry===0?.6:1.7)
  }
  function lamp(x:number,z:number){
    cyl(mat.black,x,.1,z,.18,.2);cyl(mat.black,x,1.65,z,.055,3.2)
    box(mat.black,x,3.28,z,.30,.08,.30);box(mat.amber,x,3.47,z,.24,.32,.24);add('cone',mat.black,x,3.73,z,.23,.3,.23)
  }
  function planter(x:number,z:number,size=1.4){
    box(mat.wood,x,.24,z,size,.48,size*.66);box(mat.lawn,x,.49,z,size*.92,.04,size*.59)
    for(let i=0;i<12;i++){const dx=(rand()-.5)*size*.8,dz=(rand()-.5)*size*.5;cyl(mat.green,x+dx,.64,z+dz,.025,.3);add('sphere',i%2?mat.flowers:mat.purple,x+dx,.8+rand()*.12,z+dz,.065,.08,.065)}
    collider(x,z,size,size*.66)
  }
  function building(x:number,z:number,w:number,d:number,h:number,wall:THREE.Material,roof:THREE.Material,front:1|-1,portal?:Portal['id']){
    box(wall,x,h/2,z,w,h,d);collider(x,z,w,d)
    box(mat.white,x,.2,z,w+.13,.38,d+.13)
    box(mat.white,x,h-.04,z,w+.24,.16,d+.25)
    // Gabled tiled roof, separate bevelled fascia, chimney.
    const slope=Math.atan2(1.35,d/2); const len=Math.hypot(d/2,1.35)
    for(const sign of [-1,1]){
      add('box',roof,x,h+.68,z+sign*d/4,w+.45,.17,len+.35,sign*slope)
      for(let i=0;i<w/.38;i++) add('cylinder',roof,x-w/2+i*.38,h+.76,z+sign*d/4,.095,len+.22,.095,Math.PI/2+sign*slope,0,0)
    }
    box(mat.cream,x+w*.28,h+1.4,z-.5,.48,1.35,.48);box(mat.dark,x+w*.28,h+2.07,z-.5,.62,.12,.62)
    const fz=z+front*(d/2+.025)
    for(let floor=1;floor<=Math.floor((h-1)/2.4);floor++){
      for(let i=0;i<3;i++){
        const wx=x-w/2+(i+.5)*w/3,wy=1.35+floor*2.35
        box(mat.white,wx,wy,fz,.99,1.33,.12);box(mat.glass,wx,wy,fz+front*.07,.79,1.12,.06)
        box(mat.wood,wx,wy,fz+front*.12,.055,1.12,.06);box(mat.wood,wx,wy,fz+front*.12,.79,.055,.06)
        box(mat.white,wx,wy-.68,fz+front*.12,1.14,.10,.24)
      }
    }
    for(let i=0;i<2;i++){
      const wx=x+(i?1:-1)*w*.28
      box(mat.wood,wx,1.35,fz, w*.30,2.35,.12);box(mat.amber,wx,1.36,fz+front*.08,w*.26,2.13,.06)
      box(mat.wood,wx,1.36,fz+front*.13,.065,2.13,.05)
    }
    box(mat.dark,x,1.2,fz,.99,2.35,.14);box(mat.glass,x,1.3,fz+front*.09,.79,1.91,.08);box(mat.amber,x+.30,1.03,fz+front*.15,.07,.08,.05)
    add('box',roof,x,2.85,fz+front*.5,w-.12,.10,1.1,front*.19)
    box(roof,x,2.75,fz+front*1.04,w-.12,.20,.08)
    if(portal){
      doors.push({id:portal,name:portal==='1-1'?'공간 1-1':'공간 1-2',x,z:fz+front*1.75})
      const c=document.createElement('canvas');c.width=256;c.height=96
      const ctx=c.getContext('2d')!;ctx.fillStyle='#3c5952';ctx.fillRect(0,0,256,96)
      ctx.strokeStyle='#e6d7b9';ctx.lineWidth=5;ctx.strokeRect(5,5,246,86)
      ctx.fillStyle='#fff4de';ctx.font='bold 48px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(portal,128,49)
      const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace
      const sign=new THREE.Mesh(new THREE.PlaneGeometry(1.65,.62),new THREE.MeshBasicMaterial({map:texture}))
      sign.position.set(x,3.34,fz+front*.1);sign.rotation.y=front===1?0:Math.PI;scene.add(sign);signs.push(sign)
    }
  }
  const hemi=new THREE.HemisphereLight(0xfff1df,0x98a9aa,2.1);scene.add(hemi)
  const sun=new THREE.DirectionalLight(0xffe2b5,2.45);sun.position.set(-15,26,13);scene.add(sun)
  sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-34;sun.shadow.camera.right=34;sun.shadow.camera.top=34;sun.shadow.camera.bottom=-34;sun.shadow.camera.far=85;sun.shadow.normalBias=.035;sun.shadow.bias=-.0002
  if(!interior){
    box(mat.stone,0,-.12,-4,52,.2,54)
    box(mat.lawn,0,-.07,-34,64,.15,15)
    // A round, planted central island, flanked by low buildings.
    cyl(mat.pavement,0,.065,-1,4.25,.25);cyl(mat.lawn,0,.22,-1,3.77,.12);tree(0,-1,1.4)
    for(const [x,z,ry] of [[-2.9,-1,Math.PI/2],[2.9,-1,Math.PI/2],[0,2,0],[0,-4,0]])bench(x,z,ry)
    building(-11,-5,8,8,6.4,mat.cream,mat.roof,1,'1-1')
    building(11,-5,8,8,6.4,mat.white,mat.green,1,'1-2')
    building(-12,9,8,8,5.2,mat.salmon,mat.blue,-1)
    building(12,9,8,8,5.8,mat.cream,mat.roof,-1)
    building(-11,-18,8,8,6.5,mat.sage,mat.blue,1)
    building(11,-18,8,8,6.0,mat.salmon,mat.roof,1)
    for(const [x,z] of [[-6,5],[6,5],[-6,-12],[6,-12],[-18,2],[18,2],[-18,-15],[18,-15]])tree(x,z,.76+rand()*.18)
    for(const [x,z] of [[-5,9],[5,9],[-5,-7],[5,-7],[-5,-19],[5,-19]])lamp(x,z)
    for(const [x,z] of [[-6,1],[6,1],[-6,-7],[6,-7],[-4.8,8],[4.8,8]])planter(x,z)
    // Open-air seating as scenery; not separate types of service.
    for(const [x,z] of [[-10,1.9],[10,1.9]]){
      cyl(mat.wood,x,.73,z,.56,.11);cyl(mat.black,x,.35,z,.07,.7)
      for(const dx of [-.85,.85]){box(mat.wood,x+dx,.43,z,.39,.1,.4);cyl(mat.black,x+dx,.21,z,.058,.42)}
      cyl(mat.wood,x,1.57,z,.035,3.1);add('cone',mat.linen,x,3.03,z,1.42,.49,1.42);collider(x,z,2.0,1.45)
    }
    box(mat.water,0,-.32,-36,90,.18,13)
    box(mat.pavement,0,.07,-28,60,.2,1.8)
    for(let x=-24;x<=24;x+=3){box(mat.white,x,.66,-28.4,.18,1.25,.18);box(mat.wood,x+1.4,1.13,-28.4,2.8,.12,.12)}
    // Bridge and distant Seoul-inspired hill / tower silhouettes.
    box(mat.pavement,1,.4,-36,5,.7,15);for(const x of [-1.7,3.7]){box(mat.white,x,.9,-36,.22,1,15);for(let z=-42;z<-29;z+=2.4)box(mat.white,x,.9,z,.35,1.5,.32)}
    for(let i=0;i<8;i++)add('sphere',mat.sage,-52+i*15,-.8,-62-rand()*15,12+rand()*12,8+rand()*7,13+rand()*6)
    for(let i=0;i<9;i++){const x=-38+i*9;box(i%2?mat.cream:mat.white,x,2,-48,5,4+rand()*7,5)}
    add('sphere',mat.green,25,-1,-67,15,14,18);cyl(mat.white,25,17,-67,.46,11);cyl(mat.dark,25,22.7,-67,1.3,1.1);cyl(mat.white,25,25.4,-67,.12,5)
  }else{
    // Independent demonstration interior, no room/member data or network activity.
    box(mat.stone,0,-.1,0,13,.2,12)
    box(mat.cream,0,2,-6,13,4,.25);box(mat.cream,-6.5,2,0,.25,4,12);box(mat.cream,6.5,2,0,.25,4,12)
    box(mat.cream,-3.9,2,6,5.2,4,.25);box(mat.cream,3.9,2,6,5.2,4,.25);box(mat.cream,0,3.4,6,2.8,1.2,.25)
    box(mat.wood,-5.4,.8,-4.2,1.4,1.6,2.7);collider(-5.4,-4.2,1.4,2.7)
    box(mat.white,2.3,2.4,-5.83,4,2.3,.12);box(mat.glass,2.3,2.4,-5.74,3.7,2,.08)
    box(mat.wood,2.3,2.4,-5.68,.08,2,.06)
    for(const [x,z] of [[-2,-1],[2,-1],[0,2]]){
      cyl(mat.wood,x,.72,z,.83,.12);cyl(mat.black,x,.35,z,.09,.7);collider(x,z,1.65,1.65)
      for(const d of [-1,1]){box(mat.green,x+d*1.2,.45,z,.49,.12,.5);box(mat.wood,x+d*1.4,.78,z,.08,.65,.5)}
    }
    doors.push({id:'0',name:'광장으로 나가기',x:0,z:4.9})
  }
  for(const b of batches.values()){
    const mesh=new THREE.InstancedMesh(b.geo,b.material,b.matrices.length);b.matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.castShadow=b.shadow;mesh.receiveShadow=true;scene.add(mesh)
  }
  return {scene,obstacles,bounds:interior?{x0:-6.3,x1:6.3,z0:-5.75,z1:5.75}:{x0:-25,x1:25,z0:-26.75,z1:22},doors,spawn:interior?[0,4]:[0,12],
   dispose:()=>{for(const b of batches.values())b.matrices.length=0;scene.traverse(o=>{if(o instanceof THREE.InstancedMesh)o.dispose()});Object.values(geom).forEach(g=>g.dispose());Object.values(mat).forEach(m=>{if('map' in m && m.map instanceof THREE.Texture)m.map.dispose();m.dispose()});for(const sign of signs){sign.geometry.dispose();const m=sign.material as THREE.MeshBasicMaterial;m.map?.dispose();m.dispose()}sun.shadow.dispose();scene.clear()}}
}
