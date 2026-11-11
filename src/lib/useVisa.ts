import { store } from './store';
import { useStore } from './useStore';
import type { VisaCode } from './visa';

export function useVisa(): [VisaCode, (v: VisaCode) => void] {
  return [useStore(store.getVisa) ?? 'NONE', (v) => { void store.setVisa(v); }];
}
