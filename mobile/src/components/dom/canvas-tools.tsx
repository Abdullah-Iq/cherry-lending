// Small HTML controls shared by the photo editor and the whiteboard.
import type { CSSProperties } from 'react';

export const COLORS = ['#B51F3A', '#1F5BB5', '#1F6B43', '#E08A00', '#222222'];
export const barStyle: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 10 };

export function Tool({ label, on = false, onClick }: { label: string; on?: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      style={{ minHeight: 40, padding: '6px 12px', borderRadius: 10, border: '1px solid #E9D6DA', background: on ? '#B51F3A' : '#FBF1F3', color: on ? '#fff' : '#2A1519', fontSize: 14, cursor: 'pointer' }}>{label}</button>
  );
}
export function Swatches({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return <>{COLORS.map((c) => <button key={c} type="button" aria-label={`Colour ${c}`} aria-pressed={c === value} onClick={() => onChange(c)} style={{ width: 32, height: 32, borderRadius: 16, background: c, border: c === value ? '3px solid #F0899B' : '3px solid #fff', cursor: 'pointer' }} />)}</>;
}
