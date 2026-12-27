import { existsSync, readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { arrange, deptOf, filesFor, fits, hoursText, koreaNow, NO_PICKS, pageId, unpack, type Hospital, type Index } from '../src/blocks/hospital/data'
import { pageNumbers } from '../src/platform/ui/pages'
import { photosFor } from '../src/blocks/hospital/photos'
import { DEPTS, KINDS } from '../src/blocks/hospital/text'
const H = (x: Partial<Hospital>): Hospital => ({ id: 'a', name: '가', en: '', kind: 3, sido: '서울', gu: '중구', addr: '', tel: '', lat: 37.5, lng: 127, depts: [0], hours: null, er: false, langs: [], nations: [], reg: false, ...x })
const idx = JSON.parse(readFileSync('public/data/hospitals/index.json', 'utf8')) as Index
describe('병원 찾기', () => {
  it('언어: 확인된 곳이 그 나라 환자 등록보다 먼저, 둘 다 아니면 빠진다', () => {
    const a = H({ id: 'n', nations: ['vi'] }); const b = H({ id: 'l', langs: ['vi'] }); const p = { ...NO_PICKS, langs: ['vi'] }
    expect(fits(H({}), p)).toBe(false); expect(arrange([a, b].filter((h) => fits(h, p)), ['vi'], null).map((h) => h.id)).toEqual(['l', 'n'])
  })
  it('지금 여는 곳은 한국 시각, 시간이 없는 병원은 넣지 않는다', () => {
    const now = koreaNow(Date.UTC(2026, 11, 28, 1, 0)); expect(now).toEqual({ day: 0, min: 600 })
    const p = { ...NO_PICKS, open: ['now' as const] }; expect(fits(H({ hours: [[540, 1080], 0, 0, 0, 0, 0, 0] }), p, now)).toBe(true); expect(fits(H({}), p, now)).toBe(false)
  })
  it('쪽 번호', () => { expect(pageNumbers(1, 3)).toEqual([1, 2, 3]); expect(pageNumbers(1, 171)).toEqual([1, 2, 3, 4, 5, 0, 171]); expect(pageNumbers(9, 171)).toEqual([1, 0, 8, 9, 10, 0, 171]); expect(pageNumbers(170, 171)).toEqual([1, 0, 167, 168, 169, 170, 171]) })
  it('진료 시간 글', () => { const w: [number, number] = [540, 1080]; expect(hoursText([w, w, w, w, w, [540, 780], 0], 'ko', '평일')).toBe('평일 09:00~18:00, 토 09:00~13:00'); expect(hoursText(null, 'ko', '평일')).toBe('') })
  it('아픈 곳·과 이름을 과로', () => { expect(deptOf('치과')).toBe(17); expect(deptOf('đau răng')).toBe(17); expect(deptOf('허리 아파요')).toBe(3); expect(deptOf('서울아산병원')).toBeNull() })
  it('읽는 파일: 처음은 가벼운 것 하나, 지역은 그 지역, 이름은 전국', () => { const head = (a: string[]) => [...new Set(a.map((f) => f.split('-')[0]))]; expect(head(filesFor(idx, '', '', null))).toEqual(['intl']); expect(head(filesFor(idx, '서울', '', null))).toEqual(['r0']); expect(head(filesFor(idx, '', '아산', null))).toHaveLength(17); expect(filesFor(idx, '', '', { lat: 37.32, lng: 126.83 })[0]).toBe('r8-0') })
  it('자료 파일: 지역 파일이 모두 있고 과·종류 번호가 화면 표 안', () => {
    const at = (f: string) => `public/data/hospitals/${f}.json`; const load = (names: string[]) => names.flatMap((f) => { expect(existsSync(at(f))).toBe(true); expect(statSync(at(f)).size).toBeLessThan(61000); return unpack(JSON.parse(readFileSync(at(f), 'utf8'))) }); idx.regions.forEach((r) => expect(load(filesFor(idx, r.s, '', null)).length).toBe(r.n))
    idx.regions.forEach((r) => { const ids = [...new Map(load(filesFor(idx, r.s, '', null)).map((h) => [h.id, h])).values()].map((h) => pageId(h, idx)); expect(new Set(ids).size).toBe(ids.length) }) // 상세 주소가 겹치지 않음
    const all = load(filesFor(idx, '', '', null)); expect(all.length).toBe(idx.intl)
    expect(all.every((h) => KINDS[h.kind] && h.depts.every((d) => DEPTS[d]))).toBe(true); expect(all.filter((h) => h.langs.includes('vi')).length).toBeGreaterThan(30)
  })
})
describe('병원 사진', () => {
  it('실제 사진은 그 병원에만, 없으면 참고 사진이고 앞줄과 겹치지 않는다', () => {
    const a = photosFor([H({ name: '서울아산병원', kind: 0 }), ...Array.from({ length: 12 }, (_, i) => H({ id: `c${i}`, name: `치과${i}`, kind: 5, depts: [17] }))], [])
    expect(a[0].own).toBe(true); expect(a.slice(1).every((x) => !x.own)).toBe(true); expect(a.every((x, i) => i === 0 || x.src !== a[i - 1].src)).toBe(true)
    expect(a.every((x) => existsSync(`public${x.src}`) && existsSync(`public${x.src.replace('/hospitals/', '/hospitals/l/')}`))).toBe(true); expect(photosFor([H({ sido: '부산', name: '서울아산병원' })], [])[0].own).toBe(false)
  })
})
