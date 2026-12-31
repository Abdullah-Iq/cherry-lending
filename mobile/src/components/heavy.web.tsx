import { lazy, Suspense, type ComponentType } from 'react';
import { Loading } from './ui';

function onDemand<P extends object>(load: () => Promise<{ default: ComponentType<P> }>) {
  const Part = lazy(load) as unknown as ComponentType<P>;
  return function OnDemand(props: P) { return <Suspense fallback={<Loading />}><Part {...props} /></Suspense>; };
}
export const GoogleMap = onDemand(() => import('./dom/google-map'));
export const PhotoEditor = onDemand(() => import('./dom/photo-editor'));
export const RichEditor = onDemand(() => import('./dom/rich-editor'));
export const Whiteboard = onDemand(() => import('./dom/whiteboard'));
export { default as RichText } from './dom/rich-text';
