import PhoneInput from 'react-phone-number-input';
import 'react-phone-number-input/style.css';
import { View } from 'react-native';
import { ThemedText } from './themed-text';
import { Label } from './ui';
import { useTheme } from '@/hooks/use-theme';

/** Value is in international format, for example +923001234567. */
export function PhoneField({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string }) {
  const c = useTheme();
  return (
    <View style={{ marginBottom: 16 }}>
      <Label>Phone number</Label>
      <PhoneInput international defaultCountry="PK" value={value || undefined} onChange={(v) => onChange(v ?? '')} aria-label="Phone number"
        style={{ border: `1px solid ${error ? c.danger : c.border}`, borderRadius: 12, padding: '0 14px', minHeight: 48, colorScheme: 'light dark' }}
        numberInputProps={{ style: { border: 0, outline: 'none', fontSize: 16, background: 'transparent', color: c.text, height: 46, width: '100%' } }} />
      {error ? <ThemedText type="small" themeColor="danger">{error}</ThemedText> : null}
    </View>
  );
}
