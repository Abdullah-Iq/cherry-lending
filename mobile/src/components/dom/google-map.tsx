'use dom';
import type { DOMProps } from 'expo/dom';
import { useEffect, useRef, useState } from 'react';

// Only the parts of the Google Maps API that are used here.
type LatLng = { lat: number; lng: number };
type GMap = { setCenter: (p: LatLng) => void; addListener: (e: string, f: (e: { latLng: { lat: () => number; lng: () => number } }) => void) => void };
type GMarker = { position: LatLng };
type Google = { maps: { Map: new (el: HTMLElement, o: object) => GMap; marker: { AdvancedMarkerElement: new (o: object) => GMarker } } };
declare global { interface Window { google?: Google; cherryMapReady?: () => void; gm_authFailure?: () => void } }

let loader: Promise<void> | undefined;
function loadMaps(key: string) {
  return (loader ??= new Promise<void>((resolve, reject) => {
    window.cherryMapReady = () => resolve();
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&loading=async&libraries=marker&callback=cherryMapReady`;
    script.async = true;
    script.onerror = () => { loader = undefined; reject(new Error('load')); };
    document.head.append(script);
  }));
}

/** Google map with one marker. With `onPick`, a tap chooses a new point. */
export default function GoogleMap({ apiKey, lat, lng, height, onPick }: { apiKey: string; lat: number; lng: number; height: number; onPick?: (lat: number, lng: number) => Promise<void>; dom?: DOMProps }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<{ map: GMap; marker: GMarker }>(null);
  const pick = useRef(onPick);
  const [failed, setFailed] = useState(false);
  useEffect(() => { pick.current = onPick; });
  useEffect(() => {
    let active = true;
    window.gm_authFailure = () => setFailed(true);
    loadMaps(apiKey).then(() => {
      if (!active || !box.current || !window.google) return;
      const { maps } = window.google;
      if (!map.current) {
        const m = new maps.Map(box.current, { center: { lat, lng }, zoom: 15, mapId: 'DEMO_MAP_ID', streetViewControl: false, mapTypeControl: false });
        m.addListener('click', (e) => { pick.current?.(e.latLng.lat(), e.latLng.lng()); });
        map.current = { map: m, marker: new maps.marker.AdvancedMarkerElement({ map: m, position: { lat, lng } }) };
      }
      map.current.map.setCenter({ lat, lng }); map.current.marker.position = { lat, lng };
    }).catch(() => active && setFailed(true));
    return () => { active = false; };
  }, [apiKey, lat, lng]);
  if (failed) return <p style={{ fontFamily: 'system-ui' }}>The map could not be loaded.</p>;
  return <div ref={box} role="application" aria-label="Map" style={{ width: '100%', height, borderRadius: 12 }} />;
}
