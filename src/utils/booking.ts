import type { BookingRecord, BookingTarget, OnlineStayOption, TransportOption } from '../types/travel';

export function getTomorrowISO(offsetDays = 1): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDateShort(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function diffDaysISO(checkIn: string, checkOut: string): number {
  const start = new Date(`${checkIn}T00:00:00`).getTime();
  const end = new Date(`${checkOut}T00:00:00`).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return 1;
  return Math.max(1, Math.round((end - start) / (1000 * 60 * 60 * 24)));
}

export function generateSeatPool(item: TransportOption): { code: string; deck: string; occupied: boolean }[] {
  const isTrain = item.mode === 'train';
  if (isTrain) {
    return [
      { code: 'B2-17 LB', deck: 'Lower Berth', occupied: false },
      { code: 'B2-18 MB', deck: 'Middle Berth', occupied: true },
      { code: 'B2-19 UB', deck: 'Upper Berth', occupied: false },
      { code: 'B2-20 LB', deck: 'Lower Berth', occupied: false },
      { code: 'B2-21 MB', deck: 'Middle Berth', occupied: false },
      { code: 'B2-22 UB', deck: 'Upper Berth', occupied: true },
      { code: 'B2-23 SL', deck: 'Side Lower', occupied: false },
      { code: 'B2-24 SU', deck: 'Side Upper', occupied: false },
      { code: 'B2-25 LB', deck: 'Lower Berth', occupied: false },
      { code: 'B2-26 MB', deck: 'Middle Berth', occupied: false },
      { code: 'B2-27 UB', deck: 'Upper Berth', occupied: true },
      { code: 'B2-28 LB', deck: 'Lower Berth', occupied: false },
    ];
  }
  return [
    { code: 'L1', deck: 'Lower · Single', occupied: true },
    { code: 'L2', deck: 'Lower · Window', occupied: false },
    { code: 'L3', deck: 'Lower · Aisle', occupied: false },
    { code: 'L4', deck: 'Lower · Single', occupied: false },
    { code: 'L5', deck: 'Lower · Window', occupied: true },
    { code: 'L6', deck: 'Lower · Aisle', occupied: false },
    { code: 'U1', deck: 'Upper · Single', occupied: false },
    { code: 'U2', deck: 'Upper · Window', occupied: false },
    { code: 'U3', deck: 'Upper · Aisle', occupied: true },
    { code: 'U4', deck: 'Upper · Single', occupied: false },
    { code: 'U5', deck: 'Upper · Window', occupied: false },
    { code: 'U6', deck: 'Upper · Aisle', occupied: false },
  ];
}

export function getBoardingPoint(origin: string, mode: 'bus' | 'train'): string {
  const o = origin.trim() || 'City Center';
  if (o.toLowerCase().includes('bengaluru') || o.toLowerCase().includes('bangalore')) {
    return mode === 'train' ? 'KSR Bengaluru Junction (SBC)' : 'Kempegowda Bus Stand (Majestic)';
  }
  return mode === 'train' ? `${o} Railway Station` : `${o} Central Bus Stand`;
}

export function getDropPoint(dest: string, mode: 'bus' | 'train'): string {
  const d = dest.trim() || 'Destination';
  if (d.toLowerCase().includes('pondicherry') || d.toLowerCase().includes('puducherry')) {
    return mode === 'train' ? 'Puducherry Railway Station (PDY)' : 'Pondicherry New Bus Stand';
  }
  if (d.toLowerCase().includes('mysuru') || d.toLowerCase().includes('mysore')) {
    return mode === 'train' ? 'Mysuru Junction (MYS)' : 'Mysuru Suburban Bus Stand';
  }
  return mode === 'train' ? `${d} Railway Station` : `${d} Central Bus Stand`;
}

export function getOfficialProvider(target: BookingTarget): { label: string; url: string } {
  if (target.kind === 'transport') {
    if (target.item.mode === 'train') {
      return { label: 'Open IRCTC', url: 'https://www.irctc.co.in/nget/train-search' };
    }
    if (target.item.name.toLowerCase().includes('ksrtc')) {
      return { label: 'Open KSRTC', url: 'https://ksrtc.in/' };
    }
    return { label: 'Open redBus', url: 'https://www.redbus.in/' };
  }
  if (target.kind === 'stay') {
    return {
      label: 'Find on Maps',
      url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(target.item.name + ' ' + target.item.location.split('·')[0])}`,
    };
  }
  if (target.item.provider === 'uber') {
    return { label: 'Open Uber', url: 'https://m.uber.com/' };
  }
  return { label: 'Open Rapido', url: 'https://www.rapido.bike/' };
}

export function generateReferenceCode(kind: 'transport' | 'stay' | 'ride'): string {
  const prefix = kind === 'transport' ? 'RLT' : kind === 'stay' ? 'RLS' : 'RLR';
  const num = Math.floor(100000 + Math.random() * 899999);
  return `${prefix}-${num}`;
}

export function getStayBaseTotal(stay: OnlineStayOption, nights: number, rooms: number): number {
  return stay.pricePerNight * Math.max(1, nights) * Math.max(1, rooms);
}

export function getTaxesAndFees(kind: 'transport' | 'stay' | 'ride', baseAmount: number): number {
  if (kind === 'transport') return Math.round(baseAmount * 0.05);
  if (kind === 'stay') return Math.round(baseAmount * 0.12);
  return 0;
}

export function buildReceiptText(record: BookingRecord): string {
  const lines = [
    'ROAMLEDGER BOOKING CONFIRMATION',
    '================================',
    `Reference / PNR : ${record.referenceCode}`,
    `Status          : CONFIRMED`,
    `Category        : ${record.kind.toUpperCase()}`,
    `Item            : ${record.title}`,
    `Details         : ${record.subtitle}`,
    `From            : ${record.fromLocation}`,
    record.toLocation ? `To              : ${record.toLocation}` : null,
    `Date            : ${record.dateLabel}`,
    `Schedule        : ${record.scheduleLabel}`,
    `Allocation      : ${record.quantityLabel}`,
    record.selectedSeats?.length ? `Seats / Berths  : ${record.selectedSeats.join(', ')}` : null,
    '',
    `Passenger/Guest : ${record.passengerName}`,
    `Phone           : ${record.contactPhone}`,
    record.contactEmail ? `Email           : ${record.contactEmail}` : null,
    '',
    `Base Fare       : Rs. ${record.baseAmount.toLocaleString('en-IN')}`,
    `Taxes & Fees    : Rs. ${record.taxesAndFees.toLocaleString('en-IN')}`,
    `Total Amount    : Rs. ${record.totalAmount.toLocaleString('en-IN')}`,
    `Payment Method  : ${record.paymentSummary}`,
    `Booked At       : ${record.bookedAt}`,
    '================================',
    'Generated by RoamLedger (Demo Checkout - No live payment charged)',
  ].filter((line): line is string => line !== null);

  return lines.join('\n');
}

export function downloadReceipt(record: BookingRecord): void {
  const text = buildReceiptText(record);
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${record.referenceCode}.txt`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
