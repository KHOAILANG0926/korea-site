import { VISAS, type VisaCode } from '../lib/visa';

// 작은 한 줄: "Visa: D-2 ▾" — 비자는 한 번 고르면 모든 화면이 같이 쓴다(store.getVisa).
export default function VisaPicker({ value, onChange }: { value: VisaCode; onChange: (v: VisaCode) => void }) {
  return (
    <label className="visa-picker">
      Visa:
      <select value={value} onChange={(e) => onChange(e.target.value as VisaCode)}>
        {VISAS.map((v) => (
          <option key={v.code} value={v.code}>{v.label}</option>
        ))}
      </select>
    </label>
  );
}
