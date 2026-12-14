import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { ArrowRight, Calendar, CheckCircle2, Clock, FileText, Lock, ShieldCheck } from 'lucide-react';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { Container } from '../components/ui/Container';
import { Button } from '../components/ui/Button';
import { PageMeta } from '../components/seo/PageMeta';
import { useConsultationServicesCatalog } from '../hooks/useRevenueQueries';
import { OrderCheckoutItem, OrderCheckoutModal } from '../components/payments/OrderCheckoutModal';
import { ConsultationService } from '../types';
import { buildConsultationSlotKey, generateBookingNumber } from '../lib/revenueOrderEngine';
import { trackFirestoreRead, trackFirestoreWrite } from '../lib/resourceQuotaTracker';

function tomorrowIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

export default function Consultations() {
  const { currentUser, userProfile } = useAuth();
  const { data: services = [], isLoading } = useConsultationServicesCatalog();

  const [selectedService, setSelectedService] = useState<ConsultationService | null>(null);
  const [preferredDate, setPreferredDate] = useState(tomorrowIso());
  const [preferredSlot, setPreferredSlot] = useState('');
  const [topicSummary, setTopicSummary] = useState('');
  const [prepNotes, setPrepNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkoutItem, setCheckoutItem] = useState<OrderCheckoutItem | null>(null);
  const [bookedSlots, setBookedSlots] = useState<Set<string>>(new Set());
  const [loadingSlots, setLoadingSlots] = useState(false);

  useEffect(() => {
    if (!selectedService || !currentUser || !preferredDate) {
      setBookedSlots(new Set());
      return;
    }
    let active = true;
    setLoadingSlots(true);
    getDocs(
      query(
        collection(db, 'consultation_slots'),
        where('date', '==', preferredDate),
        limit(30)
      )
    )
      .then((snap) => {
        if (!active) return;
        trackFirestoreRead(Math.max(1, snap.size));
        const taken = new Set<string>();
        snap.docs.forEach((d) => {
          const data = d.data() as { slot?: string; status?: string };
          if (data.slot && data.status !== 'released') {
            taken.add(data.slot);
          }
        });
        setBookedSlots(taken);
        const firstFree = selectedService.availableSlots.find((s) => !taken.has(s));
        if (firstFree && taken.has(preferredSlot)) {
          setPreferredSlot(firstFree);
        }
      })
      .catch(() => {
        if (active) setBookedSlots(new Set());
      })
      .finally(() => {
        if (active) setLoadingSlots(false);
      });
    return () => {
      active = false;
    };
  }, [selectedService, currentUser, preferredDate]);

  const openBooking = (svc: ConsultationService) => {
    setSelectedService(svc);
    setPreferredSlot(svc.availableSlots[0] || '11:00 AM IST');
    setTopicSummary('');
    setPrepNotes('');
    setError(null);
  };

  const handleCreateBookingAndCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedService) return;
    if (!currentUser || !userProfile) {
      setError('Please sign in first to reserve a consultation slot.');
      return;
    }
    if (topicSummary.trim().length < 10) {
      setError('Please describe your technical topic or challenge in at least 10 characters.');
      return;
    }
    if (bookedSlots.has(preferredSlot)) {
      setError('That time slot is already reserved. Please select another available slot.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const slotKey = buildConsultationSlotKey(preferredDate, preferredSlot);
      const slotRef = doc(db, 'consultation_slots', slotKey);
      const existingSlot = await getDoc(slotRef);
      if (existingSlot.exists() && existingSlot.data()?.status !== 'released') {
        setBookedSlots((prev) => new Set(prev).add(preferredSlot));
        setError('This date and time slot was just booked by another client. Please choose a different slot.');
        setSubmitting(false);
        return;
      }

      const bookingNumber = generateBookingNumber();
      const fullName =
        `${userProfile.firstName || ''} ${userProfile.lastName || ''}`.trim() ||
        userProfile.email ||
        'Client';

      const bookingRef = await addDoc(collection(db, 'consultation_bookings'), {
        bookingNumber,
        userId: currentUser.uid,
        userName: fullName,
        userEmail: userProfile.email || currentUser.email || '',
        serviceId: selectedService.id || selectedService.slug,
        serviceTitle: selectedService.title,
        preferredDate,
        preferredSlot,
        topicSummary: topicSummary.trim(),
        ...(prepNotes.trim() ? { preparationNotes: prepNotes.trim() } : {}),
        amountInr: selectedService.priceInr,
        status: 'pending_payment',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Lock zero-PII slot document to prevent overlapping bookings
      await setDoc(slotRef, {
        slotKey,
        date: preferredDate,
        slot: preferredSlot,
        bookingId: bookingRef.id,
        reservedBy: currentUser.uid,
        status: 'reserved',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      trackFirestoreWrite(2);

      const svc = selectedService;
      setSelectedService(null);
      setCheckoutItem({
        orderType: 'consultation',
        itemId: svc.id || svc.slug,
        itemSlug: svc.slug,
        itemName: `${svc.title} (${bookingNumber})`,
        amount: svc.priceInr,
        billingCycle: 'one_time',
        subtitle: `${preferredDate} · ${preferredSlot} · ${svc.durationMinutes} min`,
        linkedBookingId: bookingRef.id,
        metadata: {
          bookingNumber,
          preferredDate,
          preferredSlot,
          topicSummary: topicSummary.trim().slice(0, 200),
        },
      });
    } catch (err: any) {
      console.error('Consultation booking failed:', err);
      setError(err?.message || 'Could not reserve slot. Please ensure your account is verified.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-slate-50 dark:bg-slate-950 min-h-screen pb-16">
      <PageMeta
        title="Technical Consultations & Architecture Reviews | Sri Core Solutions"
        description="Book focused 1-on-1 engineering reviews for system architecture, Firebase Spark security, codebase refactoring, MVP scoping, and SEO performance."
        canonicalPath="/consultations"
      />

      <div className="bg-slate-900 text-white py-12 md:py-16 border-b border-slate-800">
        <Container>
          <div className="max-w-3xl space-y-3">
            <p className="text-xs font-semibold text-amber-400">
              Paid Technical Consultations · Written Deliverables Included
            </p>
            <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-balance">
              Book a Focused Engineering &amp; Architecture Review
            </h1>
            <p className="text-sm md:text-base text-slate-300 leading-relaxed">
              Get direct senior engineering clarity on your architecture, Firebase security rules, codebase bottlenecks, or MVP budget. Pick a service, submit your written context, choose a slot, and receive a written action plan in your dashboard.
            </p>
          </div>
        </Container>
      </div>

      <Container className="py-10 space-y-10">
        {/* Services Grid */}
        {isLoading ? (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-72 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {services.map((svc) => (
              <article
                key={svc.id || svc.slug}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {svc.durationMinutes} Minutes · Written Summary Included
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">
                    {svc.title}
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {svc.description}
                  </p>
                  <ul className="space-y-1.5 pt-1 text-xs text-slate-700 dark:text-slate-300">
                    {svc.deliverables.map((d) => (
                      <li key={d} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{d}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="text-[11px] text-slate-500 pt-1">
                    Ideal for: {svc.idealFor}
                  </p>
                </div>

                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  <div className="flex items-baseline justify-between">
                    <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                      ₹{svc.priceInr.toLocaleString('en-IN')}
                    </span>
                    <span className="text-xs text-slate-500 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" /> {svc.durationMinutes} min
                    </span>
                  </div>
                  <Button onClick={() => openBooking(svc)} fullWidth className="text-xs">
                    Select Slot &amp; Book
                    <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}

        {/* How Consultation Booking Works */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 grid md:grid-cols-3 gap-6">
          <div className="space-y-1.5">
            <Calendar className="w-5 h-5 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">1. Choose Slot &amp; Submit Brief</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Share your questions, tech stack, or repository context upfront so we spend 100% of the session solving real problems.
            </p>
          </div>
          <div className="space-y-1.5">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">2. Manual Payment Confirmation</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Complete UPI or bank transfer and submit your UTR. Once verified, your booking switches to Confirmed and your session link appears in your dashboard.
            </p>
          </div>
          <div className="space-y-1.5">
            <FileText className="w-5 h-5 text-amber-600" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">3. Written Summary &amp; Roadmap</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              After the review, a permanent written action plan is published to your Consultations tab for your team to reference anytime.
            </p>
          </div>
        </div>
      </Container>

      {/* Slot Selection Modal */}
      {selectedService && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl my-6">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <p className="text-xs text-amber-400 font-medium">
                  ₹{selectedService.priceInr.toLocaleString('en-IN')} · {selectedService.durationMinutes} min
                </p>
                <h3 className="text-base font-bold">{selectedService.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedService(null)}
                className="text-slate-300 hover:text-white text-sm"
              >
                Close
              </button>
            </div>

            {!currentUser ? (
              <div className="p-8 text-center space-y-4">
                <Lock className="w-8 h-8 text-blue-600 mx-auto" />
                <h4 className="text-lg font-bold text-slate-900 dark:text-white">
                  Sign in to book your consultation
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Your booking schedule, meeting link, and written summary are delivered inside your customer dashboard.
                </p>
                <div className="flex justify-center gap-3">
                  <Link to="/login">
                    <Button>Sign In</Button>
                  </Link>
                  <Link to="/signup">
                    <Button variant="outline">Create Account</Button>
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreateBookingAndCheckout} className="p-6 space-y-4">
                {error && (
                  <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                    {error}
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Preferred Date
                    </label>
                    <input
                      type="date"
                      required
                      min={tomorrowIso()}
                      value={preferredDate}
                      onChange={(e) => setPreferredDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Preferred Time Slot (IST)
                    </label>
                    <select
                      required
                      value={preferredSlot}
                      onChange={(e) => setPreferredSlot(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                    >
                      {selectedService.availableSlots.map((slot) => {
                        const isTaken = bookedSlots.has(slot);
                        return (
                          <option key={slot} value={slot} disabled={isTaken}>
                            {slot} {isTaken ? '(Already Booked)' : ''}
                          </option>
                        );
                      })}
                    </select>
                    {loadingSlots && (
                      <p className="text-[11px] text-slate-400 mt-1">Checking live slot availability…</p>
                    )}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Technical Topic &amp; Goals <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={topicSummary}
                    onChange={(e) => setTopicSummary(e.target.value)}
                    placeholder="Briefly describe your system, key questions, or blockers you want solved..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Repository / Architecture Doc Link (Optional)
                  </label>
                  <input
                    type="text"
                    value={prepNotes}
                    onChange={(e) => setPrepNotes(e.target.value)}
                    placeholder="e.g. GitHub URL, live URL, or Google Drive spec link"
                    className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setSelectedService(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" isLoading={submitting}>
                    Proceed to Payment
                    <ArrowRight className="w-4 h-4 ml-1.5" />
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      <OrderCheckoutModal
        isOpen={Boolean(checkoutItem)}
        onClose={() => setCheckoutItem(null)}
        item={checkoutItem}
      />
    </div>
  );
}
