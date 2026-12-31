import * as Location from 'expo-location';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { GoogleMap } from './heavy';
import { ThemedText } from './themed-text';
import { Button, Card, Field, Row } from './ui';
import { useToast } from '@/context/toast-context';
import { api } from '@/lib/api';
import type { Place } from '@/lib/types';

const KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY ?? '';

export function PlaceMap({ place, onPick }: { place: Place; onPick?: (lat: number, lng: number) => Promise<void> }) {
  if (!KEY || place.lat === null || place.lng === null) return null;
  return <GoogleMap apiKey={KEY} lat={place.lat} lng={place.lng} height={240} onPick={onPick} dom={{ style: { height: 240 }, scrollEnabled: false }} />;
}
export const openDirections = (p: Place) =>
  Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(p.lat !== null ? `${p.lat},${p.lng}` : p.name)}`);

/** Meetup place: search (Places API), current location and map taps (Geocoding API), or just typed text. */
export function PlaceField({ value, onChange }: { value: Place; onChange: (p: Place) => void }) {
  const toast = useToast();
  const [found, setFound] = useState<Place[]>([]);
  const [busy, setBusy] = useState(false);
  const run = async (task: () => Promise<void>) => { setBusy(true); try { await task(); } catch (e) { toast.fail(e); } finally { setBusy(false); } };
  const search = () => run(async () => {
    const { places } = await api.get<{ places: Place[] }>('/places/search', { q: value.name });
    setFound(places);
    if (!places.length) toast.show('No places found.');
  });
  const pick = async (lat: number, lng: number) => run(async () => onChange((await api.get<{ place: Place }>('/places/reverse', { lat, lng })).place));
  const here = () => run(async () => {
    const { granted } = await Location.requestForegroundPermissionsAsync();
    if (!granted) throw new Error('Location permission was not given.');
    const { coords } = await Location.getCurrentPositionAsync({});
    onChange((await api.get<{ place: Place }>('/places/reverse', { lat: coords.latitude, lng: coords.longitude })).place);
  });
  return (
    <View style={{ gap: 8, marginBottom: 16 }}>
      <Field label="Where will you meet?" value={value.name} onChangeText={(name) => onChange({ name, lat: null, lng: null })} placeholder="A public place, such as the university library" />
      <Row style={{ flexWrap: 'wrap', marginTop: -12 }}>
        <Button kind="secondary" icon="search" title="Find on Google Maps" onPress={search} busy={busy} disabled={value.name.trim().length < 2} />
        <Button kind="secondary" icon="locate" title="My location" onPress={here} disabled={busy} />
      </Row>
      {found.map((p) => <Card key={`${p.lat},${p.lng}`} onPress={() => { onChange(p); setFound([]); }}><ThemedText type="small">{p.name}</ThemedText></Card>)}
      <PlaceMap place={value} onPick={pick} />
    </View>
  );
}
