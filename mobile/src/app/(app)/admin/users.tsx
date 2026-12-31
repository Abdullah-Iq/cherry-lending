import { collection, limit, orderBy, query } from 'firebase/firestore';
import { useState } from 'react';
import { View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { Avatar, Button, Card, Chip, confirm, Empty, Field, Loading, Row, Screen, Status } from '@/components/ui';
import { db } from '@/config/firebase';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/context/toast-context';
import { useLiveList } from '@/hooks/use-live';
import { api } from '@/lib/api';
import type { Role, UserDoc } from '@/lib/types';

export default function Users() {
  const { uid } = useAuth();
  const toast = useToast();
  const [filter, setFilter] = useState('');
  const [size, setSize] = useState(50);
  const users = useLiveList<UserDoc & { id: string }>(`users/${size}`, () => query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(size)));
  const change = async (user: UserDoc & { id: string }, body: { role?: Role; status?: string }, question: string) => {
    if (!(await confirm(user.displayName, question, 'Yes'))) return;
    api.patch(`/admin/users/${user.id}`, body).then(() => toast.show('Saved.')).catch(toast.fail);
  };
  const shown = users.data.filter((u) => `${u.displayName} ${u.email}`.toLowerCase().includes(filter.trim().toLowerCase()));
  return (
    <Screen>
      <Field label="Find by name or email" value={filter} onChangeText={setFilter} autoCapitalize="none" />
      {users.loading ? <Loading /> : !shown.length ? <Empty icon="people-outline" title="No users found" /> : null}
      <View style={{ gap: 10 }}>
        {shown.map((u) => (
          <Card key={u.id} style={{ gap: 10 }}>
            <Row><Avatar name={u.displayName} url={u.photoURL} /><View style={{ flex: 1 }}><ThemedText style={{ fontWeight: 700 }}>{u.displayName}</ThemedText><ThemedText type="small" themeColor="textSecondary">{u.email}</ThemedText></View>{u.status === 'suspended' ? <Status value="suspended" /> : null}</Row>
            {u.id === uid ? <ThemedText type="small" themeColor="textSecondary">This is you ({u.role}).</ThemedText> : (
              <Row style={{ flexWrap: 'wrap' }}>
                {(['member', 'librarian', 'admin'] as const).map((r) => <Chip key={r} title={r} selected={u.role === r} onPress={() => u.role !== r && change(u, { role: r }, `Make this person a ${r}?`)} />)}
                {u.status === 'active' ? <Button kind="danger" title="Suspend" onPress={() => change(u, { status: 'suspended' }, 'They will be signed out and cannot use Cherry.')} /> : <Button kind="secondary" title="Reactivate" onPress={() => change(u, { status: 'active' }, 'Let this person use Cherry again?')} />}
              </Row>
            )}
          </Card>
        ))}
      </View>
      {users.data.length >= size ? <Button kind="secondary" title="Show more" style={{ marginTop: 12 }} onPress={() => setSize(size + 50)} /> : null}
    </Screen>
  );
}
