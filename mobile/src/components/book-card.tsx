import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { ThemedText } from './themed-text';
import { Card, Status } from './ui';
import { useTheme } from '@/hooks/use-theme';
import { money } from '@/lib/format';
import type { Book } from '@/lib/types';

export function Cover({ title, url, width = 72 }: { title: string; url: string | null; width?: number }) {
  const c = useTheme();
  const shape = { width, height: width * 1.5, borderRadius: 8 };
  // The title stays underneath, so a slow or broken picture never leaves an empty box.
  return (
    <View style={[shape, styles.blank, { backgroundColor: c.primary, overflow: 'hidden' }]}>
      <ThemedText numberOfLines={4} style={{ color: c.onPrimary, fontSize: width / 6, lineHeight: width / 4.8, fontWeight: 700 }}>{title}</ThemedText>
      {url ? <Image source={url} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" accessibilityLabel={`Cover of ${title}`} /> : null}
    </View>
  );
}

export function BookCard({ book, footer }: { book: Book; footer?: ReactNode }) {
  const router = useRouter();
  return (
    <Card style={styles.card} onPress={() => router.push(`/book/${book.id}`)}>
      <Cover title={book.title} url={book.coverUrl} />
      <View style={styles.info}>
        <ThemedText numberOfLines={2} style={styles.title}>{book.title}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>{book.author}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>{book.categoryName} · {book.city}</ThemedText>
        <ThemedText type="smallBold">{book.feePerWeek ? `${money(book.feePerWeek)} / week` : 'Free to borrow'}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">{book.deposit ? `Deposit ${money(book.deposit)}` : 'No deposit'}</ThemedText>
        <Status value={book.status} />
        {footer}
      </View>
    </Card>
  );
}

/** One column on phones, two or three on wide screens. */
export function Grid({ children }: { children: ReactNode[] }) {
  const { width } = useWindowDimensions();
  const columns = width >= 1100 ? 3 : width >= 700 ? 2 : 1;
  return <View style={styles.grid}>{children.map((child, i) => <View key={i} style={{ width: `${100 / columns}%`, padding: 6 }}>{child}</View>)}</View>;
}
const styles = StyleSheet.create({
  card: { flexDirection: 'row', gap: 14, flexGrow: 1 },
  info: { flex: 1, gap: 2 },
  title: { fontSize: 17, lineHeight: 22, fontWeight: 700 },
  blank: { padding: 8, justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
});
