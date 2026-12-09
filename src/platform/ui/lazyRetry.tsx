import { lazy, type ComponentType } from 'react'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
/** 화면 파일 불러오기를 몇 번 다시 시도한다(순간적인 네트워크 끊김 대비). */
export async function retryImport<T>(load: () => Promise<T>, tries = 3, delayMs = 400): Promise<T> {
  let last: unknown
  for (let i = 0; i < tries; i++) {
    try { return await load() } catch (e) { last = e; if (i < tries - 1) await wait(delayMs * (i + 1)) }
  }
  throw last
}

/** React.lazy는 한 번 실패하면 영원히 실패 상태로 남는다. 이 버전은 실패 뒤에 새로 만들어, 오류 화면의 '다시 시도'가 실제로 다시 불러온다. */
const resets = new Set<() => void>()
/** 오류 화면의 '다시 시도'가 부른다: 실패했던 화면 파일을 새로 불러오게 한다. */
export function retryFailedLoads() { resets.forEach((r) => r()); resets.clear() }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyRetry<C extends ComponentType<any>>(load: () => Promise<{ default: C }>): C {
  let current: ComponentType<object>
  const make = (): ComponentType<object> => lazy(() => retryImport(load).catch((e) => { resets.add(() => { current = make() }); throw e })) as unknown as ComponentType<object>
  current = make()
  return function LazyRetry(props: object) { const C = current; return <C {...props} /> } as unknown as C
}
