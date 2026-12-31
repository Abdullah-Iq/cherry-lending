import { collection, doc, query, where } from 'firebase/firestore';
import * as WebBrowser from 'expo-web-browser';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { isOverdue } from '../(tabs)/loans';
import { Cover } from '@/components/book-card';
import { openDirections, PlaceField, PlaceMap } from '@/components/place-field';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Chip, confirm, Empty, Field, Heading, Loading, Row, Screen, Stars, Status } from '@/components/ui';
import { db } from '@/config/firebase';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/context/toast-context';
import { useLiveDoc, useLiveList } from '@/hooks/use-live';
import { api } from '@/lib/api';
import { dateTime, day, money } from '@/lib/format';
import type { Loan, Meetup, Place } from '@/lib/types';

const NEXT: Record<string, [borrower: string, owner: string]> = {
  requested: ['Waiting for the owner to answer.', 'Somebody wants to borrow your book. Approve or decline.'],
  approved: ['Arrange a pickup, then collect the book.', 'Meet the borrower, then confirm that you handed over the book.'],
  active: ['Enjoy the book. Arrange a return before the due date.', 'When you have the book back, confirm it here.'],
  returned: ['All done. You can leave a review.', 'All done. You can leave a review.'],
};

function MeetupPlanner({ loan, purpose, onDone }: { loan: Loan; purpose: 'pickup' | 'return'; onDone: () => void }) {
  const toast = useToast();
  // Local calendar dates of the next 7 days.
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return { key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, label: d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) }; });
  const [date, setDate] = useState(days[1].key);
  const [slots, setSlots] = useState<string[] | null>(null);
  const [slot, setSlot] = useState('');
  const [place, setPlace] = useState<Place>({ name: '', lat: null, lng: null });
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setSlots(null); setSlot('');
    try { setSlots((await api.get<{ slots: string[] }>('/meetups/slots', { loanId: loan.id, date })).slots); }
    catch (e) { toast.fail(e); setSlots([]); }
  }, [date, loan.id, toast]);
  useEffect(() => { load(); }, [load]);
  const book = async () => {
    setBusy(true);
    try { await api.post('/meetups', { loanId: loan.id, purpose, startsAt: slot, place }); toast.show('Meetup booked.'); onDone(); }
    catch (e) { toast.fail(e); load(); }
    finally { setBusy(false); }
  };
  return (
    <Card>
      <Row style={{ flexWrap: 'wrap' }}>{days.map((d) => <Chip key={d.key} title={d.label} selected={d.key === date} onPress={() => setDate(d.key)} />)}</Row>
      <ThemedText type="smallBold" style={{ marginTop: 14, marginBottom: 6 }}>Free times</ThemedText>
      {slots === null ? <Loading /> : slots.length ? <Row style={{ flexWrap: 'wrap', marginBottom: 14 }}>{slots.map((s) => <Chip key={s} title={new Date(s).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} selected={s === slot} onPress={() => setSlot(s)} />)}</Row>
        : <ThemedText themeColor="textSecondary" style={{ marginBottom: 14 }}>No free times on this day. The owner sets these in Settings.</ThemedText>}
      <PlaceField value={place} onChange={setPlace} />
      <Row><Button title="Book meetup" onPress={book} busy={busy} disabled={!slot || place.name.trim().length < 2} /><Button kind="secondary" title="Close" onPress={onDone} /></Row>
    </Card>
  );
}

export default function LoanScreen() {
  const { id, paid } = useLocalSearchParams<{ id: string; paid?: string }>();
  const { uid } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const { data: loan, loading } = useLiveDoc<Loan>(`loan/${id}`, () => doc(db, 'loans', id));
  const meetups = useLiveList<Meetup>(`meetups/${id}/${uid}`, () => query(collection(db, 'meetups'), where('participants', 'array-contains', uid), where('loanId', '==', id)));
  const [busy, setBusy] = useState('');
  const [planning, setPlanning] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const review = useLiveDoc<{ rating: number }>(`review/${id}/${uid}`, () => doc(db, 'reviews', `${id}_${uid}`));
  const run = useCallback(async (name: string, task: () => Promise<void>) => { setBusy(name); try { await task(); } catch (e) { toast.fail(e); } finally { setBusy(''); } }, [toast]);
  // The server asks Paddle itself; the app's word is never enough.
  const verify = useCallback(() => run('verify', async () => { const r = await api.post<{ paid: boolean }>(`/loans/${id}/verify-payment`); toast.show(r.paid ? 'Payment confirmed.' : 'The payment is not complete yet.'); }), [id, run, toast]);
  useEffect(() => { if (paid) { router.setParams({ paid: undefined }); verify(); } }, [paid, router, verify]);

  if (loading) return <Screen><Loading /></Screen>;
  if (!loan) return <Screen><Empty icon="alert-circle-outline" title="Loan not found" /></Screen>;
  const owner = loan.ownerId === uid;
  const act = (action: string, question?: string) => run(action, async () => {
    if (question && !(await confirm('Are you sure?', question, 'Yes'))) return;
    await api.post(`/loans/${id}/${action}`);
  });
  const pay = () => run('pay', async () => {
    const { url } = await api.post<{ url: string }>(`/loans/${id}/checkout`);
    if (Platform.OS === 'web') { window.location.assign(url); return; }
    await WebBrowser.openBrowserAsync(url);
    await verify();
  });
  const chat = () => run('chat', async () => { const c = await api.post<{ id: string }>('/conversations', { userId: owner ? loan.borrowerId : loan.ownerId }); router.push(`/chat/${c.id}`); });
  const purpose = loan.status === 'approved' ? 'pickup' : 'return';
  const booked = meetups.data.filter((m) => m.status === 'booked' && (['approved', 'active'].includes(loan.status) ? m.purpose === purpose : false));
  const mustPay = loan.status === 'approved' && loan.paymentStatus === 'unpaid';
  return (
    <Screen width={680}>
      <Row style={{ gap: 16, alignItems: 'flex-start' }}>
        <Cover title={loan.bookTitle} url={loan.bookCover} width={76} />
        <View style={{ flex: 1, gap: 4 }}>
          <ThemedText style={{ fontSize: 20, lineHeight: 26, fontWeight: 700 }}>{loan.bookTitle}</ThemedText>
          <ThemedText type="small">{owner ? `Borrower: ${loan.borrowerName}` : `Owner: ${loan.ownerName}`}</ThemedText>
          <ThemedText type="small">{loan.dueDate ? `Due ${day(loan.dueDate)}` : `For ${loan.days} days`}</ThemedText>
          <Status value={isOverdue(loan) ? 'overdue' : loan.status} />
        </View>
      </Row>
      {loan.note ? <Card style={{ marginTop: 16 }}><ThemedText type="small" themeColor="textSecondary">Note from {loan.borrowerName}</ThemedText><ThemedText>{loan.note}</ThemedText></Card> : null}
      {NEXT[loan.status] ? <ThemedText style={{ marginTop: 16 }}>{mustPay ? (owner ? 'Waiting for the borrower to pay.' : 'Approved! Pay now to confirm the loan.') : NEXT[loan.status][owner ? 1 : 0]}</ThemedText> : null}
      {loan.total > 0 ? (
        <Card style={{ marginTop: 16, gap: 4 }}>
          <Row style={{ justifyContent: 'space-between' }}><ThemedText>Lending fee</ThemedText><ThemedText>{loan.fee ? money(loan.fee) : 'None'}</ThemedText></Row>
          <Row style={{ justifyContent: 'space-between' }}><ThemedText>Deposit (returned later)</ThemedText><ThemedText>{loan.deposit ? money(loan.deposit) : 'None'}</ThemedText></Row>
          <Row style={{ justifyContent: 'space-between' }}><ThemedText style={{ fontWeight: 700 }}>Total</ThemedText><ThemedText style={{ fontWeight: 700 }}>{money(loan.total)}</ThemedText></Row>
          <ThemedText type="small" themeColor="textSecondary">{{ unpaid: 'Not paid yet', paid: 'Paid', refunded: `Refunded ${loan.status === 'returned' ? money(loan.deposit) : money(loan.total)}`, not_required: '' }[loan.paymentStatus]}</ThemedText>
        </Card>
      ) : null}
      <Row style={{ marginTop: 16, flexWrap: 'wrap' }}>
        {owner && loan.status === 'requested' ? <><Button title="Approve" busy={busy === 'approve'} onPress={() => act('approve')} /><Button kind="danger" title="Decline" onPress={() => act('decline')} /></> : null}
        {!owner && mustPay ? <><Button title={`Pay ${money(loan.total)}`} icon="card-outline" busy={busy === 'pay'} onPress={pay} /><Button kind="secondary" title="I have paid" busy={busy === 'verify'} onPress={verify} /></> : null}
        {owner && loan.status === 'approved' && !mustPay ? <Button title="I handed over the book" busy={busy === 'handover'} onPress={() => act('handover', 'Confirm only when the borrower has the book.')} /> : null}
        {owner && loan.status === 'active' ? <Button title="I have the book back" busy={busy === 'return'} onPress={() => act('return', 'The deposit will be returned to the borrower.')} /> : null}
        <Button kind="secondary" icon="chatbubble-outline" title="Message" busy={busy === 'chat'} onPress={chat} />
        {['requested', 'approved'].includes(loan.status) ? <Button kind="danger" title="Cancel loan" onPress={() => act('cancel', loan.paymentStatus === 'paid' ? 'The full payment will be refunded.' : 'The other person will be told.')} /> : null}
      </Row>
      {['approved', 'active'].includes(loan.status) ? (
        <>
          <Heading>{purpose === 'pickup' ? 'Pickup meetup' : 'Return meetup'}</Heading>
          {booked.map((m) => (
            <Card key={m.id} style={{ gap: 8, marginBottom: 12 }}>
              <ThemedText style={{ fontWeight: 700 }}>{dateTime(m.startsAt)}</ThemedText>
              <ThemedText>📍 {m.place.name}</ThemedText>
              <PlaceMap place={m.place} />
              <Row style={{ flexWrap: 'wrap' }}><Button kind="secondary" icon="navigate-outline" title="Directions" onPress={() => openDirections(m.place)} /><Button kind="danger" title="Cancel meetup" onPress={() => run('meet', () => api.delete(`/meetups/${m.id}`))} /></Row>
            </Card>
          ))}
          {planning ? <MeetupPlanner loan={loan} purpose={purpose} onDone={() => setPlanning(false)} /> : <Button kind="secondary" icon="calendar-outline" title={booked.length ? 'Choose another time' : 'Book a time'} onPress={() => setPlanning(true)} />}
        </>
      ) : null}
      {loan.status === 'returned' && !review.loading ? (review.data ? <ThemedText themeColor="textSecondary" style={{ marginTop: 20 }}>You reviewed this loan. Thank you!</ThemedText> : (
        <Card style={{ marginTop: 20 }}>
          <ThemedText style={{ fontWeight: 700 }}>How was it with {owner ? loan.borrowerName : loan.ownerName}?</ThemedText>
          <Stars value={rating} onChange={setRating} size={28} />
          <Field label="Comment (optional)" value={comment} onChangeText={setComment} multiline maxLength={500} />
          <Button title="Post review" busy={busy === 'review'} onPress={() => run('review', async () => { await api.post(`/loans/${id}/review`, { rating, comment }); toast.show('Thank you!'); })} />
        </Card>
      )) : null}
    </Screen>
  );
}
