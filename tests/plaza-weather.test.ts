import { describe,it,expect } from 'vitest'
// @ts-expect-error JavaScript Vercel handler
import {parseObservation} from '../api/plaza-weather.js'
const now=Date.UTC(2026,11,20,1,0)
const row=(wxString:string,clouds:unknown[]=[])=>([{icaoId:'RKSS',obsTime:now/1000,wxString,clouds,temp:0}])
describe('Seoul/Gimpo weather observation',()=>{
 it('uses current real station reports, not forecast or guessed conditions',()=>{expect(parseObservation(row('-RA'),now).condition).toBe('rain');expect(parseObservation(row('SN'),now).condition).toBe('snow');expect(parseObservation(row('',[{cover:'BKN'}]),now).condition).toBe('cloudy');expect(parseObservation(row(''),now).condition).toBe('clear')})
 it('rejects stale or different station data',()=>{expect(parseObservation(row('RA'),now+4*3600000)).toBeNull();expect(parseObservation([{...row('RA')[0],icaoId:'RKSI'}],now)).toBeNull();expect(parseObservation([],now)).toBeNull()})
})
