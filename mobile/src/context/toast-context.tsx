import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemedText } from '@/components/themed-text';
import { errorText } from '@/lib/format';

type Toast = { text: string; bad: boolean };
type ToastValue = { show: (text: string) => void; fail: (error: unknown) => void };
const ToastContext = createContext<ToastValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const insets = useSafeAreaInsets();
  const open = useCallback((next: Toast) => {
    clearTimeout(timer.current);
    setToast(next);
    timer.current = setTimeout(() => setToast(null), next.bad ? 6000 : 3000);
  }, []);
  const value = useMemo<ToastValue>(() => ({
    show: (text) => open({ text, bad: false }),
    fail: (error) => open({ text: errorText(error), bad: true }),
  }), [open]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast ? (
        <Pressable accessibilityRole="alert" onPress={() => setToast(null)} style={[styles.toast, { top: insets.top + 12, backgroundColor: toast.bad ? '#8E1229' : '#1F5B3A' }]}>
          <ThemedText style={styles.text}>{toast.text}</ThemedText>
        </Pressable>
      ) : null}
    </ToastContext.Provider>
  );
}
export function useToast() {
  const value = useContext(ToastContext);
  if (!value) throw new Error('useToast must be used inside ToastProvider');
  return value;
}
const styles = StyleSheet.create({
  toast: { position: 'absolute', alignSelf: 'center', maxWidth: 480, marginHorizontal: 16, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 12, zIndex: 2000, elevation: 10 },
  text: { color: '#fff', fontSize: 15, lineHeight: 21 },
});
