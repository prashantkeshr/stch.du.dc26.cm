// A colour wheel: hue round it, strength outward, and a brightness slider.
import { useState } from 'react';
import { wheelColor } from '../model/color';

export function ColorWheel({ value, onPick }: { value: string; onPick: (color: string) => void }) {
  const [light, setLight] = useState(100);
  const [spot, setSpot] = useState({ x: 0, y: 0 });
  const pick = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId);
    else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const r = e.currentTarget.getBoundingClientRect();
    let x = ((e.clientX - r.left) / r.width) * 2 - 1, y = ((e.clientY - r.top) / r.height) * 2 - 1;
    const far = Math.hypot(x, y);
    if (far > 1) { x /= far; y /= far; }
    setSpot({ x, y });
    onPick(wheelColor(x, y, light / 100));
  };
  return (
    <details className="wheel">
      <summary>Colour wheel</summary>
      <div className="wheel-disc" role="img" aria-label="Colour wheel" onPointerDown={pick} onPointerMove={pick}>
        <span style={{ left: `${(spot.x + 1) * 50}%`, top: `${(spot.y + 1) * 50}%`, background: value }} />
      </div>
      <input type="range" aria-label="Brightness" min={0} max={100} value={light} onChange={(e) => { setLight(Number(e.target.value)); onPick(wheelColor(spot.x, spot.y, Number(e.target.value) / 100)); }} />
    </details>
  );
}
