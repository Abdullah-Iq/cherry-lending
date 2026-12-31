import { collection, limit, query, where } from 'firebase/firestore';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Empty, Loading, Screen } from '@/components/ui';
import { db } from '@/config/firebase';
import { useToast } from '@/context/toast-context';
import { useLiveList } from '@/hooks/use-live';
import { api } from '@/lib/api';
import { money } from '@/lib/format';

/** Normally empty: a refund stays here only if Paddle could not be reached or refused it. */
export default function Refunds() {
  const toast = useToast();
  const list = useLiveList<{ id: string; loanId: string; refundAmount: number }>('refunds', () => query(collection(db, 'payments'), where('status', '==', 'refund_pending'), limit(50)));
  if (list.loading) return <Screen><Loading /></Screen>;
  return (
    <Screen width={680}>
      {!list.data.length ? <Empty icon="checkmark-circle-outline" title="No refunds are waiting" /> : null}
      {list.data.map((p) => <Card key={p.id} style={{ marginBottom: 8, gap: 8 }}><ThemedText style={{ fontWeight: 700 }}>{money(p.refundAmount)}</ThemedText><ThemedText type="small">Loan {p.loanId}</ThemedText><Button title="Send refund again" onPress={() => { api.post(`/admin/payments/${p.id}/retry-refund`).then(() => toast.show('Refund sent.')).catch(toast.fail); }} /></Card>)}
    </Screen>
  );
}
