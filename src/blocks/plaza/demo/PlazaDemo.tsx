import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { makeWorld, move, type Portal } from './world'
import './demo.css'

const labels = {
  ko: {title:'광장',demo:'3D 기술 데모',where:'현재 위치',exit:'나가기',enter:'입장',back:'광장으로',hint:'WASD / 방향키로 이동 · 화면을 끌어 시선 조작',touch:'왼쪽 방향키로 이동 · 화면을 끌어 시선 조작',error:'이 기기에서는 3D 실행이 어렵습니다.',near:'출입구에 가까이 가세요',measure:'측정 중',ready:'시작',square:'중앙광장',sample:'공간',quality:'화질',normal:'기본',low:'절전'},
  vi: {title:'Quảng trường',demo:'Demo kỹ thuật 3D',where:'Vị trí',exit:'Thoát',enter:'Vào',back:'Về quảng trường',hint:'WASD / phím mũi tên · Kéo để nhìn',touch:'Nút hướng để đi · Kéo để nhìn',error:'Thiết bị không thể chạy 3D.',near:'Đến gần cửa để vào',measure:'Đang đo',ready:'Bắt đầu',square:'Quảng trường',sample:'Không gian',quality:'Chất lượng',normal:'Chuẩn',low:'Tiết kiệm'},
}
export default function PlazaDemo(){
  const [lang,setLang]=useState<'ko'|'vi'>('vi'),t=labels[lang]
  const host=useRef<HTMLDivElement>(null),controller=useRef<{enter:()=>void;press:(key:string,on:boolean)=>void;quality:(low:boolean)=>void;look:(x:number,y:number)=>void}|null>(null)
  const [portal,setPortal]=useState<Portal|null>(null),[location,setLocation]=useState<'0'|'1-1'|'1-2'>('0'),[error,setError]=useState(false),[metrics,setMetrics]=useState<{fps:number;ms:number;draws:number}|null>(null),[low,setLow]=useState(false)
  useEffect(()=>{
    const el=host.current;if(!el)return;const started=performance.now()
    let renderer:THREE.WebGLRenderer
    try{renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'low-power'})}catch{setError(true);return}
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.5));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true
    el.appendChild(renderer.domElement)
    const canvas=renderer.domElement;canvas.setAttribute('aria-label','3D 광장');canvas.tabIndex=0
    let world=makeWorld(null),current:Portal|null=null
    const camera=new THREE.PerspectiveCamera(69,1,.08,140);camera.rotation.order='YXZ'
    let yaw=0,pitch=-.045, x=world.spawn[0],z=world.spawn[1],returnPos:[number,number]=[0,12]
    const keys=new Set<string>();let drag:{id:number,x:number,y:number}|null=null;let frame=0,last=performance.now(),lastStats=last,frames=0,first=0
    const resize=()=>{const w=el.clientWidth,h=el.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}
    const observer=new ResizeObserver(resize);observer.observe(el);resize()
    function press(key:string,on:boolean){if(on)keys.add(key);else keys.delete(key)}
    function look(dx:number,dy:number){yaw-=dx*.0042;pitch=THREE.MathUtils.clamp(pitch-dy*.0035,-1.1,1.1)}
    function enter(){
      if(!current)return;const go=current.id
      if(go!=='0')returnPos=[x,z]
      world.dispose();world=makeWorld(go==='0'?null:go);setLocation(go)
      ;[x,z]=go==='0'?returnPos:world.spawn;yaw=go==='0'?0:0;pitch=-.045;current=null;setPortal(null);keys.clear();renderer.shadowMap.needsUpdate=true
    }
    controller.current={enter,press,look,quality:(isLow)=>{renderer.setPixelRatio(Math.min(window.devicePixelRatio,isLow?1:1.5));renderer.shadowMap.enabled=!isLow;renderer.shadowMap.needsUpdate=true;resize()}}
    const down=(e:KeyboardEvent)=>{const k=e.key.toLowerCase();if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','e'].includes(k)){e.preventDefault();if(k==='e'&&!e.repeat)enter();else press(k,true)}}
    const up=(e:KeyboardEvent)=>press(e.key.toLowerCase(),false)
    const blur=()=>{keys.clear();drag=null}
    const pointerDown=(e:PointerEvent)=>{if(e.button!==0)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId)}
    const pointerMove=(e:PointerEvent)=>{if(drag?.id!==e.pointerId)return;look(e.clientX-drag.x,e.clientY-drag.y);drag.x=e.clientX;drag.y=e.clientY}
    const pointerUp=(e:PointerEvent)=>{if(drag?.id===e.pointerId)drag=null}
    const lost=(e:Event)=>{e.preventDefault();setError(true);cancelAnimationFrame(frame)}
    window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',blur)
    canvas.addEventListener('pointerdown',pointerDown);canvas.addEventListener('pointermove',pointerMove);canvas.addEventListener('pointerup',pointerUp);canvas.addEventListener('pointercancel',pointerUp);canvas.addEventListener('lostpointercapture',pointerUp);canvas.addEventListener('webglcontextlost',lost)
    const loop=(now:number)=>{
      const dt=Math.min((now-last)/1000,.25);last=now
      if(!document.hidden){
        const f=Number(keys.has('w')||keys.has('arrowup'))-Number(keys.has('s')||keys.has('arrowdown'))
        const side=Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft'))
        const speed=3.3*dt/(Math.hypot(f,side)||1)
        ;[x,z]=move(x,z,(-Math.sin(yaw)*f+Math.cos(yaw)*side)*speed,(-Math.cos(yaw)*f-Math.sin(yaw)*side)*speed,world.obstacles,world.bounds)
        canvas.dataset.position=x.toFixed(2)+","+z.toFixed(2);camera.position.set(x,1.68,z);camera.rotation.set(pitch,yaw,0,'YXZ')
        const nearest=world.doors.find(p=>Math.hypot(p.x-x,p.z-z)<2.7)??null
        if(nearest?.id!==current?.id){current=nearest;setPortal(nearest)}
        renderer.render(world.scene,camera);frames++
        if(!first)first=performance.now()-started
        if(now-lastStats>=1000){setMetrics({fps:Math.round(frames*1000/(now-lastStats)),ms:Math.round(first),draws:renderer.info.render.calls});lastStats=now;frames=0}
      }else{frames=0;lastStats=now}
      frame=requestAnimationFrame(loop)
    }
    frame=requestAnimationFrame(loop)
    return()=>{cancelAnimationFrame(frame);observer.disconnect();controller.current=null;window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',blur);canvas.removeEventListener('pointerdown',pointerDown);canvas.removeEventListener('pointermove',pointerMove);canvas.removeEventListener('pointerup',pointerUp);canvas.removeEventListener('pointercancel',pointerUp);canvas.removeEventListener('lostpointercapture',pointerUp);canvas.removeEventListener('webglcontextlost',lost);world.dispose();renderer.dispose();canvas.remove()}
  },[])
  const pad=(k:string,label:string)=><button aria-label={k} onPointerDown={e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);controller.current?.press(k,true)}} onPointerUp={()=>controller.current?.press(k,false)} onPointerCancel={()=>controller.current?.press(k,false)} onLostPointerCapture={()=>controller.current?.press(k,false)}>{label}</button>
  return <main className="plaza3d"><div className="plaza3d-stage" ref={host}/><header className="plaza3d-head"><div><strong>{t.title}</strong><small>{t.demo}</small></div><div className="plaza3d-actions"><button onClick={()=>setLang(l=>l==='ko'?'vi':'ko')}>{lang==='ko'?'VI':'KO'}</button><a href="/">{t.exit}</a></div></header>
    <div className="plaza3d-state"><span>{location==='0'?t.square:t.sample+' '+location}</span><span>{metrics?`${metrics.fps} FPS · ${metrics.ms} ms · ${metrics.draws} draws`:t.measure}</span><button onClick={()=>{setLow(v=>{controller.current?.quality(!v);return !v})}}>{t.quality}: {low?t.low:t.normal}</button></div>
    <div className="plaza3d-cross" aria-hidden="true">+</div>
    {error?<div className="plaza3d-error">{t.error}<a href="/">{t.exit}</a></div>:<div className="plaza3d-bottom"><div className="plaza3d-pad">{pad('w','▲')}<div>{pad('a','◀')}{pad('s','▼')}{pad('d','▶')}</div></div><div className="plaza3d-interact">{portal?<button className="plaza3d-enter" onClick={()=>controller.current?.enter()}>{location==='0'?t.enter+' · '+portal.id:t.back} (E)</button>:<span>{t.near}</span>}<small className="plaza3d-desktop">{t.hint}</small><small className="plaza3d-mobile">{t.touch}</small></div></div>}
  </main>
}
