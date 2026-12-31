import { env } from '../config/env.js';
import { ApiError, notConfigured } from '../middleware/errors.js';

async function google(url, options = {}) {
  if (!env.googleKey) throw notConfigured('Google Maps');
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(8000) });
  const data = await res.json();
  if (!res.ok) {
    console.error('Google API error:', data.error?.message);
    throw new ApiError(502, 'Google Maps did not answer. Please type the place name instead.');
  }
  return data;
}

export async function searchPlaces(q) {
  const data = await google('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST', body: JSON.stringify({ textQuery: q, pageSize: 6 }),
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': env.googleKey, 'X-Goog-FieldMask': 'places.displayName,places.formattedAddress,places.location' },
  });
  return (data.places ?? []).map((p) => ({ name: `${p.displayName.text}, ${p.formattedAddress}`.slice(0, 200), lat: p.location.latitude, lng: p.location.longitude }));
}

export async function reverseGeocode(lat, lng) {
  const data = await google(`https://geocode.googleapis.com/v4/geocode/location/${lat},${lng}`, {
    headers: { 'X-Goog-Api-Key': env.googleKey, 'X-Goog-FieldMask': 'results.formattedAddress' },
  });
  return { name: (data.results?.[0]?.formattedAddress ?? 'Chosen point on the map').slice(0, 200), lat, lng };
}
