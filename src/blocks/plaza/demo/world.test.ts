import { describe,it,expect } from 'vitest'
import { blocked,move } from './world'
const bounds={x0:-5,x1:5,z0:-5,z1:5}
const obstacles=[{x0:-1,x1:1,z0:-1,z1:1}]
describe('Plaza demo collision',()=>{
 it('rejects wall edges and world boundary',()=>{expect(blocked(1.1,0,obstacles,bounds)).toBe(true);expect(blocked(4.8,0,obstacles,bounds)).toBe(true);expect(blocked(3,3,obstacles,bounds)).toBe(false)})
 it('cannot tunnel across obstacle with large step',()=>{const [x,z]=move(-3,0,6,0,obstacles,bounds);expect(x).toBeLessThan(-1);expect(z).toBe(0)})
 it('moves normally and slides along obstacle',()=>{const [x,z]=move(-1.5,0,1,2,obstacles,bounds);expect(z).toBeGreaterThan(1);expect(x).toBeLessThan(0)})
})
