import {describe,it,expect} from 'vitest'
import {allSpaces,central,chunkAt,chunkSpaces,CITY_SIZE} from './city'
import {stepWalk,walkBob,type Walk} from './walk'
describe('plaza map and movement',()=>{
 it('keeps named space addresses distinct and within the 500m city',()=>{const s=allSpaces();expect(new Set(s.map(a=>a.id)).size).toBe(s.length);expect(s.every(a=>Math.abs(a.x)<CITY_SIZE/2&&Math.abs(a.z)<CITY_SIZE/2)).toBe(true);expect(central[0].name).toBe('햇살 베이커리');expect(chunkSpaces(0,-1)).toEqual([]);expect(chunkAt(25,0)).toEqual([1,0])})
 it('normalizes diagonal movement and accelerates from rest',()=>{const a:Walk={vx:0,vz:0,phase:0,bob:0},b={...a};const f=stepWalk(a,0,1,0,.1),d=stepWalk(b,1,1,0,.1);expect(Math.hypot(...d)).toBeCloseTo(Math.hypot(...f),8);expect(Math.hypot(...f)).toBeLessThan(.165);expect(d[0]).toBeGreaterThan(0);expect(d[1]).toBeLessThan(0);for(let i=0;i<60;i++)stepWalk(a,0,0,0,.03);expect(Math.hypot(a.vx,a.vz)).toBeLessThan(.005)})
 it('uses actual traveled distance for subtle bob',()=>{const a:Walk={vx:0,vz:0,phase:0,bob:0};expect(walkBob(a,0,.1).height).toBe(0);expect(Math.abs(walkBob(a,.13,.1).height)).toBeLessThan(.03)})
})
