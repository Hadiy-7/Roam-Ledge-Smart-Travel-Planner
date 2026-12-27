import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Bus,
  Calendar,
  Car,
  CheckCircle2,
  CreditCard,
  Download,
  ExternalLink,
  Hotel,
  Landmark,
  Loader2,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
  Smartphone,
  TrainFront,
  Wallet,
  X,
} from 'lucide-react';
import { formatINR } from '../data/tripData';
import type {
  BookingRecord,
  BookingTarget,
  PaymentMethodType,
  TripPlan,
} from '../types/travel';
import {
  diffDaysISO,
  downloadReceipt,
  formatDateShort,
  generateReferenceCode,
  generateSeatPool,
  getBoardingPoint,
  getDropPoint,
  getOfficialProvider,
  getStayBaseTotal,
  getTaxesAndFees,
} from '../utils/booking';

interface BookingCheckoutModalProps {
  isOpen: boolean;
  target: BookingTarget | null;
  existingRecord: BookingRecord | null;
  activePlan: TripPlan;
  currentCommittedTotal: number;
  onClose: () => void;
  onConfirmBooking: (record: BookingRecord) => void;
  onCancelBooking: (recordId: string, title: string) => void;
  onViewAllBookings: () => void;
}

type ModalStep = 'details' | 'payment' | 'confirmed';

export function BookingCheckoutModal({
  isOpen,
  target,
  existingRecord,
  activePlan,
  currentCommittedTotal,
  onClose,
  onConfirmBooking,
  onCancelBooking,
  onViewAllBookings,
}: BookingCheckoutModalProps) {
  const [step, setStep] = useState<ModalStep>('details');
  const [confirmedRecord, setConfirmedRecord] = useState<BookingRecord | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Common passenger / guest fields
  const [passengerName, setPassengerName] = useState('Traveler');
  const [contactPhone, setContactPhone] = useState('+91 98450 12345');
  const [contactEmail, setContactEmail] = useState('');

  // Transport fields
  const [travelDate, setTravelDate] = useState(() => {
    const dt = new Date();
    dt.setDate(dt.getDate() + 3);
    return dt.toISOString().slice(0, 10);
  });
  const [seatCount, setSeatCount] = useState(activePlan.travellers);
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);

  // Stay fields
  const [checkIn, setCheckIn] = useState(() => {
    const dt = new Date();
    dt.setDate(dt.getDate() + 3);
    return dt.toISOString().slice(0, 10);
  });
  const [checkOut, setCheckOut] = useState(() => {
    const dt = new Date();
    dt.setDate(dt.getDate() + 5);
    return dt.toISOString().slice(0, 10);
  });
  const [rooms, setRooms] = useState(Math.max(1, Math.ceil(activePlan.travellers / 2)));
  const [guests, setGuests] = useState(activePlan.travellers);

  // Ride fields
  const [rideDate, setRideDate] = useState(() => {
    const dt = new Date();
    dt.setDate(dt.getDate() + 3);
    return dt.toISOString().slice(0, 10);
  });
  const [pickupTiming, setPickupTiming] = useState<'now' | 'scheduled'>('now');
  const [scheduledTime, setScheduledTime] = useState('09:30');

  // Payment fields (never persisted raw to localStorage)
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>('upi');
  const [upiId, setUpiId] = useState('traveler@okaxis');
  const [upiApp, setUpiApp] = useState('GPay');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [cardName, setCardName] = useState('');
  const [selectedBank, setSelectedBank] = useState('HDFC Bank');

  const seatPool = useMemo(() => {
    if (target?.kind === 'transport') {
      return generateSeatPool(target.item);
    }
    return [];
  }, [target]);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setIsProcessing(false);

    if (existingRecord) {
      setConfirmedRecord(existingRecord);
      setStep('confirmed');
      return;
    }

    setConfirmedRecord(null);
    setStep('details');
    setSeatCount(Math.max(1, Math.min(6, activePlan.travellers)));
    setRooms(Math.max(1, Math.ceil(activePlan.travellers / 2)));
    setGuests(Math.max(1, activePlan.travellers));
    setPaymentMethod('upi');
    setCardNumber('');
    setCardExpiry('');
    setCardCvv('');
    setCardName('');

    if (target?.kind === 'transport') {
      const openSeats = generateSeatPool(target.item)
        .filter((s) => !s.occupied)
        .slice(0, Math.max(1, Math.min(6, activePlan.travellers)))
        .map((s) => s.code);
      setSelectedSeats(openSeats);
    } else {
      setSelectedSeats([]);
    }
  }, [isOpen, target, existingRecord, activePlan.travellers]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen || (!target && !existingRecord)) {
    return null;
  }

  const official = target
    ? getOfficialProvider(target)
    : existingRecord?.providerUrl && existingRecord.providerLabel
      ? { url: existingRecord.providerUrl, label: existingRecord.providerLabel }
      : null;

  // Compute fare dynamically
  const nights = target?.kind === 'stay' ? diffDaysISO(checkIn, checkOut) : 1;
  const baseAmount = target
    ? target.kind === 'transport'
      ? target.item.price * seatCount
      : target.kind === 'stay'
        ? getStayBaseTotal(target.item, nights, rooms)
        : target.item.price
    : existingRecord?.baseAmount || 0;

  const taxesAndFees = target
    ? getTaxesAndFees(target.kind, baseAmount)
    : existingRecord?.taxesAndFees || 0;
  const grandTotal = baseAmount + taxesAndFees;
  const projectedBudgetLeft = activePlan.budget - (currentCommittedTotal + grandTotal);

  const handleToggleSeat = (code: string, occupied: boolean) => {
    if (occupied) return;
    setSelectedSeats((prev) => {
      if (prev.includes(code)) {
        return prev.filter((c) => c !== code);
      }
      if (prev.length >= seatCount) {
        return [...prev.slice(1), code];
      }
      return [...prev, code];
    });
  };

  const handleAdjustSeatCount = (next: number) => {
    const clamped = Math.max(1, Math.min(6, next));
    setSeatCount(clamped);
    setSelectedSeats((prev) => {
      if (prev.length > clamped) {
        return prev.slice(0, clamped);
      }
      const available = seatPool.filter((s) => !s.occupied && !prev.includes(s.code));
      return [...prev, ...available.slice(0, clamped - prev.length).map((s) => s.code)];
    });
  };

  const handleContinueToPayment = (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!passengerName.trim()) {
      setErrorMsg('Please enter the primary passenger or guest name.');
      return;
    }
    if (contactPhone.replace(/\D/g, '').length < 10) {
      setErrorMsg('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (target?.kind === 'transport' && selectedSeats.length !== seatCount) {
      setErrorMsg(`Please select exactly ${seatCount} seat${seatCount > 1 ? 's' : ''}.`);
      return;
    }
    if (target?.kind === 'stay' && checkOut <= checkIn) {
      setErrorMsg('Check-out date must be after check-in date.');
      return;
    }
    setStep('payment');
  };

  const formatCardInput = (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, 16);
    return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
  };

  const formatExpiryInput = (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, 4);
    if (digits.length <= 2) return digits;
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  };

  const handlePaySubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!target) return;
    setErrorMsg(null);

    let paymentSummary = '';
    if (paymentMethod === 'upi') {
      if (!upiId.trim() || !upiId.includes('@')) {
        setErrorMsg('Please enter a valid UPI ID (example: name@okaxis).');
        return;
      }
      paymentSummary = `UPI · ${upiApp} (${upiId.trim()})`;
    } else if (paymentMethod === 'card') {
      const digits = cardNumber.replace(/\D/g, '');
      if (digits.length < 12) {
        setErrorMsg('Please enter a valid card number.');
        return;
      }
      if (!/^\d{2}\/\d{2}$/.test(cardExpiry)) {
        setErrorMsg('Enter card expiry as MM/YY.');
        return;
      }
      if (cardCvv.replace(/\D/g, '').length < 3) {
        setErrorMsg('Enter a valid 3 or 4 digit CVV.');
        return;
      }
      paymentSummary = `Card •••• ${digits.slice(-4)}`;
    } else if (paymentMethod === 'netbanking') {
      paymentSummary = `Net Banking · ${selectedBank}`;
    } else {
      paymentSummary =
        target.kind === 'ride' ? 'Pay Driver After Ride (Cash/UPI)' : 'Pay at Property Check-in';
    }

    setIsProcessing(true);

    window.setTimeout(() => {
      const nowLabel = new Date().toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });

      const rideParts = target.kind === 'ride' ? target.item.route.split('→').map((s) => s.trim()) : [];

      const record: BookingRecord = {
        id: `bkg-${Date.now()}`,
        itemId: target.item.id,
        planId: activePlan.id,
        kind: target.kind,
        title: target.kind === 'ride' ? `${target.item.provider === 'uber' ? 'Uber' : 'Rapido'} — ${target.item.route}` : target.item.name,
        subtitle:
          target.kind === 'transport'
            ? target.item.comfortLabel || (target.item.mode === 'train' ? 'Express Train' : 'AC Bus')
            : target.kind === 'stay'
              ? `${target.item.location.split('·')[0].trim()} · ${target.item.ratingLabel}`
              : target.item.vehicleLabel,
        fromLocation:
          target.kind === 'transport'
            ? getBoardingPoint(activePlan.origin, target.item.mode)
            : target.kind === 'stay'
              ? target.item.location
              : rideParts[0] || target.item.route,
        toLocation:
          target.kind === 'transport'
            ? getDropPoint(activePlan.dest, target.item.mode)
            : target.kind === 'ride'
              ? rideParts[1] || ''
              : undefined,
        dateLabel:
          target.kind === 'transport'
            ? formatDateShort(travelDate)
            : target.kind === 'stay'
              ? `${formatDateShort(checkIn)} → ${formatDateShort(checkOut)}`
              : pickupTiming === 'now'
                ? 'Immediate Pickup'
                : formatDateShort(rideDate),
        scheduleLabel:
          target.kind === 'transport'
            ? target.item.schedule
            : target.kind === 'stay'
              ? 'Check-in 12:00 PM · Check-out 11:00 AM'
              : pickupTiming === 'now'
                ? `Driver arrives in ${target.item.distanceMeta.split('·').pop()?.trim() || '4 mins'}`
                : `Scheduled pickup at ${scheduledTime}`,
        quantityLabel:
          target.kind === 'transport'
            ? `${seatCount} ${target.item.mode === 'train' ? (seatCount > 1 ? 'Berths' : 'Berth') : seatCount > 1 ? 'Seats' : 'Seat'}`
            : target.kind === 'stay'
              ? `${rooms} ${rooms > 1 ? 'Rooms' : 'Room'} · ${nights} ${nights > 1 ? 'Nights' : 'Night'} · ${guests} ${guests > 1 ? 'Guests' : 'Guest'}`
              : target.item.distanceMeta.split('·')[0].trim(),
        selectedSeats: target.kind === 'transport' ? selectedSeats : undefined,
        checkIn: target.kind === 'stay' ? checkIn : undefined,
        checkOut: target.kind === 'stay' ? checkOut : undefined,
        nights: target.kind === 'stay' ? nights : undefined,
        rooms: target.kind === 'stay' ? rooms : undefined,
        guests: target.kind === 'stay' ? guests : undefined,
        pickupTiming:
          target.kind === 'ride'
            ? pickupTiming === 'now'
              ? 'Pickup now'
              : `${rideDate} at ${scheduledTime}`
            : undefined,
        passengerName: passengerName.trim(),
        contactPhone: contactPhone.trim(),
        contactEmail: contactEmail.trim(),
        baseAmount,
        taxesAndFees,
        totalAmount: grandTotal,
        paymentMethod,
        paymentSummary,
        referenceCode: generateReferenceCode(target.kind),
        bookedAt: nowLabel,
        providerUrl: official?.url,
        providerLabel: official?.label,
        status: 'confirmed',
      };

      setIsProcessing(false);
      setConfirmedRecord(record);
      setStep('confirmed');
      onConfirmBooking(record);
    }, 900);
  };

  const HeaderIcon =
    target?.kind === 'transport'
      ? target.item.mode === 'train'
        ? TrainFront
        : Bus
      : target?.kind === 'stay'
        ? Hotel
        : target?.kind === 'ride'
          ? Car
          : CheckCircle2;

  const headerTitle =
    step === 'confirmed'
      ? 'Booking Confirmed'
      : target?.kind === 'transport'
        ? target.item.name
        : target?.kind === 'stay'
          ? target.item.name
          : target?.kind === 'ride'
            ? `${target.item.provider === 'uber' ? 'Uber' : 'Rapido'} · ${target.item.route}`
            : 'Booking Details';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[92vh] bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-t-2xl sm:rounded-xl flex flex-col overflow-hidden shadow-xl">
        {/* Modal Header */}
        <header className="px-4 py-3.5 border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-3 shrink-0 bg-light-surface dark:bg-dark-surface">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded bg-light-secondary-container dark:bg-dark-secondary-container text-light-primary dark:text-dark-primary shrink-0">
              {step === 'confirmed' ? (
                <CheckCircle2 className="w-4.5 h-4.5" aria-hidden="true" />
              ) : (
                <HeaderIcon className="w-4.5 h-4.5" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <h2
                id="booking-modal-title"
                className="font-headline text-[16px] leading-[20px] font-bold text-light-on-surface dark:text-dark-on-surface truncate"
              >
                {headerTitle}
              </h2>
              <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                {step === 'details'
                  ? 'Step 1 of 2 · Review trip details & choose options'
                  : step === 'payment'
                    ? 'Step 2 of 2 · Complete payment'
                    : confirmedRecord
                      ? `Ref ${confirmedRecord.referenceCode} · Saved to My Bookings`
                      : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking dialog"
            className="w-8 h-8 inline-flex items-center justify-center rounded-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors shrink-0"
          >
            <X className="w-4.5 h-4.5" aria-hidden="true" />
          </button>
        </header>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4">
          {step === 'details' && target ? (
            <form id="booking-details-form" onSubmit={handleContinueToPayment} className="flex flex-col gap-4">
              {/* Route / Item Summary Box */}
              <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-3 flex flex-col gap-2">
                {target.kind === 'transport' ? (
                  <>
                    <div className="flex items-center justify-between gap-2 text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                      <span className="truncate">{activePlan.origin}</span>
                      <ArrowRight className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true" />
                      <span className="truncate">{activePlan.dest}</span>
                    </div>
                    <div className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant flex flex-col gap-0.5">
                      <span>Boarding: {getBoardingPoint(activePlan.origin, target.item.mode)}</span>
                      <span>Drop-off: {getDropPoint(activePlan.dest, target.item.mode)}</span>
                      <span>Timing: {target.item.schedule}</span>
                    </div>
                  </>
                ) : target.kind === 'stay' ? (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-title text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                          {target.item.location}
                        </p>
                        <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                          {target.item.ratingLabel} · {target.item.comfortLabel} · Check-in 12:00 PM
                        </p>
                      </div>
                      <span className="font-mono text-[13px] font-semibold tabular-nums text-light-primary dark:text-dark-primary shrink-0">
                        {formatINR(target.item.pricePerNight)}/nt
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-title text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                        {target.item.route}
                      </p>
                      <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                        {target.item.vehicleLabel} · {target.item.distanceMeta}
                      </p>
                    </div>
                    <span className="font-mono text-[13px] font-semibold tabular-nums text-light-primary dark:text-dark-primary shrink-0">
                      {formatINR(target.item.price)}
                    </span>
                  </div>
                )}
              </div>

              {/* Transport Controls: Date + Seats + Seat Map */}
              {target.kind === 'transport' ? (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                        Journey Date
                      </span>
                      <input
                        type="date"
                        value={travelDate}
                        onChange={(e) => setTravelDate(e.target.value)}
                        className="w-full rounded px-2.5 py-2 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-[13px] focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
                      />
                    </label>

                    <div className="flex flex-col gap-1">
                      <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                        {target.item.mode === 'train' ? 'Passengers / Berths' : 'Passengers / Seats'}
                      </span>
                      <div className="flex items-center justify-between rounded px-2 py-1.5 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant min-h-[38px]">
                        <button
                          type="button"
                          aria-label="Decrease seats"
                          disabled={seatCount <= 1}
                          onClick={() => handleAdjustSeatCount(seatCount - 1)}
                          className="w-7 h-7 inline-flex items-center justify-center rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant disabled:opacity-40"
                        >
                          <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <span className="font-mono text-[14px] font-semibold tabular-nums">
                          {seatCount}
                        </span>
                        <button
                          type="button"
                          aria-label="Increase seats"
                          disabled={seatCount >= 6}
                          onClick={() => handleAdjustSeatCount(seatCount + 1)}
                          className="w-7 h-7 inline-flex items-center justify-center rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant disabled:opacity-40"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Seat / Berth Picker */}
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                        Select {seatCount} {target.item.mode === 'train' ? 'Berth(s)' : 'Seat(s)'}
                      </span>
                      <span className="font-mono text-[12px] text-light-primary dark:text-dark-primary">
                        {selectedSeats.length > 0 ? selectedSeats.join(', ') : 'None selected'}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {seatPool.map((seat) => {
                        const isSelected = selectedSeats.includes(seat.code);
                        return (
                          <button
                            key={seat.code}
                            type="button"
                            disabled={seat.occupied}
                            onClick={() => handleToggleSeat(seat.code, seat.occupied)}
                            className={`p-2 rounded border text-left transition-colors text-[12px] ${
                              seat.occupied
                                ? 'bg-light-surface-container dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant opacity-50 cursor-not-allowed line-through'
                                : isSelected
                                  ? 'bg-light-primary dark:bg-dark-primary border-light-primary dark:border-dark-primary text-light-on-primary dark:text-dark-on-primary'
                                  : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary'
                            }`}
                          >
                            <span className="block font-mono font-semibold">{seat.code}</span>
                            <span className="block text-[10px] opacity-85 truncate">
                              {seat.occupied ? 'Booked' : seat.deck}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              ) : null}

              {/* Stay Controls */}
              {target.kind === 'stay' ? (
                <div className="flex flex-col gap-3">
                  <div className="grid grid-cols-2 gap-3">
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                        Check-in Date
                      </span>
                      <input
                        type="date"
                        value={checkIn}
                        onChange={(e) => setCheckIn(e.target.value)}
                        className="w-full rounded px-2.5 py-2 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-[13px]"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                        Check-out Date
                      </span>
                      <input
                        type="date"
                        value={checkOut}
                        onChange={(e) => setCheckOut(e.target.value)}
                        className="w-full rounded px-2.5 py-2 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-[13px]"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1">
                      <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                        Rooms ({nights} {nights > 1 ? 'Nights' : 'Night'})
                      </span>
                      <div className="flex items-center justify-between rounded px-2 py-1.5 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant min-h-[38px]">
                        <button
                          type="button"
                          aria-label="Decrease rooms"
                          disabled={rooms <= 1}
                          onClick={() => setRooms((r) => Math.max(1, r - 1))}
                          className="w-7 h-7 inline-flex items-center justify-center rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant disabled:opacity-40"
                        >
                          <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <span className="font-mono text-[14px] font-semibold tabular-nums">{rooms}</span>
                        <button
                          type="button"
                          aria-label="Increase rooms"
                          disabled={rooms >= 5}
                          onClick={() => setRooms((r) => Math.min(5, r + 1))}
                          className="w-7 h-7 inline-flex items-center justify-center rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant disabled:opacity-40"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1">
                      <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                        Guests
                      </span>
                      <div className="flex items-center justify-between rounded px-2 py-1.5 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant min-h-[38px]">
                        <button
                          type="button"
                          aria-label="Decrease guests"
                          disabled={guests <= 1}
                          onClick={() => setGuests((g) => Math.max(1, g - 1))}
                          className="w-7 h-7 inline-flex items-center justify-center rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant disabled:opacity-40"
                        >
                          <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <span className="font-mono text-[14px] font-semibold tabular-nums">{guests}</span>
                        <button
                          type="button"
                          aria-label="Increase guests"
                          disabled={guests >= 12}
                          onClick={() => setGuests((g) => Math.min(12, g + 1))}
                          className="w-7 h-7 inline-flex items-center justify-center rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant disabled:opacity-40"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}

              {/* Ride Controls */}
              {target.kind === 'ride' ? (
                <div className="flex flex-col gap-3">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPickupTiming('now')}
                      className={`px-3 py-2 rounded border font-label text-[12px] font-semibold transition-colors ${
                        pickupTiming === 'now'
                          ? 'bg-light-primary dark:bg-dark-primary border-light-primary dark:border-dark-primary text-light-on-primary dark:text-dark-on-primary'
                          : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface'
                      }`}
                    >
                      Pickup Now (ETA ~5m)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPickupTiming('scheduled')}
                      className={`px-3 py-2 rounded border font-label text-[12px] font-semibold transition-colors ${
                        pickupTiming === 'scheduled'
                          ? 'bg-light-primary dark:bg-dark-primary border-light-primary dark:border-dark-primary text-light-on-primary dark:text-dark-on-primary'
                          : 'bg-light-surface-container-low dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface'
                      }`}
                    >
                      Schedule for Later
                    </button>
                  </div>

                  {pickupTiming === 'scheduled' ? (
                    <div className="grid grid-cols-2 gap-3">
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-[12px] font-semibold">Pickup Date</span>
                        <input
                          type="date"
                          value={rideDate}
                          onChange={(e) => setRideDate(e.target.value)}
                          className="rounded px-2.5 py-2 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-[13px]"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-[12px] font-semibold">Pickup Time</span>
                        <input
                          type="time"
                          value={scheduledTime}
                          onChange={(e) => setScheduledTime(e.target.value)}
                          className="rounded px-2.5 py-2 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-[13px]"
                        />
                      </label>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* Passenger / Guest Contact Info */}
              <div className="flex flex-col gap-2.5 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
                <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  {target.kind === 'stay' ? 'Primary Guest Details' : 'Passenger Details'}
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="flex flex-col gap-1">
                    <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Full Name *
                    </span>
                    <input
                      type="text"
                      required
                      value={passengerName}
                      onChange={(e) => setPassengerName(e.target.value)}
                      placeholder="Your full name"
                      className="rounded px-2.5 py-2 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface text-[13px]"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Mobile Number *
                    </span>
                    <input
                      type="tel"
                      required
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      placeholder="+91 98450 12345"
                      className="rounded px-2.5 py-2 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface text-[13px] font-mono tabular-nums"
                    />
                  </label>
                </div>
                <label className="flex flex-col gap-1">
                  <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Email for Ticket Copy (optional)
                  </span>
                  <input
                    type="email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="rounded px-2.5 py-2 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface text-[13px]"
                  />
                </label>
              </div>

              {/* Fare Summary */}
              <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-3 flex flex-col gap-1.5 text-[13px]">
                <div className="flex items-center justify-between text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span>
                    Base Fare (
                    {target.kind === 'transport'
                      ? `${seatCount} × ${formatINR(target.item.price)}`
                      : target.kind === 'stay'
                        ? `${rooms} rm × ${nights} nt × ${formatINR(target.item.pricePerNight)}`
                        : '1 ride'}
                    )
                  </span>
                  <span className="font-mono tabular-nums">{formatINR(baseAmount)}</span>
                </div>
                <div className="flex items-center justify-between text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span>{target.kind === 'stay' ? 'Taxes & GST (12%)' : target.kind === 'transport' ? 'Booking Fee & GST (5%)' : 'Platform Fee'}</span>
                  <span className="font-mono tabular-nums">{formatINR(taxesAndFees)}</span>
                </div>
                <div className="flex items-center justify-between pt-1.5 mt-0.5 border-t border-light-outline-variant dark:border-dark-outline-variant font-semibold text-light-on-surface dark:text-dark-on-surface">
                  <span>Total Payable</span>
                  <span className="font-mono text-[15px] tabular-nums text-light-primary dark:text-dark-primary">
                    {formatINR(grandTotal)}
                  </span>
                </div>
              </div>

              {errorMsg ? (
                <p role="alert" className="px-3 py-2 rounded bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-[12px] font-semibold">
                  {errorMsg}
                </p>
              ) : null}
            </form>
          ) : null}

          {step === 'payment' && target ? (
            <form id="booking-payment-form" onSubmit={handlePaySubmit} className="flex flex-col gap-4">
              {/* Mini Summary */}
              <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-title text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                    {target.kind === 'ride' ? target.item.route : target.item.name}
                  </p>
                  <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                    {target.kind === 'transport'
                      ? `${formatDateShort(travelDate)} · ${selectedSeats.join(', ')}`
                      : target.kind === 'stay'
                        ? `${formatDateShort(checkIn)} → ${formatDateShort(checkOut)} · ${rooms} rm`
                        : pickupTiming === 'now'
                          ? 'Immediate pickup'
                          : `${formatDateShort(rideDate)} at ${scheduledTime}`}
                  </p>
                </div>
                <span className="font-mono text-[16px] font-semibold tabular-nums text-light-primary dark:text-dark-primary shrink-0">
                  {formatINR(grandTotal)}
                </span>
              </div>

              {/* Payment Method Tabs */}
              <div className="flex flex-col gap-2">
                <span className="font-label text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Select Payment Method
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'upi' as const, label: 'UPI / QR', Icon: Smartphone },
                    { id: 'card' as const, label: 'Credit / Debit Card', Icon: CreditCard },
                    { id: 'netbanking' as const, label: 'Net Banking', Icon: Landmark },
                    ...(target.kind === 'ride' || target.kind === 'stay'
                      ? [
                          {
                            id: 'pay_later' as const,
                            label: target.kind === 'ride' ? 'Pay Driver Later' : 'Pay at Property',
                            Icon: Wallet,
                          },
                        ]
                      : []),
                  ].map(({ id, label, Icon }) => {
                    const active = paymentMethod === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setPaymentMethod(id);
                          setErrorMsg(null);
                        }}
                        className={`flex items-center gap-2 px-3 py-2.5 rounded border text-left transition-colors ${
                          active
                            ? 'bg-light-secondary-container dark:bg-dark-secondary-container border-light-primary dark:border-dark-primary text-light-on-secondary-container dark:text-dark-on-secondary-container'
                            : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span className="font-label text-[12px] font-semibold leading-tight">{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Payment Inputs */}
              {paymentMethod === 'upi' ? (
                <div className="flex flex-col gap-2.5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant p-3">
                  <div className="flex items-center gap-1.5">
                    {['GPay', 'PhonePe', 'Paytm', 'BHIM'].map((app) => (
                      <button
                        key={app}
                        type="button"
                        onClick={() => setUpiApp(app)}
                        className={`px-2.5 py-1 rounded text-[12px] font-label font-semibold transition-colors ${
                          upiApp === app
                            ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                            : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        {app}
                      </button>
                    ))}
                  </div>
                  <label className="flex flex-col gap-1">
                    <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Enter UPI ID
                    </span>
                    <input
                      type="text"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="yourname@okaxis"
                      className="rounded px-2.5 py-2 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[13px]"
                    />
                  </label>
                </div>
              ) : null}

              {paymentMethod === 'card' ? (
                <div className="flex flex-col gap-2.5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant p-3">
                  <label className="flex flex-col gap-1">
                    <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Card Number
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(formatCardInput(e.target.value))}
                      placeholder="4242 4242 4242 4242"
                      className="rounded px-2.5 py-2 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[13px] tabular-nums"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="flex flex-col gap-1">
                      <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Expiry (MM/YY)
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={cardExpiry}
                        onChange={(e) => setCardExpiry(formatExpiryInput(e.target.value))}
                        placeholder="08/29"
                        className="rounded px-2.5 py-2 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[13px] tabular-nums"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        CVV
                      </span>
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={cardCvv}
                        onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        placeholder="•••"
                        className="rounded px-2.5 py-2 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[13px] tabular-nums"
                      />
                    </label>
                  </div>
                  <label className="flex flex-col gap-1">
                    <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Name on Card
                    </span>
                    <input
                      type="text"
                      value={cardName}
                      onChange={(e) => setCardName(e.target.value)}
                      placeholder={passengerName || 'Cardholder Name'}
                      className="rounded px-2.5 py-2 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-[13px]"
                    />
                  </label>
                </div>
              ) : null}

              {paymentMethod === 'netbanking' ? (
                <div className="rounded-md border border-light-outline-variant dark:border-dark-outline-variant p-3">
                  <label className="flex flex-col gap-1">
                    <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Choose Bank
                    </span>
                    <select
                      value={selectedBank}
                      onChange={(e) => setSelectedBank(e.target.value)}
                      className="rounded px-2.5 py-2 bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-[13px]"
                    >
                      <option>HDFC Bank</option>
                      <option>State Bank of India</option>
                      <option>ICICI Bank</option>
                      <option>Axis Bank</option>
                      <option>Kotak Mahindra Bank</option>
                    </select>
                  </label>
                </div>
              ) : null}

              {paymentMethod === 'pay_later' ? (
                <p className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-3 font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Reserve now with ₹0 charged today. Pay {formatINR(grandTotal)} directly{' '}
                  {target.kind === 'ride' ? 'to the driver when your ride ends.' : 'at the property during check-in.'}
                </p>
              ) : null}

              {/* Budget Impact Notice */}
              <div className="flex items-center justify-between gap-2 text-[12px] px-3 py-2 rounded bg-light-surface-container-low dark:bg-dark-surface-container">
                <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Remaining budget after this booking
                </span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    projectedBudgetLeft < 0
                      ? 'text-light-error dark:text-dark-error'
                      : 'text-success dark:text-dark-primary'
                  }`}
                >
                  {projectedBudgetLeft < 0
                    ? `-${formatINR(Math.abs(projectedBudgetLeft))}`
                    : formatINR(projectedBudgetLeft)}
                </span>
              </div>

              {/* Honest Demo Disclaimer */}
              <div className="flex items-start gap-2 rounded-md bg-light-surface-container dark:bg-dark-surface-container p-2.5 text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <ShieldCheck className="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0 mt-0.5" aria-hidden="true" />
                <div className="min-w-0">
                  <p>
                    Demo in-app checkout: confirms your booking &amp; receipt locally with no real payment charged. No card details are saved.
                  </p>
                  {official ? (
                    <a
                      href={official.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 mt-1 text-light-primary dark:text-dark-primary font-label font-semibold hover:underline"
                    >
                      <span>Prefer live booking? {official.label}</span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  ) : null}
                </div>
              </div>

              {errorMsg ? (
                <p role="alert" className="px-3 py-2 rounded bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-[12px] font-semibold">
                  {errorMsg}
                </p>
              ) : null}
            </form>
          ) : null}

          {step === 'confirmed' && confirmedRecord ? (
            <div className="flex flex-col gap-4">
              <div className="rounded-md bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container p-3.5 flex items-center justify-between gap-2">
                <div>
                  <span className="block font-label text-[11px] font-semibold opacity-80">
                    Reference / PNR
                  </span>
                  <span className="font-mono text-[18px] font-bold tabular-nums">
                    {confirmedRecord.referenceCode}
                  </span>
                </div>
                <span className="px-2.5 py-1 rounded-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-success dark:text-dark-primary font-label text-[12px] font-semibold">
                  Confirmed ✓
                </span>
              </div>

              <div className="rounded-md border border-light-outline-variant dark:border-dark-outline-variant p-3.5 flex flex-col gap-2.5 text-[13px]">
                <div>
                  <p className="font-title text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                    {confirmedRecord.title}
                  </p>
                  <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {confirmedRecord.subtitle}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant text-[12px]">
                  <div className="flex items-start gap-2">
                    <MapPin className="w-3.5 h-3.5 text-light-primary dark:text-dark-primary shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {confirmedRecord.toLocation ? 'From → To: ' : 'Location: '}
                      </span>
                      <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
                        {confirmedRecord.toLocation
                          ? `${confirmedRecord.fromLocation} → ${confirmedRecord.toLocation}`
                          : confirmedRecord.fromLocation}
                      </span>
                    </div>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">Date</span>
                    <span className="font-medium text-right">{confirmedRecord.dateLabel}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">Schedule</span>
                    <span className="font-medium text-right">{confirmedRecord.scheduleLabel}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">Allocation</span>
                    <span className="font-medium text-right">{confirmedRecord.quantityLabel}</span>
                  </div>
                  {confirmedRecord.selectedSeats?.length ? (
                    <div className="flex justify-between gap-2">
                      <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">Seats / Berths</span>
                      <span className="font-mono font-semibold text-right text-light-primary dark:text-dark-primary">
                        {confirmedRecord.selectedSeats.join(', ')}
                      </span>
                    </div>
                  ) : null}
                  <div className="flex justify-between gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
                    <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">Passenger / Guest</span>
                    <span className="font-medium text-right">{confirmedRecord.passengerName}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">Contact</span>
                    <span className="font-mono text-right">{confirmedRecord.contactPhone}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">Payment</span>
                    <span className="font-medium text-right">{confirmedRecord.paymentSummary}</span>
                  </div>
                  <div className="flex justify-between gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant text-[14px] font-semibold">
                    <span>Total Paid</span>
                    <span className="font-mono tabular-nums text-light-primary dark:text-dark-primary">
                      {formatINR(confirmedRecord.totalAmount)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => downloadReceipt(confirmedRecord)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant font-label text-[12px] font-semibold min-h-[38px]"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Download Ticket</span>
                </button>
                {official ? (
                  <a
                    href={official.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-light-surface-container dark:bg-dark-surface-container text-light-primary dark:text-dark-primary border border-light-outline-variant dark:border-dark-outline-variant font-label text-[12px] font-semibold min-h-[38px]"
                  >
                    <span>{official.label}</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                ) : null}
              </div>

              <button
                type="button"
                onClick={() => {
                  onCancelBooking(confirmedRecord.id, confirmedRecord.title);
                  onClose();
                }}
                className="text-center font-label text-[12px] font-semibold text-light-error dark:text-dark-error hover:underline py-1"
              >
                Cancel this booking
              </button>
            </div>
          ) : null}
        </div>

        {/* Sticky Footer CTA */}
        <footer className="px-4 py-3 border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface shrink-0 flex items-center justify-between gap-2.5">
          {step === 'details' ? (
            <>
              <div className="min-w-0">
                <span className="block font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Total Fare
                </span>
                <span className="font-mono text-[16px] font-bold tabular-nums text-light-primary dark:text-dark-primary">
                  {formatINR(grandTotal)}
                </span>
              </div>
              <button
                type="submit"
                form="booking-details-form"
                className="px-5 py-2.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container transition-colors font-label text-[13px] font-semibold whitespace-nowrap min-h-[42px]"
              >
                Continue to Pay
              </button>
            </>
          ) : step === 'payment' ? (
            <>
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => {
                  setErrorMsg(null);
                  setStep('details');
                }}
                className="px-4 py-2.5 rounded bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant font-label text-[13px] font-semibold min-h-[42px] disabled:opacity-50"
              >
                Back
              </button>
              <button
                type="submit"
                form="booking-payment-form"
                disabled={isProcessing}
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container transition-colors font-label text-[13px] font-semibold whitespace-nowrap min-h-[42px] disabled:opacity-75"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Confirming booking...</span>
                  </>
                ) : (
                  <span>
                    {paymentMethod === 'pay_later'
                      ? 'Confirm Reservation'
                      : `Pay ${formatINR(grandTotal)}`}
                  </span>
                )}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant font-label text-[13px] font-semibold min-h-[42px]"
              >
                Done
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onViewAllBookings();
                }}
                className="flex-1 px-5 py-2.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container transition-colors font-label text-[13px] font-semibold min-h-[42px]"
              >
                View My Bookings
              </button>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}
