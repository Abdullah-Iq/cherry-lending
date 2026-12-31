'use dom';
import type { DOMProps } from 'expo/dom';
import { Canvas, Circle, FabricImage, IText, PencilBrush, Rect } from 'fabric';
import { useEffect, useRef, useState } from 'react';
import { barStyle, COLORS, Swatches, Tool } from './canvas-tools';

/** Fabric.js photo editor: draw, circle damage on a book, add text. Returns a JPEG data URL. */
export default function PhotoEditor({ source, onDone, onCancel }: { source: string; onDone: (dataUrl: string) => Promise<void>; onCancel: () => Promise<void>; dom?: DOMProps }) {
  const element = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<Canvas>(null);
  const [drawing, setDrawing] = useState(false);
  const [color, setColor] = useState(COLORS[0]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!element.current || !wrap.current) return;
    const c = new Canvas(element.current, { selection: false });
    canvas.current = c;
    let active = true;
    const box = wrap.current;
    FabricImage.fromURL(source).then((image) => {
      if (!active) return;
      const scale = Math.min(box.clientWidth / image.width, (window.innerHeight * 0.65) / image.height, 1);
      image.set({ originX: 'left', originY: 'top', left: 0, top: 0, scaleX: scale, scaleY: scale });
      c.setDimensions({ width: image.width * scale, height: image.height * scale });
      c.backgroundImage = image;
      c.requestRenderAll();
    }).catch(() => active && setFailed(true));
    return () => { active = false; canvas.current = null; c.dispose(); };
  }, [source]);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    c.isDrawingMode = drawing;
    const brush = new PencilBrush(c);
    brush.color = color; brush.width = 5;
    c.freeDrawingBrush = brush;
  }, [drawing, color]);

  const add = (kind: 'rect' | 'circle' | 'text') => {
    const c = canvas.current;
    if (!c) return;
    setDrawing(false);
    const base = { left: c.width / 2, top: c.height / 2, originX: 'center' as const, originY: 'center' as const };
    const line = { ...base, fill: 'transparent', stroke: color, strokeWidth: 4 };
    const shape = kind === 'rect' ? new Rect({ ...line, width: 120, height: 80 }) : kind === 'circle' ? new Circle({ ...line, radius: 45 }) : new IText('Text', { ...base, fill: color, fontSize: 30, fontFamily: 'sans-serif' });
    c.add(shape); c.setActiveObject(shape); c.requestRenderAll();
  };
  const undo = () => { const c = canvas.current; const last = c?.getObjects().at(-1); if (c && last) { c.remove(last); c.discardActiveObject(); c.requestRenderAll(); } };
  const done = () => {
    const c = canvas.current;
    if (!c) return;
    c.discardActiveObject(); c.renderAll();
    onDone(c.toDataURL({ format: 'jpeg', quality: 0.85, multiplier: Math.min(3, 1400 / c.width) }));
  };
  return (
    <div style={{ background: '#fff', color: '#2A1519', padding: 12, borderRadius: 12, fontFamily: 'system-ui' }}>
      <div style={barStyle}>
        <Tool label="✏️ Draw" on={drawing} onClick={() => setDrawing(!drawing)} /><Tool label="▭ Box" onClick={() => add('rect')} /><Tool label="◯ Circle" onClick={() => add('circle')} />
        <Tool label="T Text" onClick={() => add('text')} /><Tool label="↶ Undo" onClick={undo} /><Swatches value={color} onChange={setColor} />
      </div>
      {failed ? <p>This picture could not be opened.</p> : null}
      <div ref={wrap} style={{ display: 'flex', justifyContent: 'center', overflow: 'hidden' }}><canvas ref={element} /></div>
      <div style={{ ...barStyle, marginTop: 10, justifyContent: 'flex-end' }}><Tool label="Cancel" onClick={() => { onCancel(); }} /><Tool label="Use picture" on onClick={done} /></div>
    </div>
  );
}
