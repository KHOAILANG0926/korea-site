import * as T from 'three'
export function random(seed:number){let a=seed;return ()=>{a=(Math.imul(a,1664525)+1013904223)>>>0;return a/4294967296}}
/** Multi-scale, seeded material maps. No externally hosted textures. */
export function surface(kind:'plaster'|'paving'|'wood'|'roof'|'grass'|'bark',seed=19){
 const s=512,c=document.createElement('canvas'),b=document.createElement('canvas');c.width=c.height=b.width=b.height=s
 const g=c.getContext('2d')!, h=b.getContext('2d')!,r=random(seed)
 const noise=new Float32Array(s*s);for(const scale of [8,32,128,512]){const n=new Float32Array(scale*scale);for(let i=0;i<n.length;i++)n[i]=r()-.5
  for(let y=0;y<s;y++)for(let x=0;x<s;x++){const fx=x*scale/s,fy=y*scale/s,X=Math.floor(fx),Y=Math.floor(fy),u=fx-X,v=fy-Y;const a=n[Y*scale+X],bb=n[Y*scale+(X+1)%scale],cc=n[((Y+1)%scale)*scale+X],d=n[((Y+1)%scale)*scale+(X+1)%scale];noise[y*s+x]+=(a*(1-u)*(1-v)+bb*u*(1-v)+cc*(1-u)*v+d*u*v)*(scale===8?12:scale===32?14:scale===128?12:16)}
 }
 const base={plaster:[229,224,210],paving:[205,197,183],wood:[160,120,77],roof:[200,191,180],grass:[128,153,77],bark:[126,96,64]}[kind]
 const pixels=g.createImageData(s,s), heights=h.createImageData(s,s)
 for(let y=0;y<s;y++)for(let x=0;x<s;x++){
  const i=y*s+x,q=i*4,n=noise[i];let shade=n, height=128+n*1.4
  if(kind==='paving'){const stride=64,offset=(Math.floor(y/stride)%2)*64,dx=(x+offset)%128,dy=y%stride;const edge=Math.min(dx,128-dx,dy,stride-dy);if(edge<2.1){shade-=34;height-=40}else if(edge<4){shade-=10;height-=10} shade+=7*Math.sin(Math.floor((x+offset)/128)*13+Math.floor(y/stride)*7)}
  if(kind==='wood'||kind==='bark'){const grain=8*Math.sin(x*(kind==='wood'?.16:.38)+Math.sin(y*.029)*1.3)+4*Math.sin(x*.72+Math.sin(y*.02)*2);shade+=grain;height+=grain*1.6}
  if(kind==='grass'){shade+=12*Math.sin(x*3.1+y*1.77)}
  if(kind==='roof'){const ridge=Math.sin(x*Math.PI/16);shade+=ridge*10;height+=ridge*19}
  for(let k=0;k<3;k++)pixels.data[q+k]=base[k]+shade;pixels.data[q+3]=255
  heights.data[q]=heights.data[q+1]=heights.data[q+2]=height;heights.data[q+3]=255
 }
 g.putImageData(pixels,0,0);h.putImageData(heights,0,0)
 const map=new T.CanvasTexture(c),bump=new T.CanvasTexture(b);map.colorSpace=T.SRGBColorSpace
 for(const t of [map,bump]){t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4}
 return {map,bumpMap:bump,bumpScale:kind==='paving'?.085:kind==='bark'?.06:.035}
}
export function shadowTexture(){const c=document.createElement('canvas'); c.width=c.height=128;const g=c.getContext('2d')!;const r=g.createRadialGradient(64,64,0,64,64,64);r.addColorStop(0,'rgba(38,30,15,.36)');r.addColorStop(.45,'rgba(38,30,15,.22)');r.addColorStop(1,'rgba(38,30,15,0)');g.fillStyle=r;g.fillRect(0,0,128,128);return new T.CanvasTexture(c)}
