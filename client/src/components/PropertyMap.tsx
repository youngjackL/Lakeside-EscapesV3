import { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Star, X } from 'lucide-react';
import { LAKE_CENTER, locate } from '../lib/geo';

/**
 * Real map of Naivasha (OpenStreetMap) with a price pill for every stay.
 * Selecting a pin shows a small card in the bottom-left corner: it never covers the pins you are looking at,
 * and it can be closed. Loaded lazily, so the map code is not part of the first page load.
 */
type Props = {
  properties: any[];
  selectedPropertyId: string | null;
  onSelectProperty: (id: string | null) => void;
  onOpenDetail: (p: any) => void;
  format: (kes: number) => string;
  primaryBg: string;
  seasonNote?: (p: any) => string | null;
};

const pill = (label: string, selected: boolean, primaryBg: string) =>
  L.divIcon({
    className: 'le-pin',
    iconSize: [0, 0],
    html: `<span class="le-pill ${selected ? `le-pill-on ${primaryBg}` : ''}">${label}</span>`
  });

export default function PropertyMap({ properties, selectedPropertyId, onSelectProperty, onOpenDetail, format, primaryBg, seasonNote }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const markers = useRef(new Map<string, L.Marker>());
  const select = useRef(onSelectProperty);
  select.current = onSelectProperty;

  const spots = useMemo(() => properties.map((p) => ({ p, at: locate(p) })), [properties]);
  const selected = selectedPropertyId ? properties.find((p) => p.id === selectedPropertyId) || null : null;

  // Create the map once
  useEffect(() => {
    if (!box.current) return;
    const m = L.map(box.current, { zoomControl: true, scrollWheelZoom: false, attributionControl: true })
      .setView([LAKE_CENTER.lat, LAKE_CENTER.lng], 11);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
    }).addTo(m);
    m.on('click', () => select.current(null));
    // Wheel zoom only after the map has been clicked, so scrolling the page never gets stuck on the map
    m.on('focus', () => m.scrollWheelZoom.enable());
    m.on('blur', () => m.scrollWheelZoom.disable());
    map.current = m;
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(box.current);
    return () => { ro.disconnect(); m.remove(); map.current = null; markers.current.clear(); };
  }, []);

  // Pins follow the (filtered) list
  useEffect(() => {
    const m = map.current; if (!m) return;
    markers.current.forEach((mk) => mk.remove());
    markers.current.clear();
    for (const { p, at } of spots) {
      const mk = L.marker([at.lat, at.lng], {
        icon: pill(format(p.priceKES), false, primaryBg),
        title: `${p.title}, ${format(p.priceKES)} per night`,
        alt: `${p.title}, ${format(p.priceKES)} per night`,
        keyboard: true, riseOnHover: true
      }).addTo(m);
      mk.on('click', (e) => { L.DomEvent.stopPropagation(e); select.current(p.id); });
      markers.current.set(p.id, mk);
    }
    if (spots.length) m.fitBounds(L.latLngBounds(spots.map((s) => [s.at.lat, s.at.lng] as [number, number])), { padding: [48, 48], maxZoom: 13 });
  }, [spots, format, primaryBg]);

  // Highlight the selected pin
  useEffect(() => {
    markers.current.forEach((mk, id) => {
      const p = properties.find((x) => x.id === id); if (!p) return;
      const on = id === selectedPropertyId;
      mk.setIcon(pill(format(p.priceKES), on, primaryBg));
      mk.setZIndexOffset(on ? 1000 : 0);
    });
    const m = map.current;
    if (m && selectedPropertyId) {
      const at = spots.find((s) => s.p.id === selectedPropertyId)?.at;
      if (at && !m.getBounds().pad(-0.12).contains([at.lat, at.lng])) m.panTo([at.lat, at.lng]);
    }
  }, [selectedPropertyId, properties, spots, format, primaryBg]);

  const note = selected && seasonNote ? seasonNote(selected) : null;

  return (
    <div className="relative isolate w-full h-[calc(100vh-260px)] min-h-[420px] max-h-[760px] lg:h-[calc(100vh-220px)] rounded-3xl overflow-hidden border border-stone-200 bg-[#e8efe9]">
      <div ref={box} className="absolute inset-0" role="application" aria-label="Map of Naivasha stays" />

      {selected && (
        <div className="absolute bottom-3 left-3 z-[500] w-[min(19rem,calc(100%-1.5rem))] bg-white rounded-2xl shadow-lg border border-stone-200 overflow-hidden">
          <div className="flex">
            <img src={selected.images?.[0]} alt="" className="w-20 h-20 object-cover shrink-0" />
            <div className="p-2.5 pr-8 min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[11px] text-stone-500">
                <span className="truncate">{selected.zone}</span>
                <span className="flex items-center gap-0.5 font-semibold text-stone-800 shrink-0">
                  <Star className="w-3 h-3 fill-amber-400 text-amber-400" />{selected.rating ?? 'New'}
                </span>
              </div>
              <h4 className="font-bold text-stone-900 text-sm truncate">{selected.title}</h4>
              <div className="flex items-center justify-between gap-2 mt-1">
                <span className="text-sm"><b className="text-stone-900">{format(selected.priceKES)}</b><span className="text-xs text-stone-500"> / night</span></span>
                <button onClick={() => onOpenDetail(selected)} className={`px-2.5 py-1 rounded-lg text-xs font-semibold text-white ${primaryBg}`}>View</button>
              </div>
              {note && <p className="text-[11px] text-amber-700 mt-0.5 truncate">{note}</p>}
            </div>
          </div>
          <button onClick={() => onSelectProperty(null)} aria-label="Close preview"
                  className="absolute top-1 right-1 p-1 rounded-full bg-white/90 hover:bg-stone-100 text-stone-500">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
