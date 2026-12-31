import { onSnapshot, type DocumentReference, type Query } from 'firebase/firestore';
import { useEffect, useState } from 'react';

type State<T> = { data: T; loading: boolean; error: boolean };

/**
 * Real-time list. `key` names what is being listened to: when it changes, or
 * when the screen closes, the old listener is removed.
 */
export function useLiveList<T>(key: string | null, build: () => Query): State<T[]> {
  const [state, setState] = useState<State<T[]> & { key: string | null }>({ data: [], loading: true, error: false, key: null });
  useEffect(() => {
    if (!key) return;
    return onSnapshot(build(),
      (snap) => setState({ key, loading: false, error: false, data: snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }) as T) }),
      (error) => { console.warn(`Listener "${key}" stopped:`, error.message); setState({ key, data: [], loading: false, error: true }); });
    // `build` is a new function on every render; `key` says when it really changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state.key === key ? state : { data: [], loading: key !== null, error: false };
}

/** Real-time single document. `null` means that it does not exist or cannot be read. */
export function useLiveDoc<T>(key: string | null, build: () => DocumentReference): State<T | null> {
  const [state, setState] = useState<State<T | null> & { key: string | null }>({ data: null, loading: true, error: false, key: null });
  useEffect(() => {
    if (!key) return;
    return onSnapshot(build(),
      (snap) => setState({ key, loading: false, error: false, data: snap.exists() ? ({ id: snap.id, ...snap.data({ serverTimestamps: 'estimate' }) } as T) : null }),
      (error) => { console.warn(`Listener "${key}" stopped:`, error.message); setState({ key, data: null, loading: false, error: true }); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state.key === key ? state : { data: null, loading: key !== null, error: false };
}
