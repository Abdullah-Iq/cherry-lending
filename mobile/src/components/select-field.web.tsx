import Select from 'react-select';
import { View } from 'react-native';
import type { SelectProps } from './select-field.shared';
import { Label } from './ui';
import { useTheme } from '@/hooks/use-theme';

/** Browser version: react-select with search and multi-select. */
export function SelectField({ label, options, value, onChange, multi = false, placeholder = 'Choose…' }: SelectProps) {
  const c = useTheme();
  const chosen = options.filter((o) => value.includes(o.value));
  return (
    <View style={{ marginBottom: 16, zIndex: 10 }}>
      <Label>{label}</Label>
      <Select
        aria-label={label} options={options} isMulti={multi} isClearable={multi} placeholder={placeholder} menuPortalTarget={document.body}
        value={multi ? chosen : (chosen[0] ?? null)}
        onChange={(next) => onChange((Array.isArray(next) ? next : next ? [next] : []).map((o) => o.value))}
        styles={{ control: (base) => ({ ...base, minHeight: 48, borderRadius: 12, fontFamily: 'var(--font-display)' }), option: (base, o) => ({ ...base, color: c.text, backgroundColor: o.isFocused || o.isSelected ? c.backgroundSelected : c.background }), menuPortal: (base) => ({ ...base, zIndex: 3000, fontFamily: 'var(--font-display)' }) }}
        theme={(t) => ({ ...t, colors: { ...t.colors, primary: c.primary, primary25: c.backgroundSelected, primary50: c.backgroundSelected, neutral0: c.background, neutral10: c.backgroundSelected, neutral20: c.border, neutral30: c.textSecondary, neutral50: c.textSecondary, neutral80: c.text } })}
      />
    </View>
  );
}
