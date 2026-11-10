import { useEffect, useState } from 'react';
import { subscribe } from './store';

// 저장소가 바뀌거나 deps가 바뀌면 다시 읽는다.
export function useStore<T>(read: () => T, deps: unknown[] = []): T {
  const [value, setValue] = useState(read);
  useEffect(() => {
    setValue(read());
    return subscribe(() => setValue(read()));
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return value;
}
