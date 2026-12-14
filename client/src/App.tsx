import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  MapPin,
  Calendar,
  Users,
  Heart,
  Star,
  SlidersHorizontal,
  X,
  ChevronLeft,
  ChevronRight,
  Check,
  ShieldCheck,
  Sparkles,
  Wifi,
  Flame,
  Waves,
  Compass,
  Home,
  Trees,
  Tent,
  Mountain,
  Dog,
  BadgePercent,
  Phone,
  MessageCircle,
  CreditCard,
  Smartphone,
  Plus,
  Minus,
  Map as MapIcon,
  LayoutGrid,
  Award,
  Clock,
  Utensils,
  Sun,
  Zap,
  Car,
  Share2,
  Building2,
  CheckCircle2,
  ArrowUpRight,
  Info,
  Globe
} from 'lucide-react';
import { INITIAL_PROPERTIES } from './data/properties';
import { runtime } from './lib/runtime';
import { api, getToken, setToken, useDemo } from './lib/api';
import { addDays, diffNights, fmtShort } from './lib/dates';
import DateRangePicker from './components/DateRangePicker';
import { ReviewForm, InquiryForm } from './components/ReviewAndInquiry';
import HostAuth from './components/HostAuth';
import HostDashboard from './components/HostDashboard';
import { WhatsAppFab } from './components/Misc';
import { trackSearch, trackView } from './lib/track';
import PhotoUploader from './components/PhotoUploader';
const LocationPicker = React.lazy(() => import('./components/LocationPicker'));

// Property data now lives in the database (see /database) and is served by the API.
// The bundled sample set (./data/properties) is only used for demo mode.

const CATEGORIES = [
  { id: 'All', label: 'All Naivasha', icon: Compass },
  { id: 'Lakefront', label: 'Lakefront', icon: Waves },
  { id: 'Bush & Safari', label: 'Bush & Safari', icon: Trees },
  { id: 'A-Frames', label: 'A-Frames', icon: Home },
  { id: 'Group Villas', label: 'Group Villas', icon: Building2 },
  { id: 'Glamping', label: 'Glamping', icon: Tent },
  { id: 'Heated Pools', label: 'Heated Pools', icon: Sun },
  { id: 'Longonot View', label: 'Longonot View', icon: Mountain },
  { id: 'Pet Friendly', label: 'Pet Friendly', icon: Dog },
  { id: 'Direct Host', label: 'Direct Host (0% Fee)', icon: BadgePercent }
];

const NAIVASHA_ZONES = [
  'All Naivasha',
  'Moi South Lake Rd',
  'Crescent Island',
  'Oloidien',
  'Mount Longonot',
  'Kihoto/Town'
];

// Helper: Format KES or USD cleanly
const formatCurrency = (amountKES, currency = 'KES') => {
  if (currency === 'USD') {
    const usd = Math.round(amountKES / runtime.fx);
    return `$${usd.toLocaleString()}`;
  }
  return `KES ${Math.round(amountKES).toLocaleString()}`;
};

// Helper: Render amenity icon safely
const AmenityIcon = ({ type, className = 'w-5 h-5' }) => {
  switch (type) {
    case 'wifi':
      return <Wifi className={className} />;
    case 'waves':
      return <Waves className={className} />;
    case 'zap':
      return <Zap className={className} />;
    case 'shield':
      return <ShieldCheck className={className} />;
    case 'utensils':
      return <Utensils className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'dog':
      return <Dog className={className} />;
    case 'sun':
      return <Sun className={className} />;
    case 'car':
      return <Car className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    default:
      return <CheckCircle2 className={className} />;
  }
};

// ============================================================================
// 2. MAP (real OpenStreetMap, lazy-loaded) - see components/PropertyMap.tsx
// ============================================================================
const PropertyMap = React.lazy(() => import('./components/PropertyMap'));
const NaivashaInteractiveMap = ({ properties, selectedPropertyId, onSelectProperty, onOpenDetail, currency, brandTheme }) => {
  const format = React.useCallback((kes) => formatCurrency(kes, currency), [currency]);
  const seasonNote = React.useCallback((p) => seasonFor(p), []);
  return (
    <React.Suspense fallback={<div className="w-full h-[540px] lg:h-[calc(100vh-220px)] rounded-3xl bg-stone-100 animate-pulse" />}>
      <PropertyMap properties={properties} selectedPropertyId={selectedPropertyId} onSelectProperty={onSelectProperty}
                   onOpenDetail={onOpenDetail} format={format} primaryBg={brandTheme.primaryBg} seasonNote={seasonNote} />
    </React.Suspense>
  );
};

// Is a seasonal price rule active for this stay in the next 30 days? Shown as a small note, the price shown is the base rate.
const seasonFor = (p) => {
  const today = new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
  const r = runtime.seasons.find((s) => s.end >= today && (s.propertyId ? s.propertyId === p.id : !s.zone || s.zone === p.zone));
  return r ? `${r.name}: ${r.pct > 0 ? '+' : ''}${r.pct}% on ${r.start.slice(5)} to ${r.end.slice(5)}` : null;
};

// ============================================================================
// 3. AIRBNB-STYLE PROPERTY CARD COMPONENT
// ============================================================================
const PropertyCard = ({
  property,
  isSaved,
  onToggleSave,
  onOpenDetail,
  currency,
  nights,
  brandTheme
}) => {
  const [imgIndex, setImgIndex] = useState(0);

  const handlePrevImg = (e) => {
    e.stopPropagation();
    setImgIndex((prev) => (prev === 0 ? property.images.length - 1 : prev - 1));
  };

  const handleNextImg = (e) => {
    e.stopPropagation();
    setImgIndex((prev) => (prev === property.images.length - 1 ? 0 : prev + 1));
  };

  const savingsPerNight = property.comparePlatformPriceKES - property.priceKES;

  return (
    <div
      onClick={() => onOpenDetail(property)}
      className="group cursor-pointer flex flex-col"
    >
      {/* Image Carousel Container */}
      <div className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden bg-stone-200 mb-3">
        <img
          src={property.images[imgIndex]}
          alt={property.title}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
        />

        {/* Top Badges */}
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5 max-w-[78%]">
          {property.isGuestFavorite && (
            <span className="bg-white/95 backdrop-blur-sm text-stone-900 text-[11px] font-bold px-2.5 py-1 rounded-full shadow-sm flex items-center gap-1">
              <Award className="w-3 h-3 text-amber-500" />
              Guest favorite
            </span>
          )}
          {property.isDirectHost && (
            <span className="bg-emerald-700/95 backdrop-blur-sm text-white text-[11px] font-semibold px-2.5 py-1 rounded-full shadow-sm">
              Direct Host
            </span>
          )}
          {property.priceDrop && (
            <span className="bg-rose-600/95 backdrop-blur-sm text-white text-[11px] font-semibold px-2.5 py-1 rounded-full shadow-sm">
              Weekend Deal
            </span>
          )}
        </div>

        {/* Save / Wishlist Heart Button */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            onToggleSave(property.id);
          }}
          aria-label="Save property"
          className="absolute top-3 right-3 p-2 rounded-full hover:scale-110 transition-transform z-10"
        >
          <Heart
            className={`w-6 h-6 drop-shadow ${
              isSaved
                ? 'fill-rose-500 text-rose-500'
                : 'fill-black/40 text-white hover:fill-black/60'
            }`}
          />
        </button>

        {/* Carousel Left/Right Arrows on Hover */}
        {property.images.length > 1 && (
          <>
            <button
              onClick={handlePrevImg}
              aria-label="Previous photo"
              className="opacity-0 group-hover:opacity-100 transition-opacity absolute left-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white/90 hover:bg-white text-stone-800 flex items-center justify-center shadow-md"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={handleNextImg}
              aria-label="Next photo"
              className="opacity-0 group-hover:opacity-100 transition-opacity absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-white/90 hover:bg-white text-stone-800 flex items-center justify-center shadow-md"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </>
        )}

        {/* Pagination Dots */}
        <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1.5">
          {property.images.slice(0, 5).map((_, idx) => (
            <span
              key={idx}
              className={`h-1.5 rounded-full transition-all ${
                idx === imgIndex ? 'w-2.5 bg-white' : 'w-1.5 bg-white/60'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Metadata Details */}
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-bold text-stone-900 text-[15px] leading-snug line-clamp-1">
          {property.title}
        </h3>
        <div className="flex items-center gap-1 shrink-0 text-sm font-semibold text-stone-900">
          <Star className="w-3.5 h-3.5 fill-stone-900 text-stone-900" />
          <span>{property.rating != null ? property.rating.toFixed(2) : 'New'}</span>
          {property.reviewsCount > 0 && (
            <span className="text-stone-400 font-normal">({property.reviewsCount})</span>
          )}
        </div>
      </div>

      <p className="text-sm text-stone-500 line-clamp-1 mt-0.5">
        {property.zone} · {property.distanceInfo}
      </p>
      <p className="text-xs text-stone-500 mt-0.5">
        {property.bedrooms} {property.bedrooms === 1 ? 'bedroom' : 'bedrooms'} ·{' '}
        {property.beds} beds · Up to {property.maxGuests} guests
      </p>

      {/* Pricing & VacationRenter Savings Comparison */}
      <div className="mt-2 flex items-baseline justify-between flex-wrap gap-1">
        <div>
          <span className="font-extrabold text-stone-900 text-[15px]">
            {formatCurrency(property.priceKES, currency)}
          </span>
          <span className="text-stone-600 text-sm"> night</span>
          {nights > 1 && (
            <span className="text-xs text-stone-500 underline ml-2">
              {formatCurrency(property.priceKES * nights, currency)} total
            </span>
          )}
        </div>
        {savingsPerNight > 0 && (
          <span
            className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${brandTheme.badgeSoft}`}
          >
            Save {formatCurrency(savingsPerNight, currency)}/nt vs OTA
          </span>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 4. PROPERTY DETAIL & CHECKOUT MODAL (Airbnb + VacationRenter Direct)
// ============================================================================
const PropertyDetailModal = ({
  property,
  onClose,
  isSaved,
  onToggleSave,
  currency,
  nights: defaultNights,
  setNights,
  guests,
  setGuests,
  onConfirmBooking,
  onReviewPosted,
  brandName,
  brandTheme
}) => {
  const [selectedAddons, setSelectedAddons] = useState([]);
  const [range, setRange] = useState({ checkIn: '', checkOut: '' });
  const [paymentPlan, setPaymentPlan] = useState('full'); // 'full' | 'deposit'
  const [submitting, setSubmitting] = useState(false);
  const [booking, setBooking] = useState(null);
  const [pollTimedOut, setPollTimedOut] = useState(false);
  const [bookingStep, setBookingStep] = useState('details'); // 'details' | 'checkout' | 'confirmed'
  const [paymentMethod, setPaymentMethod] = useState('mpesa'); // 'mpesa' | 'card'
  const [mpesaPhone, setMpesaPhone] = useState('0712 345 678');
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [specialNote, setSpecialNote] = useState('');
  const [bookingRef, setBookingRef] = useState('');
  const [formError, setFormError] = useState('');

  // Never offer more guests than the stay sleeps
  useEffect(() => {
    if (property && guests > property.maxGuests) setGuests(property.maxGuests);
  }, [property?.id]);

  // After the M-Pesa prompt is sent, poll until the server confirms (callback) or the hold fails.
  useEffect(() => {
    if (bookingStep !== 'awaiting' || !bookingRef) return;
    let stop = false;
    const started = Date.now();
    let timer;
    const tick = async () => {
      if (stop) return;
      try {
        const s = await api.getBooking(bookingRef, mpesaPhone);
        if (stop) return;
        if (s.status === 'confirmed') {
          setBooking(s);
          setBookingStep('confirmed');
          onConfirmBooking({
            ref: bookingRef, property, nights, guests, grandTotal: dueNow, paymentMethod: 'mpesa', guestName,
            createdAt: new Date().toLocaleDateString('en-KE', { month: 'short', day: 'numeric', year: 'numeric' })
          });
          return;
        }
        if (s.status === 'cancelled' || s.status === 'expired') {
          setBooking(s);
          setBookingStep('failed');
          return;
        }
      } catch (err) {
        /* transient network error: keep polling */
      }
      if (Date.now() - started > 90000) setPollTimedOut(true);
      timer = setTimeout(tick, 2000);
    };
    timer = setTimeout(tick, 1500);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [bookingStep, bookingRef]);

  const [srvQuote, setSrvQuote] = useState<any>(null);
  useEffect(() => {
    setSrvQuote(null);
    if (!property || useDemo() || !range.checkIn || !range.checkOut) return;
    let stale = false;
    api.quote({ propertyId: property?.id, checkIn: range.checkIn, checkOut: range.checkOut, guests, addons: selectedAddons, paymentPlan })
      .then((q) => { if (!stale) setSrvQuote(q); }).catch(() => {});
    return () => { stale = true; };
  }, [property?.id, range.checkIn, range.checkOut, guests, selectedAddons, paymentPlan]);

  if (!property) return null;

  // Nights come from the chosen dates; before dates are chosen we price the search-bar estimate.
  const nights = range.checkIn && range.checkOut ? diffNights(range.checkIn, range.checkOut) : defaultNights;
  const datesChosen = !!(range.checkIn && range.checkOut);

  const toggleAddon = (addonId) => {
    setSelectedAddons((prev) =>
      prev.includes(addonId)
        ? prev.filter((id) => id !== addonId)
        : [...prev, addonId]
    );
  };

  // Price calculations. Shown from the same rules the server uses (fees + seasonal rates set in Admin > Pricing);
  // when online, the server's own quote (POST /api/quote) replaces these numbers so what you see is exactly what is charged.
  const local = (() => {
    const f = runtime.fees;
    let accommodation = 0;
    const seasonsHit: { name: string; pct: number; nights: number }[] = [];
    for (let i = 0; i < nights; i++) {
      const date = range.checkIn ? addDays(range.checkIn, i) : null;
      let best: any = null; let bestScore = -1;
      if (date) for (const r of runtime.seasons) {
        if (date < r.start || date > r.end) continue;
        if (r.propertyId && r.propertyId !== property.id) continue;
        if (r.zone && r.zone !== property.zone) continue;
        const sc = r.propertyId ? 2 : r.zone ? 1 : 0;
        if (sc > bestScore || (sc === bestScore && r.id > best.id)) { best = r; bestScore = sc; }
      }
      accommodation += best ? Math.max(1, Math.round(property.priceKES * (1 + best.pct / 100))) : property.priceKES;
      if (best) { const h = seasonsHit.find((x) => x.name === best.name && x.pct === best.pct); if (h) h.nights++; else seasonsHit.push({ name: best.name, pct: best.pct, nights: 1 }); }
    }
    const addons = selectedAddons.reduce((sum, id) => {
      const item = runtime.addons.find((a) => a.id === id);
      if (!item) return sum;
      if (item.unit === 'per day') return sum + item.priceKES * nights;
      if (item.unit === 'per person') return sum + item.priceKES * guests;
      return sum + item.priceKES;
    }, 0);
    const cleaning = property.bedrooms >= f.largeBedrooms ? f.cleaningLarge : f.cleaningSmall;
    const serviceFee = property.isDirectHost ? 0 : Math.round((accommodation * f.servicePct) / 100);
    const total = accommodation + addons + cleaning + serviceFee;
    return { accommodation, base: property.priceKES * nights, seasons: seasonsHit, addons, cleaning, serviceFee, total };
  })();
  const accommodationTotal = srvQuote ? srvQuote.accommodation : local.accommodation;
  const baseAccommodation = srvQuote ? srvQuote.baseAccommodation : local.base;
  const seasonsApplied: { name: string; pct: number; nights: number }[] = srvQuote ? srvQuote.seasons : local.seasons;
  const addonsTotal = srvQuote ? srvQuote.addons : local.addons;
  const cleaningFee = srvQuote ? srvQuote.cleaning : local.cleaning;
  const serviceFee = srvQuote ? srvQuote.serviceFee : local.serviceFee;
  const grandTotal = srvQuote ? srvQuote.total : local.total;
  // Deposit option: a smaller M-Pesa push now, balance to the host on arrival (STK pushes are capped per transaction)
  const depositDue = Math.max(1, Math.round((grandTotal * runtime.depositPercent) / 100));
  const dueNow = srvQuote ? srvQuote.dueNow : paymentPlan === 'deposit' ? depositDue : grandTotal;
  const balanceDue = grandTotal - dueNow;

  // Comparison savings vs standard 14.5% OTA guest fee + higher base rate
  const otaEquivalentTotal =
    property.comparePlatformPriceKES * nights +
    cleaningFee +
    Math.round(property.comparePlatformPriceKES * nights * 0.14);
  const totalSavings =
    property.comparePlatformPriceKES > property.priceKES
      ? Math.max(0, otaEquivalentTotal - (accommodationTotal + cleaningFee + serviceFee))
      : 0;

  const handleCompleteBooking = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (!datesChosen) {
      setFormError('Please choose your check-in and check-out dates.');
      return;
    }
    if (!guestName.trim()) {
      setFormError('Please enter your full name for the gate pass & reservation.');
      return;
    }
    if (mpesaPhone.replace(/\D/g, '').length < 9) {
      setFormError('Please enter a valid Safaricom M-Pesa number (e.g., 0712 345 678).');
      return;
    }
    setFormError('');
    setSubmitting(true);
    try {
      // The server re-prices everything; only choices (dates, add-on ids, plan) are sent.
      const res = await api.createBooking({
        propertyId: property.id,
        checkIn: range.checkIn,
        checkOut: range.checkOut,
        guests: Math.min(guests, property.maxGuests),
        addons: selectedAddons,
        guestName: guestName.trim(),
        phone: mpesaPhone,
        guestEmail: guestEmail.trim() || undefined,
        note: specialNote.trim() || undefined,
        paymentPlan
      });
      setBookingRef(res.ref);
      setBooking(res);
      setPollTimedOut(false);
      setBookingStep('awaiting');
    } catch (err) {
      setFormError(err.message || 'Could not start the payment. Please try again.');
    }
    setSubmitting(false);
  };

  const abandonPayment = async () => {
    try {
      await api.releaseBooking(bookingRef, mpesaPhone);
    } catch (err) {
      /* the hold expires on its own */
    }
    setBooking(null);
    setBookingStep('checkout');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-y-auto">
      <div className="bg-white w-full max-w-6xl rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[94vh] flex flex-col">
        {/* Sticky Top Modal Header */}
        <div className="flex items-center justify-between px-5 sm:px-8 py-4 border-b border-stone-200 bg-white sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="p-2 rounded-full hover:bg-stone-100 text-stone-700 transition"
            >
              <X className="w-5 h-5" />
            </button>
            <div>
              <h2 className="font-bold text-stone-900 text-base sm:text-lg line-clamp-1">
                {property.title}
              </h2>
              <p className="text-xs text-stone-500 hidden sm:block">
                {property.exactLocation} · Lake Naivasha, Kenya
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => onToggleSave(property.id)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-200 hover:bg-stone-50 text-xs font-semibold text-stone-800 transition"
            >
              <Heart
                className={`w-4 h-4 ${
                  isSaved ? 'fill-rose-500 text-rose-500' : 'text-stone-700'
                }`}
              />
              {isSaved ? 'Saved' : 'Save'}
            </button>
          </div>
        </div>

        {/* Modal Scrollable Body */}
        <div className="overflow-y-auto p-5 sm:p-8 space-y-8">
          {bookingStep === 'awaiting' ? (
            /* ================= WAITING FOR M-PESA PIN ================= */
            <div className="max-w-md mx-auto py-10 text-center space-y-5">
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                <Smartphone className="w-8 h-8 animate-pulse" />
              </div>
              <h3 className="text-2xl font-extrabold text-stone-900">Check your phone</h3>
              <p className="text-sm text-stone-600">
                We sent an M-Pesa prompt for{' '}
                <span className="font-bold text-stone-900">{formatCurrency(dueNow, currency)}</span> to{' '}
                <span className="font-bold text-stone-900">{mpesaPhone}</span>. Enter your M-Pesa PIN to confirm.
              </p>
              <p className="text-xs text-stone-500">
                Reference {bookingRef} · your dates are held for a few minutes
              </p>
              {useDemo() && (
                <p className="text-xs font-semibold text-amber-800 bg-amber-50 rounded-lg px-3 py-2">
                  Demo mode: no real prompt is sent and no money is charged.
                </p>
              )}
              {!useDemo() && runtime.mpesaMode === 'mock' && (
                <p className="text-xs font-semibold text-amber-800 bg-amber-50 rounded-lg px-3 py-2">
                  Test server: payments are simulated.
                </p>
              )}
              {pollTimedOut && (
                <p className="text-xs text-stone-600 bg-stone-50 rounded-lg px-3 py-2">
                  Still waiting. If you already paid, don't pay again: your confirmation SMS will arrive shortly.
                </p>
              )}
              <button onClick={abandonPayment} className="text-xs text-stone-500 underline">
                Wrong number? Cancel and change details
              </button>
            </div>
          ) : bookingStep === 'failed' ? (
            /* ================= PAYMENT NOT COMPLETED ================= */
            <div className="max-w-md mx-auto py-10 text-center space-y-4">
              <div className="w-16 h-16 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center mx-auto">
                <X className="w-8 h-8" />
              </div>
              <h3 className="text-2xl font-extrabold text-stone-900">Payment not completed</h3>
              <p className="text-sm text-stone-600">
                {booking?.failureReason || 'The M-Pesa request was cancelled or timed out.'} You have not been
                charged for a booking. Your dates are released.
              </p>
              <button
                onClick={() => {
                  setBooking(null);
                  setBookingStep('checkout');
                }}
                className="px-6 py-3 rounded-xl bg-stone-900 text-white font-bold text-sm"
              >
                Try again
              </button>
            </div>
          ) : bookingStep === 'confirmed' ? (
            /* ================= BOOKING CONFIRMATION VIEW ================= */
            <div className="max-w-xl mx-auto py-8 text-center space-y-6">
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                <Check className="w-9 h-9 stroke-[2.5]" />
              </div>
              <div>
                <span className="text-xs font-bold uppercase tracking-widest text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full">
                  Reservation Confirmed · {bookingRef}
                </span>
                <h3 className="text-2xl sm:text-3xl font-extrabold text-stone-900 mt-3">
                  Karibu Naivasha, {guestName}!
                </h3>
                <p className="text-stone-600 text-sm mt-2">
                  Your stay at <span className="font-semibold">{property.title}</span> is
                  locked in. We’ve sent your gate pass, Google Maps pin, and host contact
                  details by SMS.
                </p>
              </div>

              <div className="bg-stone-50 border border-stone-200 rounded-2xl p-5 text-left space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-stone-500">Property Zone</span>
                  <span className="font-semibold text-stone-900">{property.zone}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-500">Duration & Guests</span>
                  <span className="font-semibold text-stone-900">
                    {range.checkIn && fmtShort(range.checkIn)} → {range.checkOut && fmtShort(range.checkOut)} · {nights}{' '}
                    {nights === 1 ? 'night' : 'nights'} · {guests} guests
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-500">Payment Method</span>
                  <span className="font-semibold text-stone-900 uppercase">
                    {`M-Pesa Express (${mpesaPhone})`}{booking?.receipt ? ` · ${booking.receipt}` : ''}{useDemo() ? ' · DEMO, no charge' : ''}
                  </span>
                </div>
                <div className="flex justify-between pt-3 border-t border-stone-200 text-base">
                  <span className="font-bold text-stone-900">Amount Paid</span>
                  <span className="font-extrabold text-emerald-700">
                    {formatCurrency(useDemo() ? dueNow : booking?.dueNowKES ?? dueNow, currency)}
                  </span>
                </div>
                {(booking?.balanceKES ?? balanceDue) > 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-stone-500">Balance due to host on arrival</span>
                    <span className="font-bold text-amber-700">
                      {formatCurrency(booking?.balanceKES ?? balanceDue, currency)}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
                <a
                  href={`https://wa.me/${property.host.phone.replace(/\D/g, '')}?text=${encodeURIComponent(
                    `Jambo ${property.host.name}! I just booked ${property.title} on ${brandName} (Ref: ${bookingRef}) for ${nights} nights.`
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#25D366] text-white font-bold text-sm hover:opacity-95 transition"
                >
                  <MessageCircle className="w-4 h-4" />
                  Message Host on WhatsApp
                </a>
                <button
                  onClick={onClose}
                  className="px-6 py-3 rounded-xl bg-stone-900 text-white font-bold text-sm hover:bg-stone-800 transition"
                >
                  Back to Explore
                </button>
              </div>
            </div>
          ) : (
            /* ================= GALLERY & DETAILS VIEW ================= */
            <>
              {/* 5-Photo Airbnb Bento Grid */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 rounded-2xl overflow-hidden h-[260px] sm:h-[380px]">
                <div className="md:col-span-2 h-full">
                  <img
                    src={property.images[0]}
                    alt={property.title}
                    className="w-full h-full object-cover hover:brightness-95 transition"
                  />
                </div>
                <div className="hidden md:grid grid-rows-2 gap-2.5 h-full">
                  <img
                    src={property.images[1] || property.images[0]}
                    alt="Interior view"
                    className="w-full h-full object-cover"
                  />
                  <img
                    src={property.images[2] || property.images[0]}
                    alt="Bedroom view"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="hidden md:grid grid-rows-2 gap-2.5 h-full">
                  <img
                    src={property.images[3] || property.images[0]}
                    alt="Outdoor view"
                    className="w-full h-full object-cover"
                  />
                  <img
                    src={property.images[4] || property.images[0]}
                    alt="Scenic view"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>

              {/* 2-Column Content + Sticky Booking Card */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
                {/* Left Column: Description, Host, Amenities, Add-ons, Reviews */}
                <div className="lg:col-span-7 space-y-7">
                  <div className="flex items-start justify-between gap-4 pb-6 border-b border-stone-200">
                    <div>
                      <h3 className="text-xl font-bold text-stone-900">
                        {property.subtitle}
                      </h3>
                      <p className="text-sm text-stone-600 mt-1">
                        {property.maxGuests} guests · {property.bedrooms} bedrooms ·{' '}
                        {property.beds} beds · {property.baths} baths
                      </p>
                    </div>
                    <img
                      src={property.host.avatar}
                      alt={property.host.name}
                      className="w-13 h-13 rounded-full object-cover border-2 border-stone-200 shrink-0"
                    />
                  </div>

                  {/* Guest Favorite / Direct Host Callout Banner */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-4 rounded-2xl border border-stone-200 bg-stone-50/70 flex items-start gap-3">
                      <Award className="w-6 h-6 text-amber-500 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold text-stone-900 text-sm">
                          {property.rating != null ? `${property.rating} ★ Rated Stay` : 'New listing'}
                        </p>
                        <p className="text-xs text-stone-500 mt-0.5">
                          {property.reviewsCount > 0 ? `Verified across ${property.reviewsCount} Naivasha guest stays` : 'Be among the first guests to stay here'}
                        </p>
                      </div>
                    </div>
                    <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 flex items-start gap-3">
                      <BadgePercent className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold text-emerald-950 text-sm">
                          {property.isDirectHost
                            ? '0% Guest Service Fee'
                            : 'Best Rate Guaranteed'}
                        </p>
                        <p className="text-xs text-emerald-800 mt-0.5">
                          {totalSavings > 0
                            ? `Save ${formatCurrency(totalSavings, currency)} compared to international booking sites`
                            : 'No hidden platform fees when you book direct'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Description */}
                  <div className="pb-6 border-b border-stone-200">
                    <h4 className="font-bold text-stone-900 text-base mb-2">
                      About this Naivasha escape
                    </h4>
                    <p className="text-stone-600 text-sm leading-relaxed">
                      {property.description}
                    </p>
                  </div>

                  {/* Kenya-Specific Amenities */}
                  <div className="pb-6 border-b border-stone-200">
                    <h4 className="font-bold text-stone-900 text-base mb-4">
                      What this place offers
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {property.amenities.map((amenity, idx) => (
                        <div
                          key={idx}
                          className="flex items-center gap-3 text-sm text-stone-700"
                        >
                          <div className="w-9 h-9 rounded-xl bg-stone-100 flex items-center justify-center text-stone-700 shrink-0">
                            <AmenityIcon type={amenity.icon} className="w-4 h-4" />
                          </div>
                          <span>{amenity.name}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Curated Naivasha Experiences Add-Ons */}
                  <div className="pb-6 border-b border-stone-200">
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <h4 className="font-bold text-stone-900 text-base">
                          Enhance your Vasha weekend
                        </h4>
                        <p className="text-xs text-stone-500">
                          Optional local add-ons arranged directly by your host
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {runtime.addons.map((addon) => {
                        const checked = selectedAddons.includes(addon.id);
                        return (
                          <button
                            type="button"
                            key={addon.id}
                            onClick={() => toggleAddon(addon.id)}
                            className={`text-left p-3.5 rounded-2xl border transition flex items-start justify-between gap-2 ${
                              checked
                                ? 'border-stone-900 bg-stone-900/5 ring-1 ring-stone-900'
                                : 'border-stone-200 hover:border-stone-300'
                            }`}
                          >
                            <div>
                              <p className="font-bold text-stone-900 text-xs sm:text-sm">
                                {addon.name}
                              </p>
                              <p className="text-[11px] text-stone-500 mt-0.5 line-clamp-2">
                                {addon.description}
                              </p>
                              <p className="text-xs font-bold text-emerald-700 mt-1.5">
                                +{formatCurrency(addon.priceKES, currency)}{' '}
                                <span className="font-normal text-stone-500">
                                  ({addon.unit})
                                </span>
                              </p>
                            </div>
                            <div
                              className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 mt-0.5 border ${
                                checked
                                  ? 'bg-stone-900 border-stone-900 text-white'
                                  : 'border-stone-300'
                              }`}
                            >
                              {checked && <Check className="w-3.5 h-3.5" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Direct Host Inquiry & WhatsApp */}
                  <div className="bg-stone-50 rounded-2xl p-5 border border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <img
                        src={property.host.avatar}
                        alt={property.host.name}
                        className="w-12 h-12 rounded-full object-cover"
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <h5 className="font-bold text-stone-900 text-sm">
                            Hosted by {property.host.name}
                          </h5>
                          {property.host.isSuperhost && (
                            <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                              Superhost
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-stone-500 mt-0.5">
                          Response time: {property.host.responseTime}
                        </p>
                      </div>
                    </div>
                    <a
                      href={`https://wa.me/${property.host.phone.replace(/\D/g, '')}?text=${encodeURIComponent(
                        `Hi ${property.host.name}, I'm interested in booking ${property.title} in Naivasha via ${brandName}.`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-900 font-semibold text-xs transition shrink-0"
                    >
                      <MessageCircle className="w-4 h-4 text-[#25D366]" />
                      Ask Host on WhatsApp
                    </a>
                  </div>

                  {/* Guest Reviews */}
                  <div>
                    <h4 className="font-bold text-stone-900 text-base mb-4 flex items-center gap-2">
                      <Star className="w-4 h-4 fill-stone-900 text-stone-900" />
                      {property.rating != null ? `${property.rating} · ${property.reviewsCount} reviews` : 'No reviews yet'}
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {property.reviews.map((rev, idx) => (
                        <div
                          key={idx}
                          className="p-4 rounded-2xl border border-stone-200 space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="font-bold text-stone-900 text-sm">
                                {rev.author}
                              </p>
                              <p className="text-xs text-stone-500">
                                {rev.location} · {rev.date}
                              </p>
                            </div>
                            <span className="text-xs font-bold bg-stone-100 px-2 py-0.5 rounded-full">
                              ★ {rev.rating}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                            “{rev.text}”
                          </p>
                        </div>
                      ))}
                    </div>
                    {!useDemo() && (
                      <div className="mt-5 space-y-3">
                        <ReviewForm propertyId={property.id} onDone={onReviewPosted} />
                        <InquiryForm propertyId={property.id} hostName={property.host.name} />
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Column: Sticky Reservation & M-Pesa Checkout Widget */}
                <div className="lg:col-span-5">
                  <div className="sticky top-4 rounded-3xl border border-stone-200 bg-white p-6 shadow-xl space-y-5">
                    {/* Nightly Rate & OTA Comparison */}
                    <div className="flex items-baseline justify-between">
                      <div>
                        <span className="text-2xl font-extrabold text-stone-900">
                          {formatCurrency(property.priceKES, currency)}
                        </span>
                        <span className="text-stone-500 text-sm"> / night</span>
                      </div>
                      <div className="text-right">
                        <span className="text-xs text-stone-400 line-through block">
                          {formatCurrency(property.comparePlatformPriceKES, currency)}
                        </span>
                        <span className="text-[11px] font-bold text-emerald-700">
                          Direct Rate
                        </span>
                      </div>
                    </div>

                    {/* Nights & Guests Interactive Controls */}
                    <div className="rounded-2xl border border-stone-300 divide-y divide-stone-300 overflow-hidden">
                      <DateRangePicker
                        propertyId={property.id}
                        value={range}
                        onChange={setRange}
                        minNights={property.minNights || 1}
                      />

                      <div className="p-3.5 flex items-center justify-between">
                        <div>
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-500">
                            Guests (Max {property.maxGuests})
                          </span>
                          <span className="text-sm font-bold text-stone-900">
                            {guests} {guests === 1 ? 'Guest' : 'Guests'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setGuests(Math.max(1, guests - 1))}
                            className="w-8 h-8 rounded-full border border-stone-300 flex items-center justify-center hover:bg-stone-100"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-5 text-center font-bold text-sm">
                            {guests}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setGuests(Math.min(property.maxGuests, guests + 1))
                            }
                            className="w-8 h-8 rounded-full border border-stone-300 flex items-center justify-center hover:bg-stone-100"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Transparent Price Breakdown */}
                    <div className="space-y-2.5 text-sm pt-1">
                      <div className="flex justify-between text-stone-600">
                        <span>
                          {formatCurrency(property.priceKES, currency)} × {nights}{' '}
                          nights
                        </span>
                        <span>{formatCurrency(baseAccommodation, currency)}</span>
                      </div>
                      {seasonsApplied.map((x) => (
                        <div key={x.name + x.pct} className="flex justify-between text-amber-700">
                          <span>{x.name} ({x.pct > 0 ? '+' : ''}{x.pct}% × {x.nights} {x.nights === 1 ? 'night' : 'nights'})</span>
                        </div>
                      ))}
                      {accommodationTotal !== baseAccommodation && (
                        <div className="flex justify-between text-amber-700">
                          <span>Seasonal adjustment</span>
                          <span>{accommodationTotal > baseAccommodation ? '+' : '−'}{formatCurrency(Math.abs(accommodationTotal - baseAccommodation), currency)}</span>
                        </div>
                      )}
                      {addonsTotal > 0 && (
                        <div className="flex justify-between text-stone-600">
                          <span>Selected Vasha Add-ons ({selectedAddons.length})</span>
                          <span>{formatCurrency(addonsTotal, currency)}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-stone-600">
                        <span>Cleaning & sanitization fee</span>
                        <span>{formatCurrency(cleaningFee, currency)}</span>
                      </div>
                      <div className="flex justify-between text-emerald-700 font-medium">
                        <span>{brandName} guest fee</span>
                        <span>
                          {serviceFee === 0
                            ? 'KES 0 (Direct)'
                            : formatCurrency(serviceFee, currency)}
                        </span>
                      </div>

                      <div className="flex justify-between font-extrabold text-stone-900 text-base pt-3 border-t border-stone-200">
                        <span>Total</span>
                        <span>{formatCurrency(grandTotal, currency)}</span>
                      </div>
                      {paymentPlan === 'deposit' && (
                        <div className="flex justify-between text-xs text-stone-600">
                          <span>Pay now / balance on arrival</span>
                          <span>
                            {formatCurrency(dueNow, currency)} / {formatCurrency(balanceDue, currency)}
                          </span>
                        </div>
                      )}

                      {totalSavings > 0 && (
                        <div className="bg-emerald-50 text-emerald-800 text-xs font-semibold px-3 py-2 rounded-xl flex items-center justify-between">
                          <span>Total saved vs. big booking apps</span>
                          <span>{formatCurrency(totalSavings, currency)}</span>
                        </div>
                      )}
                    </div>

                    {/* Step Switch: Reserve CTA vs M-Pesa / Card Form */}
                    {bookingStep === 'details' ? (
                      <button
                        type="button"
                        onClick={() => setBookingStep('checkout')}
                        disabled={!datesChosen}
                        className={`w-full py-3.5 rounded-2xl text-white font-bold text-base shadow-lg hover:opacity-95 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${brandTheme.primaryBg}`}
                      >
                        {datesChosen ? 'Reserve with M-Pesa' : 'Select dates to reserve'}
                      </button>
                    ) : (
                      <form
                        onSubmit={handleCompleteBooking}
                        className="space-y-3.5 pt-3 border-t border-stone-200"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold uppercase tracking-wider text-stone-500">
                            Instant Kenyan Checkout
                          </span>
                          <button
                            type="button"
                            onClick={() => setBookingStep('details')}
                            className="text-xs text-stone-500 underline"
                          >
                            Back
                          </button>
                        </div>

                        {/* Pay in full, or a deposit now and the rest at the gate */}
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setPaymentPlan('full')}
                            className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition ${
                              paymentPlan === 'full'
                                ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                                : 'border-stone-200 text-stone-600'
                            }`}
                          >
                            Pay in full
                            <span className="block font-medium">{formatCurrency(grandTotal, currency)}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setPaymentPlan('deposit')}
                            className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition ${
                              paymentPlan === 'deposit'
                                ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                                : 'border-stone-200 text-stone-600'
                            }`}
                          >
                            {runtime.depositPercent}% deposit
                            <span className="block font-medium">{formatCurrency(depositDue, currency)} now</span>
                          </button>
                        </div>
                        <p className="text-[11px] text-stone-500 -mt-1 flex items-center gap-1">
                          <Smartphone className="w-3.5 h-3.5 text-emerald-600" /> Paid by M-Pesa. Card payments are coming soon.
                        </p>

                        <input
                          type="text"
                          placeholder="Full Name (for gate security)"
                          value={guestName}
                          onChange={(e) => setGuestName(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-stone-900"
                        />

                        <div>
                          <input
                            type="tel"
                            placeholder="M-Pesa Phone (e.g. 0712 345 678)"
                            value={mpesaPhone}
                            onChange={(e) => setMpesaPhone(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                          />
                          <p className="text-[11px] text-stone-500 mt-1">
                            You’ll receive an instant M-Pesa PIN prompt on your phone.
                          </p>
                        </div>
                        <input
                          type="email"
                          placeholder="Email for receipt (optional)"
                          value={guestEmail}
                          onChange={(e) => setGuestEmail(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-stone-900"
                        />

                        <input
                          type="text"
                          placeholder="Arrival time or notes (optional)"
                          value={specialNote}
                          onChange={(e) => setSpecialNote(e.target.value)}
                          className="w-full px-3.5 py-2 rounded-xl border border-stone-200 text-xs focus:outline-none"
                        />

                        {formError && (
                          <p className="text-xs font-semibold text-rose-600 bg-rose-50 px-3 py-2 rounded-lg">
                            {formError}
                          </p>
                        )}

                        <button
                          type="submit"
                          disabled={submitting}
                          className={`w-full py-3.5 rounded-2xl text-white font-bold text-sm shadow-lg hover:opacity-95 transition cursor-pointer disabled:opacity-60 ${
                            paymentMethod === 'mpesa'
                              ? 'bg-emerald-600'
                              : brandTheme.primaryBg
                          }`}
                        >
                          {submitting ? 'Sending M-Pesa prompt…' : `Pay ${formatCurrency(dueNow, currency)} with M-Pesa`}
                        </button>
                      </form>
                    )}

                    <p className="text-center text-[11px] text-stone-400">
                      Free cancellation up to 48 hours before check-in
                    </p>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 5. HOST PORTAL MODAL (Repurposed from KejaConnect BrokerDashboard & AddListing)
// ============================================================================
const HostPortalModal = ({
  isOpen,
  onClose,
  onAddProperty,
  onPublished,
  demo,
  bookings,
  currency,
  brandName,
  brandTheme
}) => {
  const [authed, setAuthed] = useState(!!getToken());
  const [refreshKey, setRefreshKey] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState('');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [zone, setZone] = useState('Moi South Lake Rd');
  const [category, setCategory] = useState('Lakefront');
  const [priceKES, setPriceKES] = useState('16000');
  const [maxGuests, setMaxGuests] = useState('4');
  const [bedrooms, setBedrooms] = useState('2');
  const [photos, setPhotos] = useState<string[]>([]);
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const [description, setDescription] = useState('');
  const [submittedSuccess, setSubmittedSuccess] = useState(false);

  if (!isOpen) return null;

  const handlePublish = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (!photos.length) { setFormError('Please add at least one photo of your stay.'); return; }
    if (!demo) {
      // Real mode: the listing is saved in the database and goes live after review.
      setFormError('');
      try {
        await api.host.createProperty({
          title: title.trim(),
          subtitle: subtitle.trim(),
          zone,
          category,
          priceKES: Math.max(2000, parseInt(priceKES, 10) || 15000),
          maxGuests: parseInt(maxGuests, 10) || 4,
          bedrooms: parseInt(bedrooms, 10) || 2,
          description: description.trim(),
          images: photos,
          ...(pin ? { lat: pin.lat, lng: pin.lng } : {})
        });
        setSubmittedSuccess(true);
        setRefreshKey((k) => k + 1);
        setTimeout(() => {
          setSubmittedSuccess(false);
          setTitle('');
          setSubtitle('');
          setDescription('');
          setPhotos([]);
          setPin(null);
        }, 2500);
      } catch (err) {
        if (err.status === 401) {
          setToken(null);
          setAuthed(false);
        }
        setFormError(err.message);
      }
      return;
    }
    const numericPrice = Math.max(2500, parseInt(priceKES, 10) || 15000);
    const newStay = {
      id: `naivasha-custom-${Date.now()}`,
      title: title.trim(),
      subtitle:
        subtitle.trim() || `Scenic ${category.toLowerCase()} retreat in ${zone}`,
      zone,
      exactLocation: `${zone}, Naivasha`,
      distanceInfo: `Prime ${zone} location`,
      category,
      tags: [category, 'Direct Host'],
      priceKES: numericPrice,
      comparePlatformPriceKES: Math.round(numericPrice * 1.18),
      rating: 5.0,
      reviewsCount: 1,
      isGuestFavorite: true,
      isDirectHost: true,
      bestValue: true,
      priceDrop: false,
      maxGuests: parseInt(maxGuests, 10) || 4,
      bedrooms: parseInt(bedrooms, 10) || 2,
      beds: parseInt(bedrooms, 10) || 2,
      baths: parseInt(bedrooms, 10) || 2,
      coords: pin || {},
      host: {
        name: 'You (Verified Host)',
        avatar:
          'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
        isSuperhost: true,
        yearsHosting: 1,
        responseTime: 'Within 10 mins',
        phone: '+254 712 000 000',
        bio: 'Proud Naivasha host welcoming guests to the Great Rift Valley.'
      },
      images: photos,
      description:
        description.trim() ||
        `Enjoy a serene stay in ${zone}, Naivasha with reliable solar power backup, fast Wi-Fi, and easy access to Lake Naivasha and Hell's Gate National Park.`,
      amenities: [
        { name: 'Starlink / Fiber Wi-Fi', icon: 'wifi', category: 'Connectivity' },
        { name: 'Solar Power Backup', icon: 'zap', category: 'Essentials' },
        { name: '24/7 Guarded Security', icon: 'shield', category: 'Safety' }
      ],
      reviews: [
        {
          author: 'Naivasha Concierge',
          location: 'Naivasha, KE',
          date: 'Just Listed',
          rating: 5,
          text: 'Verified new property listing with 0% direct booking commission.'
        }
      ]
    };

    onAddProperty(newStay);
    setSubmittedSuccess(true);
    setTimeout(() => {
      setSubmittedSuccess(false);
      setTitle('');
      setSubtitle('');
      setDescription('');
      onClose();
    }, 1200);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white w-full max-w-3xl rounded-3xl shadow-2xl overflow-hidden my-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200">
          <div>
            <h2 className="font-extrabold text-stone-900 text-lg">
              {brandName} · Host Dashboard
            </h2>
            <p className="text-xs text-stone-500">
              List your Naivasha cottage or villa with 0% host commission & instant M-Pesa payouts
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full hover:bg-stone-100 text-stone-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[82vh] overflow-y-auto">
          {!demo && !authed ? (
            <HostAuth onAuthed={() => setAuthed(true)} />
          ) : (
            <>
          {!demo && (
            <HostDashboard
              refreshKey={refreshKey}
              onLogout={() => setAuthed(false)}
              fmt={(n) => formatCurrency(n, currency)}
            />
          )}
          {/* Active Reservations Summary (demo mode only; live data is in the dashboard above) */}
          {demo && bookings.length > 0 && (
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-800 mb-2">
                Recent Reservations ({bookings.length})
              </h3>
              <div className="space-y-2">
                {bookings.map((b) => (
                  <div
                    key={b.ref}
                    className="bg-white rounded-xl p-3 border border-emerald-100 flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-bold text-stone-900">{b.property.title}</span>
                      <span className="text-stone-500 block">
                        Guest: {b.guestName} · {b.nights} nights · Ref {b.ref}
                      </span>
                    </div>
                    <span className="font-extrabold text-emerald-700">
                      {formatCurrency(b.grandTotal, currency)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Add New Listing Form */}
          <form onSubmit={handlePublish} className="space-y-4">
            <h3 className="font-bold text-stone-900 text-base">
              Publish a New Naivasha Stay
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  Property Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Fever Tree Lakeview Cottage"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  Naivasha Zone
                </label>
                <select
                  value={zone}
                  onChange={(e) => setZone(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm bg-white"
                >
                  {NAIVASHA_ZONES.filter((z) => z !== 'All Naivasha').map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm bg-white"
                >
                  <option value="Lakefront">Lakefront</option>
                  <option value="Bush & Safari">Bush & Safari</option>
                  <option value="A-Frames">A-Frames</option>
                  <option value="Group Villas">Group Villas</option>
                  <option value="Glamping">Glamping</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  Nightly Rate (KES)
                </label>
                <input
                  type="number"
                  min="2000"
                  step="500"
                  value={priceKES}
                  onChange={(e) => setPriceKES(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  Bedrooms
                </label>
                <input
                  type="number"
                  min="1"
                  max="12"
                  value={bedrooms}
                  onChange={(e) => setBedrooms(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  Max Guests
                </label>
                <input
                  type="number"
                  min="1"
                  max="24"
                  value={maxGuests}
                  onChange={(e) => setMaxGuests(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">
                Tagline / Subtitle
              </label>
              <input
                type="text"
                placeholder="e.g., Private heated plunge pool with giraffe sightings"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">Photos of your stay</label>
              <PhotoUploader value={photos} onChange={setPhotos} demo={demo} onBusy={setUploading} />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">Where is it? (optional)</label>
              <React.Suspense fallback={<div className="h-56 rounded-xl bg-stone-100 animate-pulse" />}>
                <LocationPicker zone={zone} value={pin} onChange={setPin} />
              </React.Suspense>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1">
                Description
              </label>
              <textarea
                rows={3}
                placeholder="Highlight solar backup, Starlink Wi-Fi, lake access, or distance to Hell's Gate..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
              />
            </div>

            {formError && (
              <p className="text-xs font-semibold text-rose-600 bg-rose-50 px-3 py-2 rounded-lg">{formError}</p>
            )}
            {submittedSuccess ? (
              <div className="p-3.5 rounded-2xl bg-emerald-600 text-white font-bold text-center text-sm">
                {demo
                  ? `✓ Listing Published Live to ${brandName}!`
                  : '✓ Submitted! Your listing goes live after a quick review.'}
              </div>
            ) : (
              <button
                type="submit"
                disabled={uploading}
                className={`w-full py-3.5 rounded-2xl text-white font-bold text-sm shadow-md hover:opacity-95 transition cursor-pointer disabled:opacity-50 ${brandTheme.primaryBg}`}
              >
                {uploading ? 'Uploading photos…' : demo ? 'Publish Listing Now' : 'Submit Listing for Review'}
              </button>
            )}
          </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 6. MAIN APPLICATION COMPONENT (Lakeside Escapes KE / Rift Valley Retreats)
// ============================================================================
export default function App() {
  // Brand Identity Switcher ("Lakeside Escapes KE" vs "Rift Valley Retreats")
  const [brandMode, setBrandMode] = useState('lakeside'); // 'lakeside' | 'rift'
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [savedIds, setSavedIds] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('le_saved') || '[]');
    } catch {
      return [];
    }
  });
  const [bookings, setBookings] = useState([]);

  // Search & Filter States (Airbnb + VacationRenter)
  const [selectedZone, setSelectedZone] = useState('All Naivasha');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [nights, setNights] = useState(2);
  const [guests, setGuests] = useState(2);
  const [currency, setCurrency] = useState('KES'); // 'KES' | 'USD'
  const [maxPriceKES, setMaxPriceKES] = useState(50000);
  const [onlyDirectHost, setOnlyDirectHost] = useState(false);
  const [onlySaved, setOnlySaved] = useState(false);
  const [sortBy, setSortBy] = useState('recommended'); // 'recommended' | 'price-asc' | 'price-desc' | 'rating'

  // View & Modal States
  const [viewMode, setViewMode] = useState('split'); // 'grid' | 'split' | 'map'
  const [activeProperty, setActiveProperty] = useState(null);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [isHostModalOpen, setIsHostModalOpen] = useState(false);
  const [showFiltersBar, setShowFiltersBar] = useState(false);

  // Brand Theme Configuration
  const brandConfig =
    brandMode === 'lakeside'
      ? {
          name: 'Lakeside Escapes KE',
          tagline: 'Naivasha’s Curated Lakefront & Bush Stays',
          primaryBg: 'bg-teal-700',
          primaryText: 'text-teal-700',
          badgeSoft: 'bg-teal-50 text-teal-800',
          accentBorder: 'border-teal-700'
        }
      : {
          name: 'Rift Valley Retreats',
          tagline: 'Luxury Cottages, A-Frames & Villas in Naivasha',
          primaryBg: 'bg-amber-800',
          primaryText: 'text-amber-800',
          badgeSoft: 'bg-amber-50 text-amber-900',
          accentBorder: 'border-amber-800'
        };

  // Load listings + config from the API (falls back to bundled sample data if the server is unreachable)
  const loadProperties = async () => {
    try {
      const list = await api.bootstrap();
      setProperties(list);
      setLoadError('');
      setActiveProperty((cur) => (cur ? list.find((p) => p.id === cur.id) || cur : cur));
      return list;
    } catch (err) {
      setLoadError(err.message || 'Could not load stays');
      return [];
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    loadProperties().then((list) => {
      // Shareable deep link: /?stay=naivasha-01
      const id = new URLSearchParams(window.location.search).get('stay');
      const hit = id && list.find((p) => p.id === id);
      if (hit) {
        setActiveProperty(hit);
        setSelectedPinId(hit.id);
      }
    });
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem('le_saved', JSON.stringify(savedIds));
    } catch {
      /* private mode */
    }
  }, [savedIds]);
  useEffect(() => {
    const url = new URL(window.location.href);
    if (activeProperty) url.searchParams.set('stay', activeProperty.id);
    else url.searchParams.delete('stay');
    window.history.replaceState(null, '', url);
  }, [activeProperty]);

  // Filtered & Sorted Listings
  const filteredProperties = useMemo(() => {
    return properties
      .filter((prop) => {
        if (onlySaved && !savedIds.includes(prop.id)) return false;
        if (selectedZone !== 'All Naivasha' && prop.zone !== selectedZone)
          return false;
        if (
          selectedCategory !== 'All' &&
          prop.category !== selectedCategory &&
          !prop.tags.includes(selectedCategory)
        ) {
          return false;
        }
        if (prop.maxGuests < guests) return false;
        if (prop.priceKES > maxPriceKES) return false;
        if (onlyDirectHost && !prop.isDirectHost) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchTitle = prop.title.toLowerCase().includes(q);
          const matchZone = prop.zone.toLowerCase().includes(q);
          const matchSub = prop.subtitle.toLowerCase().includes(q);
          if (!matchTitle && !matchZone && !matchSub) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'price-asc') return a.priceKES - b.priceKES;
        if (sortBy === 'price-desc') return b.priceKES - a.priceKES;
        if (sortBy === 'rating') return (b.rating ?? 0) - (a.rating ?? 0);
        return 0;
      });
  }, [
    properties,
    onlySaved,
    savedIds,
    selectedZone,
    selectedCategory,
    guests,
    maxPriceKES,
    onlyDirectHost,
    searchQuery,
    sortBy
  ]);

  // Anonymous demand tracking (what places/types people look for) for the admin Insights tab
  useEffect(() => {
    if (loading) return;
    trackSearch({ zone: selectedZone, category: selectedCategory, q: searchQuery, guests, nights, results: filteredProperties.length });
  }, [loading, selectedZone, selectedCategory, searchQuery, guests, nights, filteredProperties.length]);
  useEffect(() => { if (activeProperty?.id) trackView(activeProperty.id); }, [activeProperty?.id]);

  // Keep selected map pin synced when filters change
  useEffect(() => {
    if (selectedPinId && !filteredProperties.some((p) => p.id === selectedPinId)) setSelectedPinId(null);
  }, [filteredProperties, selectedPinId]);

  const toggleSaveProperty = (id) => {
    setSavedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleAddProperty = (newProp) => {
    setProperties((prev) => [newProp, ...prev]);
    setSelectedPinId(newProp.id);
  };

  const handleConfirmBooking = (newBooking) => {
    setBookings((prev) => [newBooking, ...prev]);
  };

  return (
    <div className="min-h-screen bg-white text-stone-900 flex flex-col font-sans">
      {/* ====================================================================
          TOP BRAND PREVIEW & VALUE BAR (VacationRenter + Brand Selector)
         ==================================================================== */}
      <div className="bg-stone-950 text-stone-200 text-xs py-2 px-4 sm:px-8">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5" />
              Direct Naivasha Stays
            </span>
            <span className="hidden md:inline text-stone-400">
              · Compare rates & book with 0% guest service fees via M-Pesa
            </span>
          </div>

          {/* Instant Brand Name Switcher */}
          <div className="flex items-center gap-2">
            <span className="text-stone-400 hidden sm:inline">Brand Preview:</span>
            <div className="inline-flex rounded-full bg-stone-800 p-0.5">
              <button
                onClick={() => setBrandMode('lakeside')}
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                  brandMode === 'lakeside'
                    ? 'bg-teal-600 text-white'
                    : 'text-stone-300 hover:text-white'
                }`}
              >
                Lakeside Escapes KE
              </button>
              <button
                onClick={() => setBrandMode('rift')}
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                  brandMode === 'rift'
                    ? 'bg-amber-700 text-white'
                    : 'text-stone-300 hover:text-white'
                }`}
              >
                Rift Valley Retreats
              </button>
            </div>
          </div>
        </div>
      </div>

      {useDemo() && !loading && (
        <div className="bg-amber-100 text-amber-900 text-xs font-semibold text-center py-1.5 px-4">
          Demo mode: sample data, no server. Bookings and payments are simulated and nothing is saved.
        </div>
      )}
      {loadError && (
        <div className="bg-rose-100 text-rose-900 text-xs font-semibold text-center py-1.5 px-4">{loadError}</div>
      )}

      {/* ====================================================================
          STICKY AIRBNB-STYLE HEADER & PILL SEARCH BAR
         ==================================================================== */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
          {/* Brand Logo */}
          <button
            onClick={() => {
              setSelectedZone('All Naivasha');
              setSelectedCategory('All');
              setOnlySaved(false);
              setSearchQuery('');
            }}
            className="flex items-center gap-2.5 text-left shrink-0 cursor-pointer"
          >
            <div
              className={`w-10 h-10 rounded-2xl ${brandConfig.primaryBg} text-white flex items-center justify-center shadow-sm`}
            >
              {brandMode === 'lakeside' ? (
                <Waves className="w-5 h-5" />
              ) : (
                <Mountain className="w-5 h-5" />
              )}
            </div>
            <div>
              <span className="font-extrabold text-lg tracking-tight text-stone-900 block leading-none">
                {brandConfig.name}
              </span>
              <span className="text-[11px] text-stone-500 font-medium hidden sm:block mt-0.5">
                Naivasha, Kenya
              </span>
            </div>
          </button>

          {/* Center Airbnb-Style Pill Search Bar (Desktop) */}
          <div className="hidden lg:flex items-center bg-white border border-stone-300 rounded-full shadow-sm hover:shadow-md transition divide-x divide-stone-200 p-1.5">
            {/* Zone Selector */}
            <div className="px-4 py-1">
              <label className="block text-[10px] font-extrabold uppercase tracking-wider text-stone-800">
                Where in Naivasha
              </label>
              <select
                value={selectedZone}
                onChange={(e) => setSelectedZone(e.target.value)}
                className="text-xs font-medium text-stone-600 bg-transparent focus:outline-none cursor-pointer pr-2"
              >
                {NAIVASHA_ZONES.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>

            {/* Nights Stepper */}
            <div className="px-4 py-1 flex items-center gap-3">
              <div>
                <span className="block text-[10px] font-extrabold uppercase tracking-wider text-stone-800">
                  Weekend Stay
                </span>
                <span className="text-xs font-medium text-stone-600">
                  {nights} {nights === 1 ? 'night' : 'nights'}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setNights(Math.max(1, nights - 1))}
                  className="w-6 h-6 rounded-full border border-stone-200 flex items-center justify-center hover:bg-stone-100 text-stone-600"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <button
                  onClick={() => setNights(Math.min(14, nights + 1))}
                  className="w-6 h-6 rounded-full border border-stone-200 flex items-center justify-center hover:bg-stone-100 text-stone-600"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            </div>

            {/* Guests Stepper */}
            <div className="px-4 py-1 flex items-center gap-3">
              <div>
                <span className="block text-[10px] font-extrabold uppercase tracking-wider text-stone-800">
                  Guests
                </span>
                <span className="text-xs font-medium text-stone-600">
                  {guests} {guests === 1 ? 'guest' : 'guests'}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setGuests(Math.max(1, guests - 1))}
                  className="w-6 h-6 rounded-full border border-stone-200 flex items-center justify-center hover:bg-stone-100 text-stone-600"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <button
                  onClick={() => setGuests(Math.min(16, guests + 1))}
                  className="w-6 h-6 rounded-full border border-stone-200 flex items-center justify-center hover:bg-stone-100 text-stone-600"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            </div>

            {/* Keyword Input + Search Icon */}
            <div className="pl-3 pr-1.5 flex items-center gap-2">
              <input
                type="text"
                placeholder="Pool, villa, A-frame..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-32 text-xs text-stone-800 placeholder:text-stone-400 focus:outline-none"
              />
              <button
                className={`w-9 h-9 rounded-full ${brandConfig.primaryBg} text-white flex items-center justify-center hover:opacity-95 transition`}
              >
                <Search className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Right User Actions: Currency, Wishlist, List Property */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* KES / USD Toggle */}
            <button
              onClick={() => setCurrency(currency === 'KES' ? 'USD' : 'KES')}
              className="px-3 py-2 rounded-full border border-stone-200 hover:bg-stone-50 text-xs font-bold text-stone-800 flex items-center gap-1 transition cursor-pointer"
              title="Switch currency"
            >
              <Globe className="w-3.5 h-3.5 text-stone-500" />
              {currency}
            </button>

            {/* Saved Wishlist Toggle */}
            <button
              onClick={() => setOnlySaved(!onlySaved)}
              className={`px-3 py-2 rounded-full border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                onlySaved
                  ? 'border-rose-500 bg-rose-50 text-rose-700'
                  : 'border-stone-200 hover:bg-stone-50 text-stone-800'
              }`}
            >
              <Heart
                className={`w-3.5 h-3.5 ${
                  onlySaved ? 'fill-rose-500 text-rose-500' : 'text-stone-600'
                }`}
              />
              <span className="hidden sm:inline">Saved</span>
              <span className="bg-stone-100 text-stone-800 px-1.5 py-0.2 rounded-full text-[10px]">
                {savedIds.length}
              </span>
            </button>

            {/* Host / List Your Home Button */}
            <button
              onClick={() => setIsHostModalOpen(true)}
              className="px-3.5 py-2 rounded-full bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>List Your Stay</span>
            </button>
          </div>
        </div>

        {/* Mobile Search Bar */}
        <div className="lg:hidden px-4 pb-3 flex items-center gap-2">
          <div className="flex-1 flex items-center gap-2 bg-stone-100 rounded-full px-3.5 py-2 border border-stone-200">
            <Search className="w-4 h-4 text-stone-500 shrink-0" />
            <input
              type="text"
              placeholder="Search Naivasha villas, South Lake, A-frames..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-transparent text-xs w-full focus:outline-none text-stone-900"
            />
          </div>
          <select
            value={selectedZone}
            onChange={(e) => setSelectedZone(e.target.value)}
            className="bg-white border border-stone-300 rounded-full px-3 py-2 text-xs font-semibold text-stone-800"
          >
            {NAIVASHA_ZONES.map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </select>
        </div>

        {/* ====================================================================
            HORIZONTAL AIRBNB CATEGORY ICON RIBBON + FILTER CONTROLS
           ==================================================================== */}
        <div className="border-t border-stone-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 py-3 flex items-center justify-between gap-4">
            {/* Scrollable Categories */}
            <div className="flex items-center gap-6 overflow-x-auto no-scrollbar py-1">
              {CATEGORIES.map((cat) => {
                const IconComponent = cat.icon;
                const active = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`flex flex-col items-center gap-1.5 pb-2 border-b-2 transition shrink-0 cursor-pointer ${
                      active
                        ? `${brandConfig.accentBorder} text-stone-950 font-bold`
                        : 'border-transparent text-stone-500 hover:text-stone-900 hover:border-stone-300'
                    }`}
                  >
                    <IconComponent className="w-5 h-5" />
                    <span className="text-[11px] whitespace-nowrap">{cat.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Filters & View Mode Switcher */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => setShowFiltersBar(!showFiltersBar)}
                className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                  showFiltersBar || onlyDirectHost || maxPriceKES < 50000
                    ? 'border-stone-900 bg-stone-900 text-white'
                    : 'border-stone-300 bg-white text-stone-800 hover:bg-stone-50'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Filters</span>
              </button>

              {/* Grid / Split / Map View Switcher */}
              <div className="hidden md:flex items-center rounded-xl border border-stone-300 p-0.5 bg-stone-50">
                <button
                  onClick={() => setViewMode('grid')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-white text-stone-900 shadow-sm'
                      : 'text-stone-500 hover:text-stone-900'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  Grid
                </button>
                <button
                  onClick={() => setViewMode('split')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition cursor-pointer ${
                    viewMode === 'split'
                      ? 'bg-white text-stone-900 shadow-sm'
                      : 'text-stone-500 hover:text-stone-900'
                  }`}
                >
                  Split
                </button>
                <button
                  onClick={() => setViewMode('map')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition cursor-pointer ${
                    viewMode === 'map'
                      ? 'bg-white text-stone-900 shadow-sm'
                      : 'text-stone-500 hover:text-stone-900'
                  }`}
                >
                  <MapIcon className="w-3.5 h-3.5" />
                  Map
                </button>
              </div>
            </div>
          </div>

          {/* Expandable VacationRenter-Style Price & Direct Host Filter Drawer */}
          {showFiltersBar && (
            <div className="border-t border-stone-200 bg-stone-50/90 px-4 sm:px-8 py-4">
              <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-6">
                {/* Budget Slider */}
                <div className="flex-1 min-w-[220px] max-w-sm">
                  <div className="flex justify-between text-xs font-bold text-stone-800 mb-1">
                    <span>Max Nightly Budget</span>
                    <span>{formatCurrency(maxPriceKES, currency)}</span>
                  </div>
                  <input
                    type="range"
                    min="5000"
                    max="50000"
                    step="1000"
                    value={maxPriceKES}
                    onChange={(e) => setMaxPriceKES(Number(e.target.value))}
                    className="w-full accent-stone-900 cursor-pointer"
                  />
                </div>

                {/* Direct Host Toggle */}
                <label className="flex items-center gap-2.5 cursor-pointer text-xs font-bold text-stone-800">
                  <input
                    type="checkbox"
                    checked={onlyDirectHost}
                    onChange={(e) => setOnlyDirectHost(e.target.checked)}
                    className="w-4 h-4 rounded accent-emerald-600"
                  />
                  <span>Only 0% Service Fee Direct Host Stays</span>
                </label>

                {/* Sort Dropdown */}
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-stone-600">Sort by:</span>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="bg-white border border-stone-300 rounded-xl px-3 py-1.5 text-xs font-semibold text-stone-800"
                  >
                    <option value="recommended">Featured in Naivasha</option>
                    <option value="price-asc">Price: Low to High</option>
                    <option value="price-desc">Price: High to Low</option>
                    <option value="rating">Highest Guest Rating</option>
                  </select>
                </div>

                {/* Reset Filters */}
                <button
                  onClick={() => {
                    setSelectedZone('All Naivasha');
                    setSelectedCategory('All');
                    setMaxPriceKES(50000);
                    setOnlyDirectHost(false);
                    setOnlySaved(false);
                    setSearchQuery('');
                    setGuests(1);
                  }}
                  className="text-xs font-bold text-stone-600 underline hover:text-stone-900"
                >
                  Reset all
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* ====================================================================
          MAIN LISTINGS & INTERACTIVE MAP WORKSPACE
         ==================================================================== */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-6">
        {/* Results Summary Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-stone-900">
              {filteredProperties.length}{' '}
              {filteredProperties.length === 1 ? 'stay' : 'stays'} in{' '}
              {selectedZone === 'All Naivasha'
                ? 'Naivasha & Lake Environs'
                : selectedZone}
            </h1>
            <p className="text-xs text-stone-500">
              Showing direct Kenyan rates for {nights}{' '}
              {nights === 1 ? 'night' : 'nights'} · {guests}{' '}
              {guests === 1 ? 'guest' : 'guests'} · Instant M-Pesa confirmation
            </p>
          </div>

          {/* Mobile Map Toggle */}
          <button
            onClick={() => setViewMode(viewMode === 'map' ? 'grid' : 'map')}
            className="md:hidden px-3.5 py-2 rounded-full bg-stone-900 text-white text-xs font-bold flex items-center gap-1.5"
          >
            {viewMode === 'map' ? (
              <>
                <LayoutGrid className="w-3.5 h-3.5" /> Show List
              </>
            ) : (
              <>
                <MapIcon className="w-3.5 h-3.5" /> Show Map
              </>
            )}
          </button>
        </div>

        {/* Empty State */}
        {filteredProperties.length === 0 ? (
          <div className="text-center py-16 px-4 rounded-3xl border border-dashed border-stone-300 bg-stone-50/50">
            <Compass className="w-12 h-12 text-stone-400 mx-auto mb-3" />
            <h3 className="text-lg font-bold text-stone-900">
              No Naivasha stays match those exact filters
            </h3>
            <p className="text-sm text-stone-500 max-w-md mx-auto mt-1">
              Try increasing your nightly budget, lowering guest count, or clearing
              the zone filter to see all lakeside villas and cottages.
            </p>
            <button
              onClick={() => {
                setSelectedZone('All Naivasha');
                setSelectedCategory('All');
                setMaxPriceKES(50000);
                setOnlyDirectHost(false);
                setOnlySaved(false);
                setSearchQuery('');
                setGuests(1);
              }}
              className={`mt-5 px-5 py-2.5 rounded-xl text-white text-xs font-bold ${brandConfig.primaryBg}`}
            >
              Show All Naivasha Stays
            </button>
          </div>
        ) : viewMode === 'map' ? (
          /* Full Map View */
          <NaivashaInteractiveMap
            properties={filteredProperties}
            selectedPropertyId={selectedPinId}
            onSelectProperty={setSelectedPinId}
            onOpenDetail={setActiveProperty}
            currency={currency}
            brandTheme={brandConfig}
          />
        ) : viewMode === 'grid' ? (
          /* Full 4-Column Airbnb Grid */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {filteredProperties.map((prop) => (
              <PropertyCard
                key={prop.id}
                property={prop}
                isSaved={savedIds.includes(prop.id)}
                onToggleSave={toggleSaveProperty}
                onOpenDetail={setActiveProperty}
                currency={currency}
                nights={nights}
                brandTheme={brandConfig}
              />
            ))}
          </div>
        ) : (
          /* Airbnb + VacationRenter Split View (Cards Left + Sticky Map Right) */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
              {filteredProperties.map((prop) => (
                <div
                  key={prop.id}
                  onMouseEnter={() => setSelectedPinId(prop.id)}
                >
                  <PropertyCard
                    property={prop}
                    isSaved={savedIds.includes(prop.id)}
                    onToggleSave={toggleSaveProperty}
                    onOpenDetail={setActiveProperty}
                    currency={currency}
                    nights={nights}
                    brandTheme={brandConfig}
                  />
                </div>
              ))}
            </div>
            <div className="hidden lg:block lg:col-span-5 sticky top-44">
              <NaivashaInteractiveMap
                properties={filteredProperties}
                selectedPropertyId={selectedPinId}
                onSelectProperty={setSelectedPinId}
                onOpenDetail={setActiveProperty}
                currency={currency}
                brandTheme={brandConfig}
              />
            </div>
          </div>
        )}
      </main>

      {/* ====================================================================
          FOOTER
         ==================================================================== */}
      <footer className="border-t border-stone-200 bg-stone-50 mt-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-10 grid grid-cols-1 md:grid-cols-3 gap-8 text-sm">
          <div>
            <div className="flex items-center gap-2 font-extrabold text-stone-900 text-base">
              <span
                className={`w-7 h-7 rounded-lg ${brandConfig.primaryBg} text-white flex items-center justify-center`}
              >
                {brandMode === 'lakeside' ? (
                  <Waves className="w-4 h-4" />
                ) : (
                  <Mountain className="w-4 h-4" />
                )}
              </span>
              {brandConfig.name}
            </div>
            <p className="text-xs text-stone-500 mt-2 leading-relaxed">
              {brandConfig.tagline}. Built specifically for Kenyan weekenders and
              international travelers seeking verified lakefront villas, A-frames,
              and conservancy cottages around Lake Naivasha.
            </p>
          </div>

          <div>
            <h4 className="font-bold text-stone-900 text-xs uppercase tracking-wider mb-3">
              Popular Naivasha Neighborhoods
            </h4>
            <div className="flex flex-wrap gap-2">
              {NAIVASHA_ZONES.filter((z) => z !== 'All Naivasha').map((zone) => (
                <button
                  key={zone}
                  onClick={() => {
                    setSelectedZone(zone);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="text-xs bg-white border border-stone-200 hover:border-stone-400 px-3 py-1.5 rounded-full text-stone-700 transition cursor-pointer"
                >
                  {zone}
                </button>
              ))}
            </div>
          </div>

          <div>
            <h4 className="font-bold text-stone-900 text-xs uppercase tracking-wider mb-3">
              Why Book Direct With Us
            </h4>
            <ul className="space-y-1.5 text-xs text-stone-600">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                Instant M-Pesa Express & Card payments in KES or USD
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                Verified solar/generator power & Starlink Wi-Fi badges
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                0% guest booking fees on Direct Host properties
              </li>
            </ul>
          </div>
        </div>
      </footer>

      {/* Property Detail & M-Pesa Checkout Modal */}
      <PropertyDetailModal
        key={activeProperty ? activeProperty.id : 'none'}
        property={activeProperty}
        onClose={() => setActiveProperty(null)}
        isSaved={activeProperty ? savedIds.includes(activeProperty.id) : false}
        onToggleSave={toggleSaveProperty}
        currency={currency}
        nights={nights}
        setNights={setNights}
        guests={guests}
        setGuests={setGuests}
        onConfirmBooking={handleConfirmBooking}
        onReviewPosted={loadProperties}
        brandName={brandConfig.name}
        brandTheme={brandConfig}
      />

      {/* Host Dashboard & Add Listing Modal */}
      <HostPortalModal
        isOpen={isHostModalOpen}
        onClose={() => setIsHostModalOpen(false)}
        onAddProperty={handleAddProperty}
        onPublished={loadProperties}
        demo={useDemo()}
        bookings={bookings}
        currency={currency}
        brandName={brandConfig.name}
        brandTheme={brandConfig}
      />
      <WhatsAppFab number={runtime.whatsapp} brand={brandConfig.name} />
    </div>
  );
}
