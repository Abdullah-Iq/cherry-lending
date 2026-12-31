import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { BookCard, Grid } from '@/components/book-card';
import { SelectField } from '@/components/select-field';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Chip, Empty, Field, Loading, Row, Screen } from '@/components/ui';
import { useLibrary } from '@/context/library-context';
import { api } from '@/lib/api';
import { errorText } from '@/lib/format';
import type { SearchMode, SearchResponse, SearchResult } from '@/lib/types';

const MODES: [SearchMode, string, string][] = [
  ['hybrid', 'Best match', 'Combines the three methods below and ranks the books they agree on first.'],
  ['keyword', 'Exact words', 'Finds the exact words you typed.'],
  ['fuzzy', 'Typo-friendly', 'Finds titles and authors even when they are misspelled.'],
  ['semantic', 'By meaning', 'Finds books about your topic, even if they use other words.'],
];
const SORTS = [{ value: 'relevance', label: 'Most relevant' }, { value: 'newest', label: 'Newest' }, { value: 'deposit_asc', label: 'Deposit: low to high' }, { value: 'deposit_desc', label: 'Deposit: high to low' }];
const start = { q: '', mode: 'hybrid' as SearchMode, categories: [] as string[], minDeposit: '', maxDeposit: '', available: false, sort: 'relevance', page: 1 };
const LABELS = { keyword: 'Exact', fuzzy: 'Typo', semantic: 'Meaning' } as const;

function Why({ result }: { result: SearchResult }) {
  const parts = (Object.keys(LABELS) as (keyof typeof LABELS)[]).flatMap((m) => (result.matches[m] ? [`${LABELS[m]} #${result.matches[m].rank}`] : []));
  return parts.length ? <ThemedText type="small" themeColor="textSecondary">Found by: {parts.join(' · ')}</ThemedText> : null;
}

export default function Search() {
  const { categories } = useLibrary();
  const [params, setParams] = useState(start);
  const [data, setData] = useState<SearchResponse | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const latest = useRef(0);
  // Every change except "next page" starts again at page 1.
  const set = (change: Partial<typeof start>) => setParams((p) => ({ ...p, page: 1, ...change }));

  useEffect(() => {
    const id = ++latest.current; // a slow, older answer must not replace a newer one
    const timer = setTimeout(async () => {
      setLoading(true); setError('');
      try {
        const next = await api.get<SearchResponse>('/search', { ...params, categories: params.categories.join(',') });
        if (id === latest.current) setData(next);
      } catch (e) { if (id === latest.current) { setError(errorText(e)); setData(null); } }
      finally { if (id === latest.current) setLoading(false); }
    }, 350);
    return () => clearTimeout(timer);
  }, [params, attempt]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <Screen top>
      <Field label="Search books" value={params.q} onChangeText={(q) => set({ q })} placeholder="Title, author or a topic, like “staying focused”" maxLength={200} autoCorrect={false} returnKeyType="search" />
      <Row style={{ flexWrap: 'wrap' }}>
        {MODES.map(([mode, title]) => <Chip key={mode} title={title} selected={params.mode === mode} onPress={() => set({ mode })} />)}
        <Button kind="secondary" icon="options-outline" title={filters ? 'Hide filters' : 'Filters'} onPress={() => setFilters(!filters)} />
      </Row>
      <ThemedText type="small" themeColor="textSecondary" style={{ marginVertical: 8 }}>{MODES.find(([m]) => m === params.mode)?.[2]}</ThemedText>
      {filters ? (
        <Card style={{ marginBottom: 12, zIndex: 10 }}>
          <SelectField multi label="Categories" placeholder="All categories" options={categories.filter((x) => x.active).map((x) => ({ value: x.id, label: x.name }))} value={params.categories} onChange={(v) => set({ categories: v })} />
          <SelectField label="Sort by" options={SORTS} value={[params.sort]} onChange={([sort]) => set({ sort })} />
          <Row style={{ alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}><Field label="Min deposit (Rs)" keyboardType="number-pad" value={params.minDeposit} onChangeText={(v) => set({ minDeposit: v.replace(/\D/g, '').slice(0, 5) })} /></View>
            <View style={{ flex: 1 }}><Field label="Max deposit (Rs)" keyboardType="number-pad" value={params.maxDeposit} onChangeText={(v) => set({ maxDeposit: v.replace(/\D/g, '').slice(0, 5) })} /></View>
          </Row>
          <Row><Chip title="Available now" selected={params.available} onPress={() => set({ available: !params.available })} /><Button kind="secondary" title="Clear filters" onPress={() => set({ ...start, q: params.q, mode: params.mode })} /></Row>
        </Card>
      ) : null}
      {data?.warnings.map((w) => <ThemedText key={w} type="small" themeColor="danger">{w}</ThemedText>)}
      {error ? <Empty icon="cloud-offline-outline" title="Search did not work" text={error}><Button title="Try again" onPress={() => setAttempt(attempt + 1)} /></Empty> : null}
      {loading && !data ? <Loading /> : null}
      {data ? <ThemedText type="small" themeColor="textSecondary" style={{ marginBottom: 6 }}>{loading ? 'Searching…' : `${data.total} ${data.total === 1 ? 'book' : 'books'}`}</ThemedText> : null}
      {data && !data.total && !loading ? <Empty icon="search-outline" title="No matching books" text="Try fewer words, another topic, or clear the filters." /> : null}
      {data?.total ? <Grid>{data.results.map((r) => <BookCard key={r.id} book={{ ...r.book, id: r.id }} footer={<Why result={r} />} />)}</Grid> : null}
      {pages > 1 ? (
        <Row style={{ justifyContent: 'center', marginTop: 16 }}>
          <Button kind="secondary" title="Previous" disabled={params.page <= 1} onPress={() => setParams((p) => ({ ...p, page: p.page - 1 }))} />
          <ThemedText>{params.page} / {pages}</ThemedText>
          <Button kind="secondary" title="Next" disabled={params.page >= pages} onPress={() => setParams((p) => ({ ...p, page: p.page + 1 }))} />
        </Row>
      ) : null}
    </Screen>
  );
}
