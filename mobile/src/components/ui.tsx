import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

/** Page body: centred on wide screens. `top` adds the status bar space on screens without a header. */
export function Screen({ children, top = false, scroll = true, width = MaxContentWidth }: { children: React.ReactNode; top?: boolean; scroll?: boolean; width?: number }) {
  const insets = useSafeAreaInsets();
  const inner = [styles.inner, { maxWidth: width, paddingTop: Spacing.three + (top ? insets.top : 0), paddingBottom: Spacing.four + insets.bottom }];
  if (!scroll) return <ThemedView style={styles.fill}><View style={[inner, styles.fill]}>{children}</View></ThemedView>;
  return (
    <ThemedView style={styles.fill}>
      <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={inner}>{children}</ScrollView>
    </ThemedView>
  );
}

type ButtonProps = { title: string; onPress: () => void; kind?: 'primary' | 'secondary' | 'danger'; icon?: IconName; busy?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle> };
export function Button({ title, onPress, kind = 'primary', icon, busy, disabled, style }: ButtonProps) {
  const c = useTheme();
  const fg = kind === 'primary' ? c.onPrimary : kind === 'danger' ? c.danger : c.text;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: disabled || busy, busy }} disabled={disabled || busy} onPress={onPress}
      style={({ pressed }) => [styles.button, { backgroundColor: kind === 'primary' ? c.primary : c.backgroundElement, borderColor: kind === 'primary' ? c.primary : kind === 'danger' ? c.danger : c.border, opacity: disabled ? 0.45 : pressed ? 0.75 : 1 }, style]}>
      {busy ? <ActivityIndicator size="small" color={fg} /> : icon ? <Ionicons name={icon} size={18} color={fg} /> : null}
      <ThemedText style={[styles.buttonText, { color: fg }]}>{title}</ThemedText>
    </Pressable>
  );
}

export function IconButton({ icon, label, onPress, badge, color, size = 22 }: { icon: IconName; label: string; onPress: () => void; badge?: number; color?: string; size?: number }) {
  const c = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4} style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.6 }]}>
      <Ionicons name={icon} size={size} color={color ?? c.text} />
      {badge ? <Badge count={badge} style={styles.corner} /> : null}
    </Pressable>
  );
}
export function Badge({ count, style }: { count: number; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  return <View style={[styles.badge, { backgroundColor: c.primary }, style]}><ThemedText style={[styles.badgeText, { color: c.onPrimary }]}>{count > 99 ? '99+' : count}</ThemedText></View>;
}

export function Label({ children }: { children: string }) { return <ThemedText type="smallBold" style={{ marginBottom: 6 }}>{children}</ThemedText>; }
export function Field({ label, error, hint, style, ...input }: TextInputProps & { label: string; error?: string; hint?: string }) {
  const c = useTheme();
  return (
    <View style={styles.field}>
      <Label>{label}</Label>
      <TextInput accessibilityLabel={label} placeholderTextColor={c.textSecondary} {...input}
        style={[styles.input, { color: c.text, backgroundColor: c.background, borderColor: error ? c.danger : c.border }, input.multiline && { minHeight: 90, textAlignVertical: 'top' }, style]} />
      {error ? <ThemedText type="small" themeColor="danger">{error}</ThemedText> : hint ? <ThemedText type="small" themeColor="textSecondary">{hint}</ThemedText> : null}
    </View>
  );
}

export function Card({ children, style, onPress }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const c = useTheme();
  const look = [styles.card, { backgroundColor: c.backgroundElement, borderColor: c.border }, style];
  if (!onPress) return <View style={look}>{children}</View>;
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [look, pressed && { opacity: 0.8 }]}>{children}</Pressable>;
}

export function Chip({ title, selected, onPress }: { title: string; selected: boolean; onPress: () => void }) {
  const c = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress}
      style={[styles.chip, { backgroundColor: selected ? c.primary : c.background, borderColor: selected ? c.primary : c.border }]}>
      <ThemedText type="small" style={{ color: selected ? c.onPrimary : c.text }}>{title}</ThemedText>
    </Pressable>
  );
}

const STATUS: Record<string, [string, 'accent' | 'primary' | 'textSecondary' | 'danger']> = {
  available: ['Available', 'accent'], reserved: ['Reserved', 'primary'], on_loan: ['On loan', 'primary'], hidden: ['Hidden', 'danger'],
  requested: ['Waiting for owner', 'primary'], approved: ['Approved', 'accent'], active: ['On loan', 'primary'], returned: ['Returned', 'accent'],
  declined: ['Declined', 'textSecondary'], cancelled: ['Cancelled', 'textSecondary'], suspended: ['Suspended', 'danger'],
  open: ['Open', 'primary'], resolved: ['Resolved', 'accent'], dismissed: ['Dismissed', 'textSecondary'], overdue: ['Overdue', 'danger'],
};
export function Status({ value }: { value: string }) {
  const c = useTheme();
  const [text, color] = STATUS[value] ?? [value, 'textSecondary'];
  return <View style={[styles.status, { borderColor: c[color] }]}><ThemedText style={[styles.statusText, { color: c[color] }]}>{text}</ThemedText></View>;
}

export function Avatar({ name, url, size = 44 }: { name: string; url?: string | null; size?: number }) {
  const c = useTheme();
  const shape = { width: size, height: size, borderRadius: size / 2 };
  if (url) return <Image source={url} style={shape} contentFit="cover" accessibilityLabel={name} />;
  return <View style={[shape, styles.center, { backgroundColor: c.backgroundSelected }]}><ThemedText style={{ fontSize: size * 0.4, lineHeight: size * 0.55, color: c.primary, fontWeight: 700 }}>{(name[0] ?? '?').toUpperCase()}</ThemedText></View>;
}

export function Stars({ value, onChange, size = 16 }: { value: number; onChange?: (v: number) => void; size?: number }) {
  const c = useTheme();
  return (
    <View style={styles.row} accessibilityLabel={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => {
        const icon = <Ionicons name={value >= n - 0.25 ? 'star' : value >= n - 0.75 ? 'star-half' : 'star-outline'} size={size} color={c.primary} />;
        return onChange ? <Pressable key={n} accessibilityRole="button" accessibilityLabel={`${n} stars`} onPress={() => onChange(n)} style={{ padding: 4 }}>{icon}</Pressable> : <View key={n}>{icon}</View>;
      })}
    </View>
  );
}

export function Empty({ icon, title, text, children }: { icon: IconName; title: string; text?: string; children?: React.ReactNode }) {
  const c = useTheme();
  return (
    <View style={[styles.center, { padding: Spacing.five, gap: Spacing.two }]}>
      <Ionicons name={icon} size={40} color={c.textSecondary} />
      <ThemedText style={{ fontWeight: 700, textAlign: 'center' }}>{title}</ThemedText>
      {text ? <ThemedText themeColor="textSecondary" style={{ textAlign: 'center' }}>{text}</ThemedText> : null}
      {children}
    </View>
  );
}
export function Loading() { return <View style={[styles.center, { padding: Spacing.five }]}><ActivityIndicator size="large" color={useTheme().primary} accessibilityLabel="Loading" /></View>; }
export function Heading({ children, right }: { children: string; right?: React.ReactNode }) {
  return <View style={[styles.row, { justifyContent: 'space-between', marginTop: Spacing.four, marginBottom: Spacing.two }]}><ThemedText accessibilityRole="header" style={styles.heading}>{children}</ThemedText>{right}</View>;
}
export function Row({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) { return <View style={[styles.row, { gap: Spacing.two }, style]}>{children}</View>; }

/** Yes/no question that works on phones and in the browser. */
export function confirm(title: string, text: string, action: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${title}\n\n${text}`));
  return new Promise((resolve) => Alert.alert(title, text, [
    { text: 'Back', style: 'cancel', onPress: () => resolve(false) }, { text: action, style: 'destructive', onPress: () => resolve(true) },
  ], { onDismiss: () => resolve(false) }));
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  inner: { width: '100%', alignSelf: 'center', paddingHorizontal: Spacing.three },
  center: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  button: { minHeight: 46, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  buttonText: { fontSize: 16, lineHeight: 22, fontWeight: 700 },
  iconButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  corner: { position: 'absolute', top: 2, right: 0 },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontSize: 11, lineHeight: 14, fontWeight: 700 },
  field: { marginBottom: Spacing.three },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, minHeight: 48 },
  card: { borderWidth: 1, borderRadius: 16, padding: Spacing.three },
  chip: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 },
  status: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 9, paddingVertical: 2, alignSelf: 'flex-start' },
  statusText: { fontSize: 12, lineHeight: 17, fontWeight: 700 },
  heading: { fontSize: 20, lineHeight: 26, fontWeight: 700 },
});
