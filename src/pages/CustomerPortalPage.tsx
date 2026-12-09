import React, { useMemo, useState } from 'react';
import {
  UtensilsCrossed,
  CalendarClock,
  ShoppingBag,
  Receipt,
  ClipboardList,
  LogOut,
  Plus,
  Minus,
  Trash2,
  CreditCard,
  Smartphone,
  CheckCircle2,
  Download,
  Printer,
  ShieldCheck,
  Users,
  MapPin,
  Search,
  AlertCircle,
  LayoutDashboard,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { useToast } from '../context/ToastContext';
import {
  MENU_CATEGORIES,
  type Bill,
  type MenuCategory,
  type MenuItem,
  type OrderLineItem,
  type PaymentMethod,
  type Reservation,
} from '../types';
import {
  calculateOrderTotals,
  formatCurrency,
  formatDateTime,
  formatDisplayDate,
  formatTime12h,
  generateTimeSlots,
  getAvailableTablesForSlot,
  roundMoney,
  todayDateString,
} from '../utils/helpers';
import { downloadInvoicePdf } from '../utils/invoicePdf';
import { ConfirmDialog, Modal } from '../components/Modal';
import { StatusText } from '../components/StatusText';

type CustomerTab = 'reserve' | 'order' | 'activity' | 'bills';
type OnlineMethod = Extract<PaymentMethod, 'UPI' | 'Credit Card' | 'Debit Card'>;

const ONLINE_METHODS: Array<{ id: OnlineMethod; label: string; placeholder: string }> = [
  { id: 'UPI', label: 'UPI Payment', placeholder: 'e.g., name@okaxis or 9876543210@upi' },
  { id: 'Credit Card', label: 'Credit Card', placeholder: 'Cardholder name or last 4 digits' },
  { id: 'Debit Card', label: 'Debit Card', placeholder: 'Cardholder name or last 4 digits' },
];

export function CustomerPortalPage() {
  const {
    firebaseUser,
    userProfile,
    isAdmin,
    isStaffOrAdmin,
    setActivePortalMode,
    logout,
    customers,
    tables,
    reservations,
    reservationSlots,
    menuItems,
    orders,
    bills,
    payments,
    settings,
    ensureSelfCustomerRecord,
    createReservation,
    updateReservationStatus,
    placeCustomerFoodOrder,
    recordPayment,
  } = useAppData();
  const { notify } = useToast();

  const [activeTab, setActiveTab] = useState<CustomerTab>('reserve');
  const sym = settings.currencySymbol || '₹';
  const taxRate = settings.defaultTaxRate ?? 5;

  // Filter own records (useful when an Admin is previewing Customer Mode)
  const myUid = firebaseUser?.uid || '';
  const myCustomerProfile = useMemo(
    () => customers.find((c) => c.createdBy === myUid) || null,
    [customers, myUid]
  );
  const myReservations = useMemo(
    () => reservations.filter((r) => r.createdBy === myUid),
    [reservations, myUid]
  );
  const myOrders = useMemo(
    () => orders.filter((o) => o.createdBy === myUid),
    [orders, myUid]
  );
  const myBills = useMemo(
    () => bills.filter((b) => b.createdBy === myUid),
    [bills, myUid]
  );
  const myPayments = useMemo(
    () => payments.filter((p) => p.recordedBy === myUid),
    [payments, myUid]
  );

  // Guest contact info (auto-filled from profile)
  const [guestName, setGuestName] = useState(
    myCustomerProfile?.fullName || userProfile?.displayName || ''
  );
  const [guestPhone, setGuestPhone] = useState(myCustomerProfile?.phone || '');

  React.useEffect(() => {
    if (myCustomerProfile) {
      setGuestName((prev) => prev || myCustomerProfile.fullName);
      setGuestPhone((prev) => prev || myCustomerProfile.phone);
    } else if (userProfile?.displayName) {
      setGuestName((prev) => prev || userProfile.displayName);
    }
  }, [myCustomerProfile, userProfile]);

  // ---------------------------------------------------------------------------
  // TAB 1: TABLE RESERVATION STATE
  // ---------------------------------------------------------------------------
  const [resDate, setResDate] = useState(todayDateString());
  const [resTime, setResTime] = useState('19:00');
  const [resDuration, setResDuration] = useState(settings.defaultSlotMinutes || 90);
  const [resGuests, setResGuests] = useState(2);
  const [selectedTableId, setSelectedTableId] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingError, setBookingError] = useState('');
  const [latestBooking, setLatestBooking] = useState<Reservation | null>(null);
  const [cancellingRes, setCancellingRes] = useState<Reservation | null>(null);

  const timeSlots = useMemo(
    () => generateTimeSlots(settings.openTime || '11:00', settings.closeTime || '23:00', 30),
    [settings.openTime, settings.closeTime]
  );

  // Combine reservationSlots with any local reservations for exact conflict-free availability
  const occupancyFeed = useMemo(() => {
    const map = new Map(reservationSlots.map((s) => [s.id, s]));
    for (const r of reservations) {
      if (!map.has(r.id)) {
        map.set(r.id, {
          id: r.id,
          reservationDocId: r.id,
          tableId: r.tableId,
          tableNumber: r.tableNumber,
          reservationDate: r.reservationDate,
          reservationTime: r.reservationTime,
          durationMinutes: r.durationMinutes,
          status: r.status,
          createdBy: r.createdBy,
        });
      }
    }
    return Array.from(map.values());
  }, [reservationSlots, reservations]);

  const availableTablesForBooking = useMemo(
    () =>
      getAvailableTablesForSlot(
        tables,
        occupancyFeed,
        resDate,
        resTime,
        resGuests,
        resDuration
      ),
    [tables, occupancyFeed, resDate, resTime, resGuests, resDuration]
  );

  React.useEffect(() => {
    if (selectedTableId && !availableTablesForBooking.some((t) => t.id === selectedTableId)) {
      setSelectedTableId(availableTablesForBooking[0]?.id || '');
    } else if (!selectedTableId && availableTablesForBooking.length > 0) {
      setSelectedTableId(availableTablesForBooking[0].id);
    }
  }, [availableTablesForBooking, selectedTableId]);

  const handleBookTable = async (e: React.FormEvent) => {
    e.preventDefault();
    setBookingError('');
    if (!guestName.trim()) {
      setBookingError('Please enter your full name.');
      return;
    }
    if (guestPhone.trim().length < 5) {
      setBookingError('Please enter a valid phone number.');
      return;
    }
    const chosenTable = availableTablesForBooking.find((t) => t.id === selectedTableId);
    if (!chosenTable) {
      setBookingError('Please select an available table for your chosen date and time.');
      return;
    }

    setBookingBusy(true);
    try {
      const custRecord = await ensureSelfCustomerRecord({
        fullName: guestName.trim(),
        phone: guestPhone.trim(),
        email: firebaseUser?.email || '',
      });
      const created = await createReservation({
        customerId: custRecord.id,
        customerName: custRecord.fullName,
        tableId: chosenTable.id,
        tableNumber: chosenTable.tableNumber,
        reservationDate: resDate,
        reservationTime: resTime,
        durationMinutes: resDuration,
        guests: resGuests,
        specialRequests,
        status: 'Confirmed',
      });
      setLatestBooking(created);
      setOrderTableId(chosenTable.id);
      setSpecialRequests('');
      notify(
        'Table reserved!',
        'success',
        `${created.reservationId} · Table ${chosenTable.tableNumber} at ${formatTime12h(resTime)}`
      );
    } catch (err) {
      setBookingError(err instanceof Error ? err.message : 'Unable to complete booking.');
    } finally {
      setBookingBusy(false);
    }
  };

  const handleCancelMyReservation = async () => {
    if (!cancellingRes) return;
    setBookingBusy(true);
    try {
      await updateReservationStatus(cancellingRes.id, 'Cancelled');
      notify('Booking cancelled', 'info', cancellingRes.reservationId);
      setCancellingRes(null);
    } catch (err) {
      notify('Could not cancel booking', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setBookingBusy(false);
    }
  };

  // ---------------------------------------------------------------------------
  // TAB 2: FOOD ORDERING & ONLINE PAYMENT CHECKOUT STATE
  // ---------------------------------------------------------------------------
  const [menuCategory, setMenuCategory] = useState<'All' | MenuCategory>('All');
  const [menuSearch, setMenuSearch] = useState('');
  const [orderTableId, setOrderTableId] = useState('');
  const [cart, setCart] = useState<OrderLineItem[]>([]);
  const [orderNotes, setOrderNotes] = useState('');
  const [checkoutMode, setCheckoutMode] = useState<'online' | 'later'>('online');
  const [onlineMethod, setOnlineMethod] = useState<OnlineMethod>('UPI');
  const [paymentDetail, setPaymentDetail] = useState('');
  const [orderingBusy, setOrderingBusy] = useState(false);
  const [orderError, setOrderError] = useState('');

  const usableTables = useMemo(
    () => tables.filter((t) => t.status !== 'Maintenance'),
    [tables]
  );

  React.useEffect(() => {
    if (!orderTableId && usableTables.length > 0) {
      const myActiveRes = myReservations.find(
        (r) => r.status === 'Confirmed' || r.status === 'Pending'
      );
      setOrderTableId(myActiveRes?.tableId || usableTables[0].id);
    }
  }, [usableTables, myReservations, orderTableId]);

  const filteredMenu = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (!item.available) return false;
      if (menuCategory !== 'All' && item.category !== menuCategory) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q)
      );
    });
  }, [menuItems, menuCategory, menuSearch]);

  const addToCart = (item: MenuItem) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.menuItemId === item.id);
      if (idx >= 0) {
        const next = [...prev];
        const qty = Math.min(100, next[idx].quantity + 1);
        next[idx] = { ...next[idx], quantity: qty, total: roundMoney(qty * next[idx].price) };
        return next;
      }
      if (prev.length >= 50) return prev;
      return [
        ...prev,
        {
          menuItemId: item.id,
          name: item.name,
          category: item.category,
          price: item.price,
          quantity: 1,
          total: item.price,
        },
      ];
    });
  };

  const updateQty = (menuItemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.menuItemId !== menuItemId) return item;
          const nextQty = item.quantity + delta;
          if (nextQty <= 0) return null;
          return {
            ...item,
            quantity: Math.min(100, nextQty),
            total: roundMoney(Math.min(100, nextQty) * item.price),
          };
        })
        .filter(Boolean) as OrderLineItem[]
    );
  };

  const cartTotals = useMemo(() => calculateOrderTotals(cart, taxRate), [cart, taxRate]);

  // Official Receipt / Bill Preview Modal (opens immediately after online payment!)
  const [receiptBill, setReceiptBill] = useState<Bill | null>(null);
  const [receiptPaymentCode, setReceiptPaymentCode] = useState<string | null>(null);

  // Pay an existing Unpaid Bill online modal
  const [payingBill, setPayingBill] = useState<Bill | null>(null);
  const [billPayMethod, setBillPayMethod] = useState<OnlineMethod>('UPI');
  const [billPayRef, setBillPayRef] = useState('');
  const [billPayBusy, setBillPayBusy] = useState(false);

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setOrderError('');

    if (cart.length === 0) {
      setOrderError('Please add at least one food item to your order.');
      return;
    }
    const chosenTable = usableTables.find((t) => t.id === orderTableId);
    if (!chosenTable) {
      setOrderError('Please select a dining table for your order.');
      return;
    }
    if (checkoutMode === 'online' && !paymentDetail.trim()) {
      setOrderError(
        onlineMethod === 'UPI'
          ? 'Please enter your UPI ID to complete online payment.'
          : 'Please enter your cardholder name or last 4 digits to complete payment.'
      );
      return;
    }

    setOrderingBusy(true);
    try {
      const custRecord = await ensureSelfCustomerRecord({
        fullName: guestName.trim() || userProfile?.displayName || 'Guest',
        phone: guestPhone.trim().length >= 5 ? guestPhone.trim() : '00000-00000',
        email: firebaseUser?.email || '',
      });

      const refPrefix = onlineMethod.replace(/\s+/g, '').toUpperCase();
      const refValue =
        checkoutMode === 'online'
          ? `${refPrefix} (${paymentDetail.trim().slice(0, 40)})`
          : undefined;

      const { order, bill, paymentId } = await placeCustomerFoodOrder({
        customerId: custRecord.id,
        customerName: custRecord.fullName,
        tableId: chosenTable.id,
        tableNumber: chosenTable.tableNumber,
        items: cart,
        notes: orderNotes,
        payNowOnline: checkoutMode === 'online',
        paymentMethod: checkoutMode === 'online' ? onlineMethod : undefined,
        paymentReference: refValue,
      });

      setCart([]);
      setOrderNotes('');
      setPaymentDetail('');
      setReceiptBill(bill);
      setReceiptPaymentCode(paymentId || null);

      if (checkoutMode === 'online') {
        notify(
          'Payment successful & order placed!',
          'success',
          `${order.orderId} · Paid ${formatCurrency(bill.grandTotal, sym)} via ${onlineMethod}`
        );
      } else {
        notify(
          'Order sent to kitchen!',
          'success',
          `${order.orderId} · Invoice ${bill.billId} created (Pay anytime in My Bills)`
        );
      }
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : 'Unable to submit order.');
    } finally {
      setOrderingBusy(false);
    }
  };

  const handlePayExistingBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingBill) return;
    if (!billPayRef.trim()) {
      notify('Enter UPI ID or Card reference', 'error');
      return;
    }
    const due = roundMoney(Math.max(0.01, payingBill.grandTotal - payingBill.paidAmount));
    setBillPayBusy(true);
    try {
      const { updatedBill, paymentId } = await recordPayment({
        bill: payingBill,
        amount: due,
        method: billPayMethod,
        reference: `${billPayMethod.replace(/\s+/g, '').toUpperCase()} (${billPayRef.trim().slice(0, 40)})`,
      });
      setPayingBill(null);
      setBillPayRef('');
      setReceiptBill(updatedBill);
      setReceiptPaymentCode(paymentId);
      notify(
        'Online payment confirmed!',
        'success',
        `Receipt ${paymentId} generated for ${updatedBill.billId}`
      );
    } catch (err) {
      notify('Payment failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setBillPayBusy(false);
    }
  };

  const handleDownloadPdf = (bill: Bill) => {
    try {
      downloadInvoicePdf(bill, settings);
      notify(`Downloaded ${bill.billId}.pdf`, 'success');
    } catch (err) {
      notify('Could not export PDF', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Clean 3-Zone Top Navigation Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('reserve')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
          >
            <div className="w-8 h-8 rounded-lg bg-teal-700 text-white flex items-center justify-center">
              <UtensilsCrossed className="w-4 h-4" />
            </div>
            <span className="text-base font-semibold text-slate-900 tracking-tight font-display">
              {settings.restaurantName}
            </span>
          </button>

          {/* Zone 2: Primary Navigation Tabs */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {(
              [
                { id: 'reserve', label: 'Reserve Table' },
                { id: 'order', label: 'Order Food' },
                { id: 'activity', label: 'My Bookings' },
                { id: 'bills', label: 'Bills & Receipts' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === item.id
                    ? 'border-teal-700 text-teal-800'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
                {item.id === 'order' && cart.length > 0 && (
                  <span className="ml-1.5 font-mono text-xs text-teal-700">
                    ({cart.reduce((s, i) => s + i.quantity, 0)})
                  </span>
                )}
              </button>
            ))}
          </nav>

          {/* Zone 3: Account Action */}
          <div className="flex items-center gap-2.5 shrink-0">
            {isStaffOrAdmin && (
              <button
                type="button"
                onClick={() => setActivePortalMode(isAdmin ? 'admin' : 'staff')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                Dashboard
              </button>
            )}
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          </div>
        </div>

        {/* Mobile Tab Strip */}
        <div className="md:hidden border-t border-slate-100 px-3 py-2 flex items-center gap-1 overflow-x-auto">
          {(
            [
              { id: 'reserve', label: 'Reserve Table', icon: CalendarClock },
              { id: 'order', label: 'Order Food', icon: ShoppingBag },
              { id: 'activity', label: 'My Bookings', icon: ClipboardList },
              { id: 'bills', label: 'My Bills', icon: Receipt },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                  activeTab === item.id
                    ? 'bg-teal-50 text-teal-800'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 no-print">
        {/* ================================================================= */}
        {/* TAB 1: RESERVE A TABLE                                             */}
        {/* ================================================================= */}
        {activeTab === 'reserve' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
                  Reserve Your Table
                </h1>
                <p className="text-sm text-slate-600 mt-1">
                  Pick your date, time, and party size to see real-time available tables. Open daily {settings.openTime} – {settings.closeTime}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('order')}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <ShoppingBag className="w-4 h-4" />
                Explore Menu & Order Food
              </button>
            </div>

            {latestBooking && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 mt-0.5 shrink-0" />
                  <div>
                    <h2 className="text-sm font-semibold text-emerald-950">
                      Reservation Confirmed — {latestBooking.reservationId}
                    </h2>
                    <p className="text-xs text-emerald-800 mt-1">
                      Table <strong className="font-mono">{latestBooking.tableNumber}</strong> booked for{' '}
                      {latestBooking.guests} guests on {formatDisplayDate(latestBooking.reservationDate)} at{' '}
                      {formatTime12h(latestBooking.reservationTime)}.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setOrderTableId(latestBooking.tableId);
                    setActiveTab('order');
                  }}
                  className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap shrink-0"
                >
                  Order Food for Table {latestBooking.tableNumber}
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left: Slot Picker & Available Tables */}
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Date
                    </label>
                    <input
                      type="date"
                      min={todayDateString()}
                      value={resDate}
                      onChange={(e) => setResDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Time Slot
                    </label>
                    <select
                      value={resTime}
                      onChange={(e) => setResTime(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                    >
                      {timeSlots.map((slot) => (
                        <option key={slot} value={slot}>
                          {formatTime12h(slot)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Guests
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={resGuests}
                      onChange={(e) => setResGuests(Math.max(1, Number(e.target.value)))}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Duration
                    </label>
                    <select
                      value={resDuration}
                      onChange={(e) => setResDuration(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                    >
                      <option value={60}>60 mins</option>
                      <option value={90}>90 mins</option>
                      <option value={120}>120 mins</option>
                    </select>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200">
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-sm font-semibold text-slate-900">
                      Available Tables ({availableTablesForBooking.length})
                    </h2>
                    <span className="text-xs text-slate-500">
                      {formatDisplayDate(resDate)} · {formatTime12h(resTime)}
                    </span>
                  </div>

                  {tables.length === 0 ? (
                    <div className="p-8 text-center border border-dashed border-slate-200 rounded-lg text-sm text-slate-500">
                      No restaurant tables have been set up yet. Ask the restaurant admin to add tables or load sample data.
                    </div>
                  ) : availableTablesForBooking.length === 0 ? (
                    <div className="flex items-start gap-2.5 p-4 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        No tables with {resGuests}+ seats are available at {formatTime12h(resTime)} on{' '}
                        {formatDisplayDate(resDate)}. Try selecting a different time slot.
                      </span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                      {availableTablesForBooking.map((tbl) => {
                        const selected = selectedTableId === tbl.id;
                        return (
                          <button
                            key={tbl.id}
                            type="button"
                            onClick={() => setSelectedTableId(tbl.id)}
                            className={`text-left p-4 rounded-xl border transition-all ${
                              selected
                                ? 'border-teal-700 bg-teal-50/50 ring-1 ring-teal-700'
                                : 'border-slate-200 hover:border-slate-300 bg-white'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-base font-semibold font-mono text-slate-900">
                                {tbl.tableNumber}
                              </span>
                              {selected && (
                                <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
                              )}
                            </div>
                            <div className="mt-2 flex items-center gap-3 text-xs text-slate-600">
                              <span className="inline-flex items-center gap-1">
                                <Users className="w-3.5 h-3.5 text-slate-400" />
                                <span className="font-mono tabular-nums">{tbl.capacity}</span> seats
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3.5 h-3.5 text-slate-400" />
                                {tbl.location}
                              </span>
                            </div>
                            {tbl.notes && (
                              <p className="text-[11px] text-slate-500 mt-2 truncate">{tbl.notes}</p>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Right: Guest Details & Confirm Form */}
              <form
                onSubmit={handleBookTable}
                className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
              >
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Booking Details</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Double-booking protection is automatically active for every slot.
                  </p>
                </div>

                {bookingError && (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {bookingError}
                  </p>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    maxLength={30}
                    value={guestPhone}
                    onChange={(e) => setGuestPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Special Requests (Optional)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={400}
                    value={specialRequests}
                    onChange={(e) => setSpecialRequests(e.target.value)}
                    placeholder="Birthday setup, baby chair, window preference, dietary notes..."
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 resize-none"
                  />
                </div>

                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
                  <div className="flex justify-between text-slate-600">
                    <span>Selected Table</span>
                    <span className="font-mono font-semibold text-slate-900">
                      {availableTablesForBooking.find((t) => t.id === selectedTableId)?.tableNumber ||
                        'None'}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Date & Time</span>
                    <span className="font-mono text-slate-900">
                      {formatDisplayDate(resDate)} · {formatTime12h(resTime)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Party Size</span>
                    <span className="font-mono text-slate-900">{resGuests} Guests</span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={bookingBusy || availableTablesForBooking.length === 0}
                  className="w-full py-2.5 px-4 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors disabled:opacity-50"
                >
                  {bookingBusy ? 'Confirming Reservation...' : 'Confirm Table Reservation'}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 2: ORDER FOOD & ONLINE PAYMENT                                 */}
        {/* ================================================================= */}
        {activeTab === 'order' && (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
                Order Food Online
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                Browse our menu, build your order, and pay online for an instant downloadable payment invoice.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left: Menu Browser */}
              <div className="lg:col-span-7 space-y-4">
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={menuSearch}
                      onChange={(e) => setMenuSearch(e.target.value)}
                      placeholder="Search starters, pizza, burgers, desserts..."
                      className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 overflow-x-auto">
                  {(['All', ...MENU_CATEGORIES] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setMenuCategory(cat)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        menuCategory === cat
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                {filteredMenu.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
                    No dishes available right now. Check back once the restaurant adds menu items.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {filteredMenu.map((item) => {
                      const inCart = cart.find((c) => c.menuItemId === item.id);
                      return (
                        <div
                          key={item.id}
                          className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="text-[11px] text-slate-500">{item.category}</p>
                                <h3 className="text-sm font-semibold text-slate-900 mt-0.5">
                                  {item.name}
                                </h3>
                              </div>
                              <span className="font-mono text-sm font-semibold text-teal-800 tabular-nums shrink-0">
                                {formatCurrency(item.price, sym)}
                              </span>
                            </div>
                            {item.description && (
                              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                                {item.description}
                              </p>
                            )}
                          </div>

                          <div className="pt-2 border-t border-slate-100 flex items-center justify-end">
                            {inCart ? (
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => updateQty(item.id, -1)}
                                  className="w-7 h-7 rounded-md border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-100"
                                  aria-label="Decrease quantity"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="w-6 text-center font-mono text-xs font-semibold tabular-nums">
                                  {inCart.quantity}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => updateQty(item.id, 1)}
                                  className="w-7 h-7 rounded-md border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-100"
                                  aria-label="Increase quantity"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => addToCart(item)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-md transition-colors"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                Add
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right: Cart & Online Payment Checkout */}
              <form
                onSubmit={handlePlaceOrder}
                className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4 lg:sticky lg:top-24"
              >
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <h2 className="text-base font-semibold text-slate-900">Your Order Cart</h2>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    {cart.reduce((s, i) => s + i.quantity, 0)} items
                  </span>
                </div>

                {orderError && (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {orderError}
                  </p>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Select Dining Table *
                  </label>
                  <select
                    required
                    value={orderTableId}
                    onChange={(e) => setOrderTableId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                  >
                    <option value="">Choose your table...</option>
                    {usableTables.map((t) => {
                      const isMyBooked = myReservations.some(
                        (r) =>
                          r.tableId === t.id &&
                          (r.status === 'Confirmed' || r.status === 'Pending')
                      );
                      return (
                        <option key={t.id} value={t.id}>
                          {t.tableNumber} ({t.location} · {t.capacity} seats)
                          {isMyBooked ? ' — Your Reserved Table' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* Cart Items List */}
                {cart.length === 0 ? (
                  <div className="py-8 text-center border border-dashed border-slate-200 rounded-lg text-xs text-slate-500">
                    Add dishes from the menu to calculate your bill.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-52 overflow-y-auto border border-slate-200 rounded-lg px-3">
                    {cart.map((item) => (
                      <div key={item.menuItemId} className="py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-slate-900 truncate">{item.name}</p>
                          <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                            {item.quantity} × {formatCurrency(item.price, sym)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono text-xs font-medium text-slate-900 tabular-nums">
                            {formatCurrency(item.total, sym)}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQty(item.menuItemId, -item.quantity)}
                            className="p-1 text-slate-400 hover:text-red-600"
                            aria-label="Remove item"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div>
                  <input
                    type="text"
                    maxLength={300}
                    value={orderNotes}
                    onChange={(e) => setOrderNotes(e.target.value)}
                    placeholder="Cooking instructions (less spicy, no onion...)"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                  />
                </div>

                {/* Bill Breakdown */}
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal</span>
                    <span className="font-mono tabular-nums">{formatCurrency(cartTotals.subtotal, sym)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Applicable Tax ({taxRate}%)</span>
                    <span className="font-mono tabular-nums">{formatCurrency(cartTotals.tax, sym)}</span>
                  </div>
                  <div className="flex justify-between text-sm font-semibold text-slate-900 pt-1.5 border-t border-slate-200">
                    <span>Total Payable</span>
                    <span className="font-mono tabular-nums">{formatCurrency(cartTotals.grandTotal, sym)}</span>
                  </div>
                </div>

                {/* Online Payment Section */}
                <div className="pt-2 border-t border-slate-200 space-y-3">
                  <label className="block text-xs font-medium text-slate-700">
                    Payment Option
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setCheckoutMode('online')}
                      className={`py-2 px-2.5 text-xs font-medium rounded-md transition-colors ${
                        checkoutMode === 'online'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Pay Online Now
                    </button>
                    <button
                      type="button"
                      onClick={() => setCheckoutMode('later')}
                      className={`py-2 px-2.5 text-xs font-medium rounded-md transition-colors ${
                        checkoutMode === 'later'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Pay Later at Table
                    </button>
                  </div>

                  {checkoutMode === 'online' && (
                    <div className="space-y-3 p-3.5 rounded-lg bg-teal-50/40 border border-teal-200/80">
                      <div className="grid grid-cols-3 gap-1.5">
                        {ONLINE_METHODS.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setOnlineMethod(m.id)}
                            className={`py-2 px-2 text-xs font-medium rounded-md border transition-colors ${
                              onlineMethod === m.id
                                ? 'bg-teal-700 text-white border-teal-700'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            {m.id === 'UPI' ? 'UPI' : m.id === 'Credit Card' ? 'Credit' : 'Debit'}
                          </button>
                        ))}
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          {onlineMethod === 'UPI' ? 'Enter UPI ID *' : `${onlineMethod} Details *`}
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={60}
                          value={paymentDetail}
                          onChange={(e) => setPaymentDetail(e.target.value)}
                          placeholder={
                            ONLINE_METHODS.find((m) => m.id === onlineMethod)?.placeholder
                          }
                          className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                        />
                      </div>
                      <p className="text-[11px] text-teal-900 flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                        Instant paid bill & downloadable PDF invoice generated immediately.
                      </p>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={orderingBusy || cart.length === 0}
                  className="w-full py-2.5 px-4 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors disabled:opacity-50"
                >
                  {orderingBusy
                    ? 'Processing...'
                    : checkoutMode === 'online'
                    ? `Pay ${formatCurrency(cartTotals.grandTotal, sym)} & Place Order`
                    : 'Place Order (Pay Later)'}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 3: MY BOOKINGS & ORDERS                                        */}
        {/* ================================================================= */}
        {activeTab === 'activity' && (
          <div className="space-y-8">
            <div>
              <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
                My Bookings & Food Orders
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                Live status of your table reservations and kitchen orders.
              </p>
            </div>

            {/* Reservations List */}
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">
                  My Table Reservations ({myReservations.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('reserve')}
                  className="text-xs font-medium text-teal-700 hover:text-teal-800"
                >
                  + Book another table
                </button>
              </div>
              {myReservations.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  You have no table reservations yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {myReservations.map((r) => (
                    <div
                      key={r.id}
                      className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          Table {r.tableNumber} · {r.guests} Guests
                        </p>
                        <p className="text-xs text-slate-500 font-mono mt-0.5 tabular-nums">
                          {r.reservationId} · {formatDisplayDate(r.reservationDate)} at{' '}
                          {formatTime12h(r.reservationTime)} ({r.durationMinutes} mins)
                        </p>
                        {r.specialRequests && (
                          <p className="text-xs text-slate-600 mt-1">Note: {r.specialRequests}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        <StatusText status={r.status} />
                        {r.status !== 'Cancelled' && r.status !== 'Completed' && (
                          <button
                            type="button"
                            onClick={() => setCancellingRes(r)}
                            className="px-2.5 py-1 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-md"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Orders List */}
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">
                  My Food Orders ({myOrders.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('order')}
                  className="text-xs font-medium text-teal-700 hover:text-teal-800"
                >
                  + Order more food
                </button>
              </div>
              {myOrders.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  You have not placed any food orders yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {myOrders.map((o) => {
                    const linkedBill = myBills.find((b) => b.orderId === o.id);
                    return (
                      <div
                        key={o.id}
                        className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-sm font-semibold text-slate-900">
                            {o.orderId} · Table {o.tableNumber}
                          </p>
                          <p className="text-xs text-slate-600 mt-0.5">
                            {o.items.map((i) => `${i.quantity}× ${i.name}`).join(' · ')}
                          </p>
                          <p className="text-xs text-slate-400 font-mono mt-0.5 tabular-nums">
                            {formatDateTime(o.orderDateTime)}
                          </p>
                        </div>
                        <div className="flex items-center gap-4">
                          <div className="text-right">
                            <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                              {formatCurrency(o.grandTotal, sym)}
                            </p>
                            <StatusText status={o.status} />
                          </div>
                          {linkedBill && (
                            <button
                              type="button"
                              onClick={() => {
                                setReceiptBill(linkedBill);
                                setReceiptPaymentCode(null);
                              }}
                              className="px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-md whitespace-nowrap"
                            >
                              View Bill
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 4: MY BILLS & PAYMENT RECEIPTS                                 */}
        {/* ================================================================= */}
        {activeTab === 'bills' && (
          <div className="space-y-8">
            <div>
              <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
                My Bills & Payment Receipts
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                Pay open bills online via UPI or Card, and print or download official PDF invoices anytime.
              </p>
            </div>

            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="text-base font-semibold text-slate-900">
                  Invoices ({myBills.length})
                </h2>
              </div>
              {myBills.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  Your food order bills and online payment receipts will appear here.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                        <th className="py-3 px-5">Bill ID</th>
                        <th className="py-3 px-4">Order & Table</th>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4 text-right">Amount</th>
                        <th className="py-3 px-4">Payment Status</th>
                        <th className="py-3 px-5 text-right">Receipt & Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {myBills.map((b) => (
                        <tr key={b.id} className="hover:bg-slate-50/70">
                          <td className="py-3.5 px-5 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                            {b.billId}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-700 font-mono whitespace-nowrap">
                            {b.orderCode} · Table {b.tableNumber}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                            {formatDisplayDate(b.billDate)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono text-sm font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                            {formatCurrency(b.grandTotal, sym)}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <StatusText status={b.paymentStatus} />
                            <p className="text-xs text-slate-500 mt-0.5">{b.paymentMethod}</p>
                          </td>
                          <td className="py-3.5 px-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {b.paymentStatus !== 'Paid' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPayingBill(b);
                                    setBillPayMethod('UPI');
                                    setBillPayRef('');
                                  }}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md"
                                >
                                  <CreditCard className="w-3.5 h-3.5" />
                                  Pay Online
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  const matchPay = myPayments.find((p) => p.billId === b.id);
                                  setReceiptBill(b);
                                  setReceiptPaymentCode(matchPay?.paymentId || null);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                Bill
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownloadPdf(b)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-md"
                              >
                                <Download className="w-3.5 h-3.5" />
                                PDF
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Payment Transaction History */}
            {myPayments.length > 0 && (
              <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200">
                  <h2 className="text-base font-semibold text-slate-900">
                    Online Payment Transactions ({myPayments.length})
                  </h2>
                </div>
                <div className="divide-y divide-slate-100">
                  {myPayments.map((p) => (
                    <div
                      key={p.id}
                      className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                    >
                      <div>
                        <p className="font-mono text-xs font-semibold text-slate-900">
                          {p.paymentId} · {p.billCode}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {p.method} {p.reference ? `· ${p.reference}` : ''} · {formatDateTime(p.paymentDate)}
                        </p>
                      </div>
                      <span className="font-mono text-sm font-semibold text-emerald-700 tabular-nums">
                        {formatCurrency(p.amount, sym)} Paid
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      {/* PAY EXISTING BILL ONLINE MODAL */}
      <Modal
        open={Boolean(payingBill)}
        onClose={() => setPayingBill(null)}
        title={payingBill ? `Pay Invoice ${payingBill.billId} Online` : ''}
        subtitle={
          payingBill
            ? `Amount Due: ${formatCurrency(
                Math.max(0, payingBill.grandTotal - payingBill.paidAmount),
                sym
              )}`
            : ''
        }
        maxWidth="sm"
      >
        {payingBill && (
          <form onSubmit={handlePayExistingBill} className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {ONLINE_METHODS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setBillPayMethod(m.id)}
                  className={`py-2 px-2 text-xs font-medium rounded-lg border transition-colors flex flex-col items-center gap-1 ${
                    billPayMethod === m.id
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {m.id === 'UPI' ? (
                    <Smartphone className="w-4 h-4" />
                  ) : (
                    <CreditCard className="w-4 h-4" />
                  )}
                  <span>{m.id === 'UPI' ? 'UPI' : m.id === 'Credit Card' ? 'Credit' : 'Debit'}</span>
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                {billPayMethod === 'UPI' ? 'UPI ID *' : `${billPayMethod} Reference *`}
              </label>
              <input
                type="text"
                required
                maxLength={60}
                value={billPayRef}
                onChange={(e) => setBillPayRef(e.target.value)}
                placeholder={
                  ONLINE_METHODS.find((m) => m.id === billPayMethod)?.placeholder
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setPayingBill(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={billPayBusy}
                className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg disabled:opacity-50"
              >
                {billPayBusy
                  ? 'Processing...'
                  : `Pay ${formatCurrency(
                      Math.max(0, payingBill.grandTotal - payingBill.paidAmount),
                      sym
                    )}`}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* OFFICIAL PAYMENT BILL / RECEIPT MODAL */}
      <Modal
        open={Boolean(receiptBill)}
        onClose={() => setReceiptBill(null)}
        title={receiptBill ? `Payment Bill — ${receiptBill.billId}` : ''}
        subtitle={
          receiptPaymentCode
            ? `Online Payment Confirmed · Receipt ID: ${receiptPaymentCode}`
            : 'Official Restaurant Invoice'
        }
        maxWidth="lg"
      >
        {receiptBill && (
          <div className="space-y-5">
            {receiptBill.paymentStatus === 'Paid' && (
              <div className="flex items-center gap-2.5 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  Payment received via <strong>{receiptBill.paymentMethod}</strong>
                  {receiptPaymentCode ? ` (Transaction ${receiptPaymentCode})` : ''}. You can print or download your official PDF bill below.
                </span>
              </div>
            )}

            <div className="border border-slate-200 rounded-xl p-6 bg-white space-y-4">
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    {settings.restaurantName}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">{settings.address}</p>
                  <p className="text-xs text-slate-500">
                    {settings.phone} · {settings.email}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-xs font-semibold text-slate-900">
                    {receiptBill.billId}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {formatDisplayDate(receiptBill.billDate)}
                  </p>
                  <div className="mt-1">
                    <StatusText status={receiptBill.paymentStatus} />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap justify-between gap-4 text-xs">
                <div>
                  <p className="text-slate-400">Customer</p>
                  <p className="font-medium text-slate-900">{receiptBill.customerName}</p>
                </div>
                <div>
                  <p className="text-slate-400">Table & Order</p>
                  <p className="font-mono text-slate-800">
                    Table {receiptBill.tableNumber} · {receiptBill.orderCode}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Payment Method</p>
                  <p className="text-slate-800">{receiptBill.paymentMethod}</p>
                </div>
              </div>

              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-y border-slate-200 text-slate-500">
                    <th className="py-2">Dish</th>
                    <th className="py-2 text-right">Qty</th>
                    <th className="py-2 text-right">Rate</th>
                    <th className="py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {receiptBill.items.map((item) => (
                    <tr key={item.menuItemId}>
                      <td className="py-2.5 text-slate-900">{item.name}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{item.quantity}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">
                        {formatCurrency(item.price, sym)}
                      </td>
                      <td className="py-2.5 text-right font-mono font-medium tabular-nums">
                        {formatCurrency(item.total, sym)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="pt-3 border-t border-slate-200 max-w-xs ml-auto space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(receiptBill.subtotal, sym)}
                  </span>
                </div>
                {receiptBill.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount</span>
                    <span className="font-mono tabular-nums">
                      -{formatCurrency(receiptBill.discountAmount, sym)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>Tax ({receiptBill.taxRate}%)</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(receiptBill.tax, sym)}
                  </span>
                </div>
                <div className="flex justify-between text-sm font-semibold text-slate-900 pt-2 border-t border-slate-200">
                  <span>Grand Total</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(receiptBill.grandTotal, sym)}
                  </span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>Amount Paid</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(receiptBill.paidAmount, sym)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
              >
                <Printer className="w-4 h-4" />
                Print Bill
              </button>
              <button
                type="button"
                onClick={() => handleDownloadPdf(receiptBill)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
              >
                <Download className="w-4 h-4" />
                Download Invoice PDF
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Dedicated Print-Only Receipt */}
      {receiptBill && (
        <div className="hidden print-only p-8 bg-white text-slate-900">
          <h1 className="text-xl font-bold">{settings.restaurantName}</h1>
          <p className="text-xs text-slate-600">
            {settings.address} | {settings.phone}
          </p>
          <hr className="my-4" />
          <div className="flex justify-between text-sm mb-4">
            <div>
              <p><strong>Invoice:</strong> {receiptBill.billId}</p>
              <p><strong>Guest:</strong> {receiptBill.customerName}</p>
              <p><strong>Table:</strong> {receiptBill.tableNumber}</p>
            </div>
            <div className="text-right">
              <p><strong>Date:</strong> {formatDisplayDate(receiptBill.billDate)}</p>
              <p><strong>Status:</strong> {receiptBill.paymentStatus}</p>
              <p><strong>Method:</strong> {receiptBill.paymentMethod}</p>
            </div>
          </div>
          <table className="w-full text-left border-collapse text-sm mb-4">
            <thead>
              <tr className="border-y border-slate-300">
                <th className="py-2">Dish</th>
                <th className="py-2 text-right">Qty</th>
                <th className="py-2 text-right">Rate</th>
                <th className="py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {receiptBill.items.map((item) => (
                <tr key={item.menuItemId} className="border-b border-slate-200">
                  <td className="py-2">{item.name}</td>
                  <td className="py-2 text-right">{item.quantity}</td>
                  <td className="py-2 text-right">{formatCurrency(item.price, sym)}</td>
                  <td className="py-2 text-right">{formatCurrency(item.total, sym)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="text-right text-sm space-y-1">
            <p>Subtotal: {formatCurrency(receiptBill.subtotal, sym)}</p>
            <p>Tax ({receiptBill.taxRate}%): {formatCurrency(receiptBill.tax, sym)}</p>
            <p className="text-base font-bold">
              Grand Total: {formatCurrency(receiptBill.grandTotal, sym)}
            </p>
            <p>Paid: {formatCurrency(receiptBill.paidAmount, sym)}</p>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(cancellingRes)}
        title="Cancel Table Reservation"
        message={`Cancel reservation ${cancellingRes?.reservationId} for Table ${cancellingRes?.tableNumber}?`}
        confirmLabel="Cancel Booking"
        destructive
        busy={bookingBusy}
        onConfirm={() => void handleCancelMyReservation()}
        onCancel={() => setCancellingRes(null)}
      />
    </div>
  );
}
