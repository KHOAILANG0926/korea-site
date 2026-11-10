import { VISAS, type VisaCode } from '../lib/visa';

export default function VisaPicker({ value, onChange }: { value: VisaCode; onChange: (v: VisaCode) => void }) {
  return (
    <label className="visa-picker">
      Visa của bạn:
      <select value={value} onChange={(e) => onChange(e.target.value as VisaCode)}>
        {VISAS.map((v) => (
          <option key={v.code} value={v.code}>{v.label}</option>
        ))}
      </select>
    </label>
  );
}
