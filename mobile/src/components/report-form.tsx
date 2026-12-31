import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { useState } from 'react';
import { Button, Card, Field, Row } from './ui';
import { db } from '@/config/firebase';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/context/toast-context';

export function ReportForm({ targetType, targetId, targetLabel }: { targetType: 'book' | 'user'; targetId: string; targetLabel: string }) {
  const { uid } = useAuth();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  if (!open) return <Button kind="secondary" icon="flag-outline" title={`Report this ${targetType}`} onPress={() => setOpen(true)} />;
  const send = async () => {
    try {
      await addDoc(collection(db, 'reports'), { reporterId: uid, targetType, targetId, targetLabel: targetLabel.slice(0, 200), reason: reason.trim(), status: 'open', createdAt: serverTimestamp() });
      toast.show('Thank you. A librarian will look at it.');
      setOpen(false); setReason('');
    } catch (e) { toast.fail(e); }
  };
  return (
    <Card>
      <Field label="What is wrong?" value={reason} onChangeText={setReason} multiline maxLength={500} />
      <Row><Button title="Send report" onPress={send} disabled={reason.trim().length < 5} /><Button kind="secondary" title="Cancel" onPress={() => setOpen(false)} /></Row>
    </Card>
  );
}
