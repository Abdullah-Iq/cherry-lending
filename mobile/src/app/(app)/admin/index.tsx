import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, IconButton, Loading, Row, Screen, type IconName } from '@/components/ui';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/context/toast-context';
import { api } from '@/lib/api';

type Stats = { users: number; books: number; activeLoans: number; openReports: number; returned: number; refundsWaiting: number };
export default function Admin() {
  const { isAdmin } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const [stats, setStats] = useState<Stats | null>(null);
  const load = useCallback(() => { api.get<Stats>('/admin/stats').then(setStats).catch(toast.fail); }, [toast]);
  useFocusEffect(load);
  const tiles: [string, number][] = stats ? [['Users', stats.users], ['Books', stats.books], ['Books on loan', stats.activeLoans], ['Finished loans', stats.returned], ['Open reports', stats.openReports]] : [];
  const links: [string, IconName, Href, boolean][] = [
    ['Reports', 'flag-outline', '/admin/reports', true], ['Categories', 'pricetags-outline', '/admin/categories', true], ['Activity', 'time-outline', '/admin/activity', true],
    ['Users', 'people-outline', '/admin/users', isAdmin], ['Announcements', 'megaphone-outline', '/admin/announcements', isAdmin], [`Waiting refunds (${stats?.refundsWaiting ?? 0})`, 'card-outline', '/admin/refunds', isAdmin],
  ];
  return (
    <Screen>
      <Row style={{ justifyContent: 'flex-end' }}><IconButton icon="refresh" label="Refresh" onPress={load} /></Row>
      {stats ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{tiles.map(([k, v]) => <Card key={k} style={{ flexGrow: 1, minWidth: 130 }}><ThemedText style={{ fontSize: 30, lineHeight: 38, fontWeight: 700 }}>{v}</ThemedText><ThemedText type="small" themeColor="textSecondary">{k}</ThemedText></Card>)}</View> : <Loading />}
      <View style={{ gap: 10, marginTop: 20 }}>{links.filter((l) => l[3]).map(([title, icon, href]) => <Button key={icon} kind="secondary" title={title} icon={icon} onPress={() => router.push(href)} />)}</View>
    </Screen>
  );
}
