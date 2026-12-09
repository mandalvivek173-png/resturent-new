import type { DiningTable, DiscountType, OrderLineItem, Reservation } from '../types';

export function todayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function dateOffsetString(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function generateCode(prefix: string): string {
  const tsPart = Date.now().toString().slice(-5);
  const randPart = Math.floor(100 + Math.random() * 900);
  return `${prefix}-${tsPart}${randPart}`;
}

export function generateDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function formatCurrency(amount: number, symbol = '₹'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const locale = symbol === '₹' || symbol.startsWith('Rs') ? 'en-IN' : 'en-US';
  return `${symbol}${safe.toLocaleString(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDisplayDate(dateStr: string): string {
  if (!dateStr) return '—';
  const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatTime12h(time24: string): string {
  if (!time24 || !time24.includes(':')) return time24 || '—';
  const [hStr, mStr] = time24.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return time24;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function formatDateTime(isoStr: string): string {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function timeToMinutes(time24: string): number {
  const [h, m] = time24.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export interface SlotLike {
  id: string;
  tableId: string;
  tableNumber: string;
  reservationDate: string;
  reservationTime: string;
  durationMinutes: number;
  status: Reservation['status'];
  customerName?: string;
}

/**
 * Checks whether a proposed reservation time slot overlaps with an existing
 * non-cancelled, non-completed reservation on the same table and date.
 */
export function hasTimeSlotOverlap<T extends SlotLike>(
  reservations: T[],
  tableId: string,
  reservationDate: string,
  reservationTime: string,
  durationMinutes: number,
  excludeReservationDocId?: string
): T | null {
  const newStart = timeToMinutes(reservationTime);
  const newEnd = newStart + Math.max(30, durationMinutes);

  for (const res of reservations) {
    if (excludeReservationDocId && res.id === excludeReservationDocId) continue;
    if (res.tableId !== tableId) continue;
    if (res.reservationDate !== reservationDate) continue;
    if (res.status === 'Cancelled' || res.status === 'Completed') continue;

    const existingStart = timeToMinutes(res.reservationTime);
    const existingEnd = existingStart + Math.max(30, res.durationMinutes || 90);

    // Overlap condition: [newStart, newEnd) intersects [existingStart, existingEnd)
    if (newStart < existingEnd && existingStart < newEnd) {
      return res;
    }
  }
  return null;
}

/**
 * Returns only tables that are:
 * 1) Not under Maintenance
 * 2) Have capacity >= guests
 * 3) Have zero overlapping active reservations for the chosen date & time slot
 */
export function getAvailableTablesForSlot<T extends SlotLike>(
  tables: DiningTable[],
  reservations: T[],
  reservationDate: string,
  reservationTime: string,
  guests: number,
  durationMinutes: number,
  excludeReservationDocId?: string
): DiningTable[] {
  return tables
    .filter((table) => {
      if (table.status === 'Maintenance') return false;
      if (table.capacity < guests) return false;
      const conflict = hasTimeSlotOverlap(
        reservations,
        table.id,
        reservationDate,
        reservationTime,
        durationMinutes,
        excludeReservationDocId
      );
      return conflict === null;
    })
    .sort((a, b) => a.capacity - b.capacity || a.tableNumber.localeCompare(b.tableNumber));
}

export function roundMoney(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function calculateOrderTotals(items: OrderLineItem[], taxRate: number) {
  const subtotal = roundMoney(items.reduce((sum, item) => sum + item.price * item.quantity, 0));
  const tax = roundMoney(subtotal * (taxRate / 100));
  const grandTotal = roundMoney(subtotal + tax);
  return { subtotal, tax, grandTotal };
}

export function calculateBillTotals(
  subtotal: number,
  taxRate: number,
  discountType: DiscountType,
  discountValue: number
) {
  const cleanDiscountVal = Math.max(0, Number.isFinite(discountValue) ? discountValue : 0);
  const rawDiscount =
    discountType === 'percent'
      ? subtotal * (Math.min(100, cleanDiscountVal) / 100)
      : Math.min(subtotal, cleanDiscountVal);
  const discountAmount = roundMoney(Math.min(subtotal, rawDiscount));
  const taxableBase = Math.max(0, roundMoney(subtotal - discountAmount));
  const tax = roundMoney(taxableBase * (taxRate / 100));
  const grandTotal = roundMoney(taxableBase + tax);
  return { discountAmount, tax, grandTotal };
}

export function clampText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function generateTimeSlots(openTime = '11:00', closeTime = '23:00', stepMinutes = 30): string[] {
  const start = timeToMinutes(openTime);
  const end = Math.max(start + 60, timeToMinutes(closeTime));
  const slots: string[] = [];
  for (let m = start; m <= end - 30; m += stepMinutes) {
    const hh = String(Math.floor(m / 60)).padStart(2, '0');
    const mm = String(m % 60).padStart(2, '0');
    slots.push(`${hh}:${mm}`);
  }
  return slots;
}
