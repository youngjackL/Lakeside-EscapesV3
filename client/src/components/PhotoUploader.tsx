import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ImagePlus, Star, Trash2 } from 'lucide-react';
import { api } from '../lib/api';

/**
 * Pick several photos at once (or drag them in). No web addresses to type: each photo is shrunk on the
 * phone/laptop first (so big camera photos upload fast on mobile data), uploaded, and shown as a thumbnail.
 * The first photo is the cover; tap the star to make another one the cover.
 */
const MAX = 12;
const ACCEPT = ['image/jpeg', 'image/png', 'image/webp'];

async function shrink(file: File): Promise<Blob> {
  // Downscale to at most 1600px and re-encode as JPEG; fall back to the original if the browser can't.
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close?.();
    const blob: Blob | null = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82));
    return blob && blob.size < file.size ? blob : file;
  } catch { return file; }
}
const toDataUrl = (b: Blob) => new Promise<string>((res, rej) => { const f = new FileReader(); f.onload = () => res(String(f.result)); f.onerror = rej; f.readAsDataURL(b); });

export default function PhotoUploader({ value, onChange, demo, onBusy }: {
  value: string[]; onChange: (urls: string[]) => void; demo?: boolean; onBusy?: (busy: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [drag, setDrag] = useState(false);
  const live = useRef(value);
  live.current = value;

  const add = async (list: FileList | File[] | null) => {
    const files = Array.from(list || []);
    if (!files.length) return;
    const room = MAX - live.current.length;
    const errs: string[] = [];
    const ok = files.filter((f) => { if (!ACCEPT.includes(f.type)) { errs.push(`${f.name}: please use JPG, PNG or WebP`); return false; } return true; });
    if (ok.length > room) errs.push(`You can add up to ${MAX} photos. ${ok.length - room} not added.`);
    const take = ok.slice(0, Math.max(0, room));
    setErrors(errs);
    if (!take.length) return;
    setBusy({ done: 0, total: take.length }); onBusy?.(true);
    let done = 0;
    for (const f of take) {
      try {
        const blob = await shrink(f);
        let url: string;
        if (demo) url = await toDataUrl(blob);
        else {
          const up = new File([blob], f.name.replace(/\.\w+$/, '') + (blob.type === 'image/jpeg' ? '.jpg' : ''), { type: blob.type });
          url = (await api.host.upload(up)).url;
        }
        onChange([...live.current, url]); live.current = [...live.current, url];
      } catch (e) { errs.push(`${f.name}: ${(e as Error).message || 'upload failed'}`); setErrors([...errs]); }
      setBusy({ done: ++done, total: take.length });
    }
    setBusy(null); onBusy?.(false);
    if (input.current) input.current.value = '';
  };

  const move = (i: number, d: number) => { const a = [...value]; const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; onChange(a); };
  const cover = (i: number) => { const a = [...value]; const [x] = a.splice(i, 1); onChange([x, ...a]); };
  const remove = (i: number) => onChange(value.filter((_, k) => k !== i));

  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}
        className={`rounded-2xl border-2 border-dashed p-4 text-center transition ${drag ? 'border-emerald-500 bg-emerald-50' : 'border-stone-300 bg-stone-50'}`}>
        <button type="button" onClick={() => input.current?.click()} disabled={!!busy || value.length >= MAX}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-stone-900 text-white text-sm font-semibold disabled:opacity-50">
          <ImagePlus className="w-4 h-4" /> {value.length ? 'Add more photos' : 'Choose photos'}
        </button>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => add(e.target.files)} />
        <p className="text-xs text-stone-500 mt-2">Select several at once, or drop them here. Up to {MAX} photos. The first photo is the cover.</p>
        {busy && (
          <div className="mt-3" role="status" aria-live="polite">
            <div className="h-1.5 rounded-full bg-stone-200 overflow-hidden"><div className="h-full bg-emerald-600 transition-all" style={{ width: `${(busy.done / busy.total) * 100}%` }} /></div>
            <p className="text-xs text-stone-600 mt-1">Uploading photo {Math.min(busy.done + 1, busy.total)} of {busy.total}…</p>
          </div>
        )}
      </div>
      {errors.length > 0 && <ul className="mt-2 text-xs font-semibold text-rose-600 bg-rose-50 px-3 py-2 rounded-lg space-y-0.5">{errors.map((e, i) => <li key={i}>{e}</li>)}</ul>}
      {value.length > 0 && (
        <ul className="mt-3 grid grid-cols-3 sm:grid-cols-4 gap-2">
          {value.map((u, i) => (
            <li key={u + i} className="relative aspect-square rounded-xl overflow-hidden border border-stone-200 bg-stone-100">
              <img src={u} alt={`Photo ${i + 1}${i === 0 ? ' (cover)' : ''}`} className="w-full h-full object-cover" />
              {i === 0 && <span className="absolute top-1 left-1 text-[10px] font-bold bg-emerald-600 text-white px-1.5 py-0.5 rounded-full">Cover</span>}
              <div className="absolute inset-x-0 bottom-0 flex justify-between bg-black/55 text-white p-0.5">
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move earlier" className="p-1 disabled:opacity-30"><ArrowLeft className="w-3.5 h-3.5" /></button>
                {i !== 0 && <button type="button" onClick={() => cover(i)} aria-label="Make cover photo" className="p-1"><Star className="w-3.5 h-3.5" /></button>}
                <button type="button" onClick={() => move(i, 1)} disabled={i === value.length - 1} aria-label="Move later" className="p-1 disabled:opacity-30"><ArrowRight className="w-3.5 h-3.5" /></button>
                <button type="button" onClick={() => remove(i)} aria-label="Remove photo" className="p-1 text-rose-200"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
