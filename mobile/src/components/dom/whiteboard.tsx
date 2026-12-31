'use dom';
import type { DOMProps } from 'expo/dom';
import { Canvas, Circle, IText, PencilBrush, Rect, util, type FabricObject } from 'fabric';
import { useEffect, useRef, useState } from 'react';
import { barStyle, COLORS, Swatches, Tool } from './canvas-tools';

const WIDTH = 900, HEIGHT = 600; // everyone draws on the same virtual sheet; it is only zoomed to fit
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
type Props = {
  /** What is in Firestore now: shape ID -> Fabric JSON. */
  shapes: Record<string, string>;
  onSave: (id: string, json: string) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
  dom?: DOMProps;
};

/**
 * Shared board. Each shape is saved on its own, so two people who draw at the
 * same moment never overwrite each other. If both move the SAME shape, the
 * last change wins.
 */
export default function Whiteboard({ shapes, onSave, onRemove }: Props) {
  const element = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<Canvas>(null);
  const objects = useRef(new Map<string, FabricObject>());
  const known = useRef(new Map<string, string>()); // last JSON sent or received for each shape
  const pending = useRef(new Set<string>()); // saved here, not yet seen in `shapes`
  const actions = useRef({ onSave, onRemove });
  const [drawing, setDrawing] = useState(true);
  const [color, setColor] = useState(COLORS[0]);
  useEffect(() => { actions.current = { onSave, onRemove }; });

  const save = (id: string, object: FabricObject) => {
    const json = JSON.stringify(object.toObject());
    if (json.length > 60000 || known.current.get(id) === json) return;
    if (!known.current.has(id)) pending.current.add(id);
    known.current.set(id, json);
    actions.current.onSave(id, json);
  };
  const adopt = (id: string, object: FabricObject) => {
    objects.current.set(id, object);
    object.on('modified', () => save(id, object));
  };

  useEffect(() => {
    if (!element.current || !wrap.current) return;
    const c = new Canvas(element.current, { selection: false, backgroundColor: '#ffffff' });
    canvas.current = c;
    const box = wrap.current;
    const fit = () => { const zoom = Math.min(1, box.clientWidth / WIDTH); c.setZoom(zoom); c.setDimensions({ width: WIDTH * zoom, height: HEIGHT * zoom }); };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    c.on('path:created', ({ path }) => { const id = newId(); adopt(id, path); save(id, path); });
    const objectMap = objects.current, knownMap = known.current;
    return () => { observer.disconnect(); canvas.current = null; objectMap.clear(); knownMap.clear(); c.dispose(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    c.isDrawingMode = drawing;
    const brush = new PencilBrush(c);
    brush.color = color; brush.width = 4;
    c.freeDrawingBrush = brush;
  }, [drawing, color]);

  // Bring in what other people changed.
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    for (const [id, object] of objects.current) {
      if (!(id in shapes) && known.current.get(id) !== undefined && !pending.current.has(id)) { c.remove(object); objects.current.delete(id); known.current.delete(id); }
    }
    for (const [id, json] of Object.entries(shapes)) {
      pending.current.delete(id);
      if (known.current.get(id) === json) continue;
      if (objects.current.get(id) && c.getActiveObject() === objects.current.get(id)) continue; // being edited here
      known.current.set(id, json);
      util.enlivenObjects<FabricObject>([JSON.parse(json)]).then(([object]) => {
        if (canvas.current !== c || known.current.get(id) !== json) return; // an even newer version arrived
        const old = objects.current.get(id);
        if (old) c.remove(old);
        adopt(id, object);
        c.add(object); c.requestRenderAll();
      }).catch(() => {});
    }
    c.requestRenderAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shapes]);

  const add = (kind: 'rect' | 'circle' | 'text') => {
    const c = canvas.current;
    if (!c) return;
    setDrawing(false);
    const base = { left: 200 + Math.random() * 400, top: 150 + Math.random() * 250 };
    const line = { ...base, fill: 'transparent', stroke: color, strokeWidth: 3 };
    const shape = kind === 'rect' ? new Rect({ ...line, width: 160, height: 90 }) : kind === 'circle' ? new Circle({ ...line, radius: 50 }) : new IText('Double-tap to edit', { ...base, fill: color, fontSize: 26, fontFamily: 'sans-serif' });
    const id = newId();
    adopt(id, shape); c.add(shape); c.setActiveObject(shape); c.requestRenderAll(); save(id, shape);
  };
  const removeSelected = () => {
    const c = canvas.current;
    const target = c?.getActiveObject();
    if (!c || !target) return;
    for (const [id, object] of objects.current) if (object === target) { objects.current.delete(id); known.current.delete(id); actions.current.onRemove(id); }
    c.remove(target); c.discardActiveObject(); c.requestRenderAll();
  };
  return (
    <div style={{ fontFamily: 'system-ui', color: '#2A1519' }}>
      <style>{'body{margin:0}'}</style>
      <div style={barStyle}>
        <Tool label="✏️ Draw" on={drawing} onClick={() => setDrawing(true)} /><Tool label="☝ Move" on={!drawing} onClick={() => setDrawing(false)} />
        <Tool label="▭ Box" onClick={() => add('rect')} /><Tool label="◯ Circle" onClick={() => add('circle')} /><Tool label="T Text" onClick={() => add('text')} />
        <Tool label="🗑 Delete selected" onClick={removeSelected} /><Swatches value={color} onChange={setColor} />
      </div>
      <div ref={wrap} style={{ maxWidth: WIDTH, border: '1px solid #E9D6DA', borderRadius: 12, overflow: 'hidden', touchAction: 'none' }}><canvas ref={element} /></div>
    </div>
  );
}
