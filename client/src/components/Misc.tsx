import { trackWhatsApp } from '../lib/track';
import { Component, ReactNode } from 'react';
import { MessageCircle } from 'lucide-react';

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { console.error(e); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-center">
        <div>
          <h1 className="text-xl font-extrabold text-stone-900">Something went wrong</h1>
          <p className="text-sm text-stone-600 mt-2">Please refresh the page. Your booking is safe if you already paid.</p>
          <button onClick={() => location.reload()} className="mt-4 px-5 py-2.5 rounded-xl bg-stone-900 text-white font-bold text-sm">Refresh</button>
        </div>
      </div>
    );
  }
}

export function WhatsAppFab({ number, brand }: { number: string; brand: string }) {
  if (!number) return null;
  return (
    <a href={`https://wa.me/${number.replace(/\D/g, '')}?text=${encodeURIComponent(`Jambo ${brand}! I'd like help choosing a stay in Naivasha.`)}`}
      target="_blank" rel="noreferrer" aria-label="Chat with us on WhatsApp" onClick={trackWhatsApp}
      className="fixed bottom-5 right-5 z-40 w-14 h-14 rounded-full bg-[#25D366] text-white shadow-xl flex items-center justify-center hover:scale-105 transition">
      <MessageCircle className="w-7 h-7" />
    </a>
  );
}
