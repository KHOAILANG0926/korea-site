import { describe, expect, it } from 'vitest'
import { daysText, hoursLines, noteLines, spotOf } from './factsView'
import { pinElement } from '../geo/mapPins'

const t = (k: string, v?: Record<string, string | number>) => `${k}${v ? `:${Object.values(v).join()}` : ''}`
describe('일자리 칸 표시', () => {
  it('요일은 이어진 셋 이상만 묶고 화면 언어로', () => { expect(daysText([1, 4, 5, 6, 7], 'ko')).toBe('월·목~일'); expect(daysText([6, 7], 'vi')).toBe('T7·CN'); expect(daysText([], 'ko')).toBe('') })
  it('시간이 요일마다 다르면 요일을 붙임', () => { expect(hoursLines({ v: 1, kind: '홀서빙', hours: [{ days: [1], from: '17:00', to: 'close' }, { days: [6, 7], from: '15:00', to: '01:00' }] }, 'ko', t)).toEqual(['월 17:00~fact.close', '토·일 15:00~01:00']) })
  it('위치: 역 근처는 좌표가 있어도 가게 위치로 말하지 않음', () => {
    const l = { address: '논현역', lat: 37.5, lng: 127, attrs: {} as Record<string, unknown> }
    expect(spotOf(l, 'ko', t)).toEqual({ type: 'exact', text: '논현역' }); expect(spotOf({ ...l, attrs: { near: '논현역' } }, 'ko', t).type).toBe('near'); expect(spotOf({ ...l, lat: null, attrs: { facts: { v: 1, kind: '배달', station: '논현역' } } }, 'ko', t).type).toBe('near')
    expect(spotOf({ ...l, address: '경기 화성시', lat: null }, 'ko', t)).toEqual({ type: 'none', text: '경기 화성시 · fact.noSpot' })
  })
  it('상세 줄: 번역 줄 수가 다르면 원문 줄을 씀', () => { const f = { v: 1, kind: '배달', notes: [1, 5] }; expect(noteLines(f, 'a\n- b\nc', 'A\nB\nC')).toEqual(['B']); expect(noteLines(f, 'a\n- b\nc', 'A')).toEqual(['b']) })
  it('지도 표시: 역 근처만 모인 자리는 원, 가게가 섞이면 핀', () => {
    const el = () => ({ className: '', textContent: '', dataset: {}, kids: [] as unknown[], appendChild(x: unknown) { this.kids.push(x) } }); (globalThis as any).document = { createElement: el }
    const p = (near: boolean[]) => pinElement({ kind: 'pin', key: 'k', at: { lat: 1, lng: 1 }, items: near.map((n, i) => ({ id: String(i), title: 't', near: n })) } as any)
    expect(p([true]).bottom).toBe(false); expect(p([true, false]).bottom).toBe(true); expect(p([true, true]).node.className).toBe('lm-near'); delete (globalThis as any).document
  })
})
