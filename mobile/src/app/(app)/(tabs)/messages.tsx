import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { Avatar, Badge, Card, Empty, Field, Loading, Screen } from '@/components/ui';
import { useAuth } from '@/context/auth-context';
import { useLibrary } from '@/context/library-context';
import { ago } from '@/lib/format';

export default function Messages() {
  const { uid } = useAuth();
  const { conversations, conversationsLoading } = useLibrary();
  const router = useRouter();
  const [filter, setFilter] = useState('');
  const list = conversations.map((c) => ({ ...c, name: c.names[c.participants.find((p) => p !== uid) ?? ''] ?? 'Reader' })).filter((c) => c.name.toLowerCase().includes(filter.trim().toLowerCase()));
  return (
    <Screen top>
      <ThemedText type="subtitle" style={{ marginBottom: 12 }}>Messages</ThemedText>
      {conversations.length > 3 ? <Field label="Find a person" value={filter} onChangeText={setFilter} /> : null}
      {conversationsLoading ? <Loading /> : null}
      {!conversationsLoading && !list.length ? <Empty icon="chatbubbles-outline" title="No conversations" text="Open a book and tap “Message owner” to start one." /> : null}
      <View style={{ gap: 10 }}>
        {list.map((c) => (
          <Card key={c.id} onPress={() => router.push(`/chat/${c.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Avatar name={c.name} />
            <View style={{ flex: 1 }}>
              <ThemedText style={{ fontWeight: 700 }} numberOfLines={1}>{c.name}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>{c.lastMessage ? `${c.lastMessage.senderId === uid ? 'You: ' : ''}${c.lastMessage.text}` : 'Say hello 👋'}</ThemedText>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 4 }}>
              <ThemedText type="small" themeColor="textSecondary">{ago(c.updatedAt)}</ThemedText>
              {c.unread[uid] ? <Badge count={c.unread[uid]} /> : null}
            </View>
          </Card>
        ))}
      </View>
    </Screen>
  );
}
