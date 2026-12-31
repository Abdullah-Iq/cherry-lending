import { collection, deleteDoc, doc, limit, query, serverTimestamp, setDoc } from 'firebase/firestore';
import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { Whiteboard } from '@/components/heavy';
import { ThemedText } from '@/components/themed-text';
import { Empty, Loading, Screen } from '@/components/ui';
import { db } from '@/config/firebase';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/context/toast-context';
import { useLiveList } from '@/hooks/use-live';

/** Learn together: a board that both people in a chat can draw on at the same time. */
export default function Board() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { uid } = useAuth();
  const toast = useToast();
  const live = useLiveList<{ id: string; json: string }>(`shapes/${id}`, () => query(collection(db, 'conversations', id, 'shapes'), limit(500)));
  const shapes = useMemo(() => Object.fromEntries(live.data.map((s) => [s.id, s.json])), [live.data]);
  const ref = (shape: string) => doc(db, 'conversations', id, 'shapes', shape);
  if (live.loading) return <Screen><Loading /></Screen>;
  if (live.error) return <Screen><Empty icon="easel-outline" title="This board cannot be opened" /></Screen>;
  return (
    <Screen>
      <ThemedText themeColor="textSecondary" style={{ marginBottom: 12 }}>Explain an idea from a book, or sketch where to meet. Both of you see every change at once.</ThemedText>
      <Whiteboard shapes={shapes} dom={{ style: { height: 520 }, scrollEnabled: false }}
        onSave={async (shape, json) => { await setDoc(ref(shape), { json, by: uid, updatedAt: serverTimestamp() }).catch(toast.fail); }}
        onRemove={async (shape) => { await deleteDoc(ref(shape)).catch(toast.fail); }} />
    </Screen>
  );
}
