import { useEffect,useRef,useState } from 'react'
import * as T from 'three'
import { loadTree,makeWorld,move,type World,type Portal,type Condition,type Decor } from './world'
import { CITY_SIZE,chunkAt,allSpaces,type Space } from './city'
import { PlazaSound } from './sound'
import { stepWalk,walkBob,type Walk } from './walk'
import './demo.css'
type Observation={condition:Condition;observedAt?:string;source?:string;temp?:number|null}
const WEATHER:Record<Condition,{ko:string;vi:string}>={clear:{ko:'맑음',vi:'Trời quang'},cloudy:{ko:'흐림',vi:'Nhiều mây'},rain:{ko:'비',vi:'Mưa'},snow:{ko:'눈',vi:'Tuyết'},unknown:{ko:'날씨 미확인',vi:'Chưa rõ thời tiết'}}
const TEXT={
 ko:{city:'서울 광장',exit:'나가기',map:'지도',close:'닫기',sound:'소리',mute:'음소거',enter:'들어가기',back:'광장으로',loading:'공간을 준비하고 있습니다',error:'3D를 실행할 수 없습니다.',walk:'WASD · 마우스로 시선 이동',touch:'조이스틱 · 화면을 끌어 둘러보기',weather:'서울/김포 관측',demo:'개발 중 · 예시 공간',home:'집 꾸미기',visit:'방문 가능',private:'출입 제한',name:'공간 이름',warm:'따뜻한 집',green:'초록 정원',minimal:'깔끔한 집',quality:'절전',owner:'체험용 꾸미기 — 실제 계정에 저장되지 않습니다'},
 vi:{city:'Quảng trường Seoul',exit:'Thoát',map:'Bản đồ',close:'Đóng',sound:'Âm thanh',mute:'Tắt tiếng',enter:'Vào',back:'Về quảng trường',loading:'Đang chuẩn bị không gian',error:'Không thể mở 3D.',walk:'WASD · Kéo chuột để nhìn',touch:'Joystick · Kéo để nhìn',weather:'Quan trắc Seoul/Gimpo',demo:'Đang phát triển · Không gian mẫu',home:'Trang trí nhà',visit:'Có thể tham quan',private:'Hạn chế vào',name:'Tên không gian',warm:'Ấm cúng',green:'Vườn xanh',minimal:'Tối giản',quality:'Tiết kiệm',owner:'Trang trí thử · chưa lưu vào tài khoản'},
}
const spaces=allSpaces()
const hour=()=>Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Seoul',hour:'2-digit',hourCycle:'h23'}).format(new Date()))
const nightNow=()=>hour()<6||hour()>=19
type Controller={look:(dx:number,dy:number)=>void;analog:(x:number,y:number)=>void;enter:()=>void;quality:(v:boolean)=>void;condition:(o:Observation)=>void;decor:(d:Decor)=>void;audio:(on:boolean)=>void;reset:()=>void}
function MiniMap({x,z,yaw,large}:{x:number;z:number;yaw:number;large:boolean}){
 const span=large?CITY_SIZE:75, startX=large?-CITY_SIZE/2:x-span/2,startZ=large?-CITY_SIZE/2:z-span/2
 return <svg viewBox={startX+' '+startZ+' '+span+' '+span} aria-label="광장 지도" className="city-map">
  <rect x={-CITY_SIZE/2} y={-CITY_SIZE/2} width={CITY_SIZE} height={CITY_SIZE} fill="#e8dec9"/>
  <rect x={-CITY_SIZE/2} y={-63} width={CITY_SIZE} height={26} fill="#83b1c2"/>
  {[-4,-2,0,2,4].map(i=><rect key={i} x={i*50-3} y={-64} width="6" height="28" fill="#c5b9a3"/>)}
  <circle cx={0} cy={-2} r={5.4} fill="#91ad69"/>
  {spaces.filter(s=>Math.abs(s.x-x)<(large?1000:55)&&Math.abs(s.z-z)<(large?1000:55)).map(s=><g key={s.id}><rect x={s.x-s.w/2} y={s.z-s.d/2} width={s.w} height={s.d} rx={1} fill={s.kind==='home'?'#b6c2a2':'#c4a087'} stroke="#9b8a75" strokeWidth=".35"/>{large&&<text x={s.x} y={s.z+1} textAnchor="middle" fontSize="2.4" fill="#463e34">{s.address}</text>}</g>)}
  <g transform={'translate('+x+' '+z+') rotate('+(-yaw*180/Math.PI)+')'}><circle r={large?3:1.7} fill="#32674e" stroke="white" strokeWidth={large?1:.3}/><path d={large?'M0 -7 L3 -1 L-3 -1 Z':'M0 -3.6 L1.5 -1 L-1.5 -1 Z'} fill="#32674e" stroke="white" strokeWidth=".22"/></g>
 </svg>
}
export default function PlazaDemo(){
 const [lang,setLang]=useState<'ko'|'vi'>('ko'),t=TEXT[lang]
 const host=useRef<HTMLDivElement>(null),ctl=useRef<Controller|null>(null),stick=useRef<HTMLDivElement>(null)
 const [loading,setLoading]=useState(true),[error,setError]=useState(false),[near,setNear]=useState<Portal|null>(null),[inside,setInside]=useState<Space|null>(null),[obs,setObs]=useState<Observation>({condition:'unknown'}),[low,setLow]=useState(false),[sound,setSound]=useState(false),[map,setMap]=useState(false),[pos,setPos]=useState({x:0,z:13,yaw:0}),[joystick,setJoystick]=useState({x:0,y:0}),[deco,setDeco]=useState<Decor>('warm'),[names,setNames]=useState<Record<string,string>>({}),[privateHomes,setPrivateHomes]=useState<Record<string,boolean>>({})
 const namesRef=useRef(names),privateRef=useRef(privateHomes),obsRef=useRef(obs);obsRef.current=obs;namesRef.current=names;privateRef.current=privateHomes
 useEffect(()=>{
  let alive=true;const read=async()=>{try{const res=await fetch('/api/plaza-weather',{signal:AbortSignal.timeout(10000)});const o=await res.json() as Observation;if(!alive)return;if(res.ok&&['clear','cloudy','rain','snow'].includes(o.condition)){setObs(o);ctl.current?.condition(o)}else {setObs({condition:'unknown'});ctl.current?.condition({condition:'unknown'})}}catch{if(alive){setObs({condition:'unknown'});ctl.current?.condition({condition:'unknown'})}}}
  void read();const id=window.setInterval(()=>{if(!document.hidden)void read()},600000);return()=>{alive=false;clearInterval(id)}
 },[])
 useEffect(()=>{ctl.current?.condition(obs)},[obs])
 useEffect(()=>{
  const el=host.current;if(!el)return
  let cancelled=false;let cleanup=()=>{}
  void loadTree().then(tree=>{
   if(cancelled)return
   const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.4));renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05
   renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;el.appendChild(renderer.domElement)
   const canvas=renderer.domElement;canvas.tabIndex=0;canvas.setAttribute('aria-label','서울 3D 광장')
   const camera=new T.PerspectiveCamera(65,1,.075,270);camera.rotation.order='YXZ'
   let world:World=makeWorld(null,tree),inSpace:Space|null=null,current:Portal|null=null
   let [x,z]=world.spawn, yaw=0,pitch=-.035,targetYaw=0,targetPitch=pitch,returnPos:[number,number]=[x,z],returnYaw=0,condition:Condition=obsRef.current.condition,isNight=nightNow(),decor:Decor='warm',anal=[0,0],activeSound=false
   const keys=new Set<string>(),walk:Walk={vx:0,vz:0,phase:0,bob:0},audio=new PlazaSound()
   let drag:{id:number;x:number;y:number}|null=null,last=performance.now(),frame=0,lastUi=0,steps=0
   const particles=400,positions=new Float32Array(particles*6),drops=new T.BufferGeometry();drops.setAttribute('position',new T.BufferAttribute(positions,3))
   const rainMat=new T.LineBasicMaterial({color:0xaac9dc,transparent:true,opacity:.32}),rain=new T.LineSegments(drops,rainMat);rain.frustumCulled=false
   const flakesPositions=new Float32Array(particles*3),snowGeometry=new T.BufferGeometry();snowGeometry.setAttribute('position',new T.BufferAttribute(flakesPositions,3));const snowMat=new T.PointsMaterial({color:0xf7f6ef,size:.085,transparent:true,opacity:.87,sizeAttenuation:true}),snow=new T.Points(snowGeometry,snowMat);snow.frustumCulled=false
   const dropsData=Array.from({length:particles},()=>({x:(Math.random()-.5)*24,z:(Math.random()-.5)*24,y:Math.random()*8,s:5+Math.random()*4}))
   function updateWeather(){world.weather(condition,isNight);rain.visible=!inSpace&&condition==='rain';snow.visible=!inSpace&&condition==='snow';audio.setCondition(condition,!!inSpace);renderer.shadowMap.needsUpdate=true}
   function mountEffects(){world.scene.add(rain,snow);updateWeather()}
   mountEffects()
   function resize(){const w=el!.clientWidth,h=el!.clientHeight;if(w&&h){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}}
   const observer=new ResizeObserver(resize);observer.observe(el);resize()
   const look=(dx:number,dy:number)=>{targetYaw-=dx*.0038;targetPitch=T.MathUtils.clamp(targetPitch-dy*.0034,-1.0,1.0)}
   const clear=()=>{keys.clear();anal=[0,0];walk.vx=walk.vz=0;drag=null;setJoystick({x:0,y:0})}
   function switchWorld(space:Space|null){world.scene.remove(rain,snow);world.dispose();world=makeWorld(space,tree,decor,namesRef.current);inSpace=space;setInside(space);setNear(null);current=null;clear();mountEffects()}
   function enter(){
    if(!current)return
    if(current.id==='0'){switchWorld(null);[x,z]=returnPos;yaw=targetYaw=returnYaw;world.update(x,z);return}
    if(!current.space||privateRef.current[current.id])return
    returnPos=[x,z];returnYaw=yaw;switchWorld(current.space);[x,z]=world.spawn;yaw=targetYaw=0;pitch=targetPitch=-.035
   }
   ctl.current={look,analog:(a,b)=>{anal=[a,b];if(Math.hypot(a,b)>.15)autoAudio()},enter,quality:v=>{renderer.setPixelRatio(Math.min(devicePixelRatio,v?1:1.4));renderer.shadowMap.enabled=!v;renderer.shadowMap.needsUpdate=true;resize()},condition:o=>{condition=o.condition;updateWeather()},decor:d=>{decor=d;if(inSpace){const space=inSpace;switchWorld(space)}},audio:on=>{audioStarted=true;activeSound=on;if(on){void audio.start().then(()=>{audio.setVolume(.36);audio.setCondition(condition,!!inSpace)}).catch(()=>setSound(false))}else audio.setVolume(0)},reset:clear}
   const autoAudio=()=>{if(!audioStarted){audioStarted=true;setSound(true);ctl.current?.audio(true)}};let audioStarted=false;const down=(e:KeyboardEvent)=>{const tag=(e.target as HTMLElement)?.tagName;if(['INPUT','TEXTAREA','SELECT'].includes(tag))return
    const k=e.key.toLowerCase();if(['w','a','s','d','arrowup','arrowleft','arrowdown','arrowright','e'].includes(k)){e.preventDefault();autoAudio();if(k==='e'&&!e.repeat)enter();else keys.add(k)}}
   const up=(e:KeyboardEvent)=>keys.delete(e.key.toLowerCase())
   const pointerDown=(e:PointerEvent)=>{if(e.button!==0)return;autoAudio();drag={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId)}
   const pointerMove=(e:PointerEvent)=>{if(drag?.id===e.pointerId){look(e.clientX-drag.x,e.clientY-drag.y);drag.x=e.clientX;drag.y=e.clientY}}
   const pointerUp=(e:PointerEvent)=>{if(drag?.id===e.pointerId)drag=null}
   const lost=(e:Event)=>{e.preventDefault();setError(true);cancelAnimationFrame(frame)}
   const visibility=()=>{if(document.hidden){clear();audio.pause()}else if(activeSound)void audio.start().catch(()=>{})}
   window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',clear);document.addEventListener('visibilitychange',visibility)
   canvas.addEventListener('pointerdown',pointerDown);canvas.addEventListener('pointermove',pointerMove);canvas.addEventListener('pointerup',pointerUp);canvas.addEventListener('pointercancel',pointerUp);canvas.addEventListener('lostpointercapture',pointerUp);canvas.addEventListener('webglcontextlost',lost)
   function loop(now:number){
    const dt=Math.min((now-last)/1000,.25);last=now
    if(!document.hidden){
     const smoothing=1-Math.exp(-dt*18);yaw+=(targetYaw-yaw)*smoothing;pitch+=(targetPitch-pitch)*smoothing
     const forward=Number(keys.has('w')||keys.has('arrowup'))-Number(keys.has('s')||keys.has('arrowdown'))-anal[1]
     const side=Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft'))+anal[0]
     const [dx,dz]=stepWalk(walk,side,forward,yaw,dt),oldX=x,oldZ=z;[x,z]=move(x,z,dx,dz,world.obstacles,world.bounds)
     const distance=Math.hypot(x-oldX,z-oldZ),bob=walkBob(walk,distance,dt);steps+=distance;if(steps>=.61){if(activeSound)audio.step();steps=0}
     if(world.update(x,z))renderer.shadowMap.needsUpdate=true
     const n=nightNow();if(n!==isNight){isNight=n;updateWeather()}
     camera.position.set(x,1.62+bob.height,z);camera.rotation.set(pitch,yaw,bob.roll,'YXZ')
     const nearest=world.doors.find(p=>Math.hypot(p.x-x,p.z-z)<2.3)??null;if(nearest?.id!==current?.id){current=nearest;setNear(nearest)}
     if(rain.visible||snow.visible){for(let i=0;i<particles;i++){const d=dropsData[i];d.y-=dt*(rain.visible?d.s:1.15);if(d.y<0)d.y=8;const xx=x+d.x,zz=z+d.z;positions.set([xx,d.y,zz,xx+.14,d.y+.55,zz+.065],i*6);flakesPositions.set([xx+Math.sin(d.y+i)*.25,d.y,zz],i*3)}drops.attributes.position.needsUpdate=true;snowGeometry.attributes.position.needsUpdate=true}
     renderer.render(world.scene,camera)
     if(now-lastUi>125){lastUi=now;setPos({x,z,yaw});canvas.dataset.position=x.toFixed(2)+','+z.toFixed(2)}
    }
    frame=requestAnimationFrame(loop)
   }
   frame=requestAnimationFrame(loop);setLoading(false)
   cleanup=()=>{cancelAnimationFrame(frame);observer.disconnect();ctl.current=null;window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',clear);document.removeEventListener('visibilitychange',visibility);world.scene.remove(rain,snow);world.dispose();rainMat.dispose();drops.dispose();snowMat.dispose();snowGeometry.dispose();audio.close();renderer.dispose();canvas.remove()}
  }).catch(()=>{if(!cancelled){setError(true);setLoading(false)}})
  return()=>{cancelled=true;cleanup()}
 },[])
 function updateStick(e:React.PointerEvent<HTMLDivElement>){const rect=stick.current!.getBoundingClientRect(),rx=(e.clientX-rect.x-rect.width/2)/(rect.width*.36),ry=(e.clientY-rect.y-rect.height/2)/(rect.height*.36),r=Math.max(1,Math.hypot(rx,ry)),x=rx/r,y=ry/r;setJoystick({x,y});ctl.current?.analog(x,y)}
 const release=()=>{setJoystick({x:0,y:0});ctl.current?.analog(0,0)}
 const activeName=inside?(names[inside.id]||inside.name):t.city
 const zone=chunkAt(pos.x,pos.z)
 return <main className="plaza3d"><div className="plaza3d-stage" ref={host}/>
  <header className="plaza3d-head"><div className="plaza-location"><strong>{activeName}</strong><small>{t.demo}</small></div><div className="plaza3d-actions"><button onClick={()=>setLang(l=>l==='ko'?'vi':'ko')}>{lang==='ko'?'VI':'KO'}</button><button onClick={()=>{setSound(v=>{ctl.current?.audio(!v);return !v})}} aria-pressed={sound}>{sound?t.mute:t.sound}</button><a href="/">{t.exit}</a></div></header>
  <div className="plaza-weather"><b>{WEATHER[obs.condition][lang]} {obs.temp!=null?obs.temp+'°':''}</b><small>{t.weather} · {new Intl.DateTimeFormat(lang==='ko'?'ko-KR':'vi-VN',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit'}).format(new Date())}</small>{obs.observedAt&&<small>{new Intl.DateTimeFormat(lang==='ko'?'ko-KR':'vi-VN',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit'}).format(new Date(obs.observedAt))}</small>}</div>
  {!inside&&<button className="plaza-map-small" onClick={()=>{setMap(true);ctl.current?.reset()}} aria-label={t.map}><MiniMap {...pos} large={false}/><span>{t.map} · {zone[0]+6}-{zone[1]+6}</span></button>}
  {map&&!inside&&<div className="plaza-map-overlay"><div><header><strong>{t.map} · 500 × 500m</strong><button onClick={()=>setMap(false)}>{t.close}</button></header><MiniMap {...pos} large/><small>중앙광장 · 한강 · {t.city}</small></div></div>}
  {loading||error?<div className="plaza3d-error">{error?t.error:t.loading}{error&&<a href="/">{t.exit}</a>}</div>:<>
   <div className="plaza3d-bottom"><div className="plaza-stick" ref={stick} aria-label="이동 조이스틱" onPointerDown={e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);updateStick(e)}} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))updateStick(e)}} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}><div className="plaza-stick-knob" style={{transform:'translate('+joystick.x*34+'px,'+joystick.y*34+'px)'}}/></div><div className="plaza3d-interact">{near&&<button className="plaza3d-enter" disabled={!!privateHomes[near.id]} onClick={()=>ctl.current?.enter()}>{near.id==='0'?t.back:(privateHomes[near.id]?t.private:t.enter)+' · '+(names[near.id]||near.name)}</button>}<small className="plaza3d-desktop">{t.walk}</small><small className="plaza3d-mobile">{t.touch}</small></div></div>
   <button className="plaza-quality" aria-pressed={low} onClick={()=>{setLow(v=>{ctl.current?.quality(!v);return !v})}}>{t.quality}{low?' ✓':''}</button>
   {inside?.kind==='home'&&<aside className="plaza-decor"><details><summary>{t.home}</summary><small>{t.owner}</small><label>{t.name}<input maxLength={30} value={names[inside.id]??inside.name} onChange={e=>setNames(p=>({...p,[inside.id]:e.target.value}))}/></label><div>{(['warm','green','minimal'] as const).map(d=><button key={d} aria-pressed={deco===d} onClick={()=>{setDeco(d);ctl.current?.decor(d)}}>{t[d]}</button>)}</div><label><input type="checkbox" checked={!privateHomes[inside.id]} onChange={e=>setPrivateHomes(p=>({...p,[inside.id]:!e.target.checked}))}/>{t.visit}</label></details></aside>}
  </>}
 </main>
}
