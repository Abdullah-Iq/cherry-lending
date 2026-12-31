import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SelectProps } from './select-field.shared';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';
import { Button, Field, Label } from './ui';
import { useTheme } from '@/hooks/use-theme';

/** Phone version of the same field: react-select needs a browser, so this is a searchable full-screen list. */
export function SelectField({ label, options, value, onChange, multi = false, placeholder = 'Choose…' }: SelectProps) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const close = () => { setOpen(false); setFilter(''); };
  const toggle = (item: string) => {
    if (!multi) { onChange([item]); close(); return; }
    onChange(value.includes(item) ? value.filter((v) => v !== item) : [...value, item]);
  };
  const names = options.filter((o) => value.includes(o.value)).map((o) => o.label).join(', ');
  return (
    <View style={{ marginBottom: 16 }}>
      <Label>{label}</Label>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${names || placeholder}`} onPress={() => setOpen(true)} style={[styles.control, { borderColor: c.border }]}>
        <ThemedText numberOfLines={1} style={{ flex: 1 }} themeColor={names ? 'text' : 'textSecondary'}>{names || placeholder}</ThemedText>
        <Ionicons name="chevron-down" size={18} color={c.textSecondary} />
      </Pressable>
      <Modal visible={open} animationType="slide" onRequestClose={close}>
        <ThemedView style={[styles.sheet, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
          <Field label={`Search ${label.toLowerCase()}`} value={filter} onChangeText={setFilter} autoCorrect={false} />
          <FlatList data={options.filter((o) => o.label.toLowerCase().includes(filter.toLowerCase()))} keyExtractor={(o) => o.value} keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <Pressable accessibilityRole="button" onPress={() => toggle(item.value)} style={[styles.option, { borderColor: c.border }]}>
                <ThemedText style={{ flex: 1 }}>{item.label}</ThemedText>
                {value.includes(item.value) ? <Ionicons name="checkmark" size={20} color={c.primary} /> : null}
              </Pressable>
            )} />
          <Button title={multi ? 'Done' : 'Close'} onPress={close} kind={multi ? 'primary' : 'secondary'} />
        </ThemedView>
      </Modal>
    </View>
  );
}
const styles = StyleSheet.create({
  control: { borderWidth: 1, borderRadius: 12, minHeight: 48, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center' },
  sheet: { flex: 1, paddingHorizontal: 16 },
  option: { paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row' },
});
