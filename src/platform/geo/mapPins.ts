// 지도 표시 모양(두 지도 공용): 가게 위치 = 빨간 핀, 역 근처 = 파란 점선 원, 묶음 = 숫자 핀.
import type { MapItem, PinPlan } from './mapPlan'
export interface MapProps { items: MapItem[]; onPick: (id: string) => void; country?: string; focus?: string }
const make = (tag: string, cls: string, text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e }

/** 표시 하나. bottom = 뾰족한 끝이 좌표에 닿는 핀(원은 가운데). 역 근처만 모인 자리·묶음은 원. */
export function pinElement(p: PinPlan, onClick?: () => void): { node: HTMLElement; bottom: boolean } {
  const n = p.kind === 'cluster' ? p.count : p.items.length; const near = p.items.every((i) => i.near)
  const node = make('div', near ? 'lm-near' : 'lm-pin-wrap lm-box'); node.title = n > 1 ? String(n) : p.items[0].title; node.dataset.testid = near ? 'map-near' : 'map-pin'
  if (!near) node.appendChild(make('span', 'lm-pin'))
  if (n > 1) node.appendChild(make('span', 'lm-pin-n', String(n)))
  if (onClick) node.onclick = onClick
  return { node, bottom: !near }
}
/** 한 자리에 공고가 여럿일 때 고르는 창. */
export function popElement(items: MapItem[], pick: (id: string) => void, close?: () => void): HTMLElement {
  const box = make('div', `lm-pop${close ? ' lm-pop--box' : ''}`)
  for (const i of items) { const b = make('button', '', i.title) as HTMLButtonElement; b.type = 'button'; b.onclick = () => pick(i.id); box.appendChild(b) }
  if (close) { const x = make('button', 'lm-x', '✕') as HTMLButtonElement; x.type = 'button'; x.onclick = close; box.appendChild(x) }
  return box
}
