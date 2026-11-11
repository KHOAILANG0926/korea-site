import { useEffect, useState } from 'react';
import { subscribe } from './store';

// 저장소가 바뀌거나 deps가 바뀌면 다시 읽는다. 읽는 중이면 undefined.
export function useStore<T>(read: () => Promise<T>, deps: unknown[] = []): T | undefined {
  const [value, setValue] = useState<T | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    const run = () => { read().then((v) => { if (alive) setValue(v); }).catch(() => { /* 읽기 실패는 빈 상태로 */ }); };
    run();
    const off = subscribe(run);
    return () => { alive = false; off(); };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return value;
}
