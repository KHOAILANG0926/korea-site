/** Natural first-person walking: analog input, normalized diagonal speed,
 * acceleration/deceleration, camera bob tied to actual motion (not key presses). */
export type Walk={vx:number;vz:number;phase:number;bob:number}
export function stepWalk(s:Walk,side:number,forward:number,yaw:number,dt:number){
 const len=Math.max(1,Math.hypot(side,forward));const sx=side/len,f=forward/len
 const targetX=(Math.cos(yaw)*sx-Math.sin(yaw)*f)*1.65,targetZ=(-Math.sin(yaw)*sx-Math.cos(yaw)*f)*1.65
 const k=1-Math.exp(-dt*(Math.hypot(side,forward)>.01?8.5:12))
 s.vx+=(targetX-s.vx)*k;s.vz+=(targetZ-s.vz)*k
 if(Math.abs(s.vx)<.003)s.vx=0;if(Math.abs(s.vz)<.003)s.vz=0
 return [s.vx*dt,s.vz*dt] as const
}
export function walkBob(s:Walk,distance:number,dt:number){const active=distance/Math.max(dt,.001)>.10;if(active)s.phase+=distance*2*Math.PI/.79;const amount=active?Math.min(1,distance/dt/1.65):0;s.bob+=(amount-s.bob)*(1-Math.exp(-dt*10));return {height:Math.sin(s.phase)*.023*s.bob,roll:Math.sin(s.phase*.5)*.0035*s.bob}}
