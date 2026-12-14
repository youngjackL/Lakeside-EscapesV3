import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LAKE_CENTER, ZONE_CENTERS, inBounds } from '../lib/geo';

/** Small map for hosts: tap where the stay is. Starts at the chosen area; the pin can be dragged too. */
export default function LocationPicker({ zone, value, onChange }: {
  zone: string; value: { lat: number; lng: number } | null; onChange: (v: { lat: number; lng: number }) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const pin = useRef<L.Marker | null>(null);
  const cb = useRef(onChange); cb.current = onChange;

  useEffect(() => {
    if (!box.current) return;
    const c = value || ZONE_CENTERS[zone] || LAKE_CENTER;
    const m = L.map(box.current, { scrollWheelZoom: false }).setView([c.lat, c.lng], 13);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; OpenStreetMap contributors' }).addTo(m);
    const place = (lat: number, lng: number) => {
      if (!inBounds(lat, lng)) return;
      const at = { lat: +lat.toFixed(5), lng: +lng.toFixed(5) };
      if (pin.current) pin.current.setLatLng([at.lat, at.lng]);
      else {
        pin.current = L.marker([at.lat, at.lng], { draggable: true }).addTo(m);
        pin.current.on('dragend', () => { const p = pin.current!.getLatLng(); place(p.lat, p.lng); });
      }
      cb.current(at);
    };
    if (value) place(value.lat, value.lng);
    m.on('click', (e) => place(e.latlng.lat, e.latlng.lng));
    map.current = m;
    return () => { m.remove(); map.current = null; pin.current = null; };
  }, []);

  // Moving the "area" dropdown re-centres the map (without moving a pin the host already placed)
  useEffect(() => { const c = ZONE_CENTERS[zone]; if (c && !pin.current) map.current?.setView([c.lat, c.lng], 13); }, [zone]);

  return (
    <div className="relative isolate">
      <div ref={box} className="h-56 w-full rounded-xl overflow-hidden border border-stone-300" role="application" aria-label="Tap the map to place your stay" />
      <p className="text-xs text-stone-500 mt-1">{value ? 'Pin placed. Drag it or tap elsewhere to adjust.' : 'Tap the map where your stay is. If you skip this, we place it in your chosen area.'}</p>
    </div>
  );
}
