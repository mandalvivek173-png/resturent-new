import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  CalendarClock,
  Check,
  X,
  Pencil,
  Trash2,
  UserPlus,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { useToast } from '../context/ToastContext';
import {
  RESERVATION_STATUSES,
  type Reservation,
  type ReservationStatus,
} from '../types';
import {
  formatDisplayDate,
  formatTime12h,
  generateTimeSlots,
  getAvailableTablesForSlot,
  todayDateString,
} from '../utils/helpers';
import { ConfirmDialog, Modal } from '../components/Modal';
import { StatusText } from '../components/StatusText';

interface ReservationsPageProps {
  externalOpenCreate?: number;
}

export function ReservationsPage({ externalOpenCreate }: ReservationsPageProps) {
  const {
    customers,
    tables,
    reservations,
    settings,
    isAdmin,
    addCustomer,
    createReservation,
    updateReservation,
    updateReservationStatus,
    deleteReservation,
  } = useAppData();
  const { notify } = useToast();

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | ReservationStatus>('All');
  const [dateFilter, setDateFilter] = useState<string>('');

  // Smart Availability Checker (Interactive Floor Slot Finder)
  const [checkDate, setCheckDate] = useState(todayDateString());
  const [checkTime, setCheckTime] = useState('19:00');
  const [checkGuests, setCheckGuests] = useState(2);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Reservation | null>(null);
  const [cancelling, setCancelling] = useState<Reservation | null>(null);
  const [deleting, setDeleting] = useState<Reservation | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Quick Inline Customer Creation inside reservation modal
  const [showQuickCustomer, setShowQuickCustomer] = useState(false);
  const [quickName, setQuickName] = useState('');
  const [quickPhone, setQuickPhone] = useState('');

  const [form, setForm] = useState({
    customerId: '',
    tableId: '',
    reservationDate: todayDateString(),
    reservationTime: '19:00',
    durationMinutes: settings.defaultSlotMinutes || 90,
    guests: 2,
    specialRequests: '',
    status: 'Confirmed' as ReservationStatus,
  });

  const timeSlots = useMemo(
    () => generateTimeSlots(settings.openTime || '11:00', settings.closeTime || '23:00', 30),
    [settings.openTime, settings.closeTime]
  );

  React.useEffect(() => {
    if (externalOpenCreate && externalOpenCreate > 0) {
      openCreateModal();
    }
  }, [externalOpenCreate]);

  // Available tables for the live Smart Availability Bar
  const checkerAvailableTables = useMemo(
    () =>
      getAvailableTablesForSlot(
        tables,
        reservations,
        checkDate,
        checkTime,
        checkGuests,
        settings.defaultSlotMinutes || 90
      ),
    [tables, reservations, checkDate, checkTime, checkGuests, settings.defaultSlotMinutes]
  );

  // Available tables for the active Booking Modal (strictly respects capacity + zero overlap!)
  const modalAvailableTables = useMemo(
    () =>
      getAvailableTablesForSlot(
        tables,
        reservations,
        form.reservationDate,
        form.reservationTime,
        form.guests,
        form.durationMinutes,
        editing?.id
      ),
    [
      tables,
      reservations,
      form.reservationDate,
      form.reservationTime,
      form.guests,
      form.durationMinutes,
      editing?.id,
    ]
  );

  // Keep selected tableId valid when date/time/guests changes
  React.useEffect(() => {
    if (!modalOpen) return;
    if (form.tableId && !modalAvailableTables.some((t) => t.id === form.tableId)) {
      setForm((prev) => ({
        ...prev,
        tableId: modalAvailableTables[0]?.id || '',
      }));
    } else if (!form.tableId && modalAvailableTables.length > 0) {
      setForm((prev) => ({ ...prev, tableId: modalAvailableTables[0].id }));
    }
  }, [modalAvailableTables, modalOpen, form.tableId]);

  const openCreateModal = (prefill?: {
    date?: string;
    time?: string;
    guests?: number;
    tableId?: string;
  }) => {
    const targetDate = prefill?.date || todayDateString();
    const targetTime = prefill?.time || '19:00';
    const targetGuests = prefill?.guests || 2;
    const duration = settings.defaultSlotMinutes || 90;
    const avail = getAvailableTablesForSlot(
      tables,
      reservations,
      targetDate,
      targetTime,
      targetGuests,
      duration
    );

    setEditing(null);
    setShowQuickCustomer(false);
    setQuickName('');
    setQuickPhone('');
    setFormError('');
    setForm({
      customerId: customers[0]?.id || '',
      tableId: prefill?.tableId || avail[0]?.id || '',
      reservationDate: targetDate,
      reservationTime: targetTime,
      durationMinutes: duration,
      guests: targetGuests,
      specialRequests: '',
      status: 'Confirmed',
    });
    setModalOpen(true);
  };

  const openEditModal = (res: Reservation) => {
    setEditing(res);
    setShowQuickCustomer(false);
    setFormError('');
    setForm({
      customerId: res.customerId,
      tableId: res.tableId,
      reservationDate: res.reservationDate,
      reservationTime: res.reservationTime,
      durationMinutes: res.durationMinutes || 90,
      guests: res.guests,
      specialRequests: res.specialRequests || '',
      status: res.status,
    });
    setModalOpen(true);
  };

  const handleQuickAddCustomer = async () => {
    if (!quickName.trim() || quickPhone.trim().length < 5) {
      setFormError('Enter guest full name and a valid phone number.');
      return;
    }
    setSaving(true);
    try {
      const created = await addCustomer({
        fullName: quickName.trim(),
        phone: quickPhone.trim(),
        email: '',
        address: '',
        registrationDate: todayDateString(),
        notes: 'Created from reservation form',
      });
      setForm((prev) => ({ ...prev, customerId: created.id }));
      setShowQuickCustomer(false);
      setQuickName('');
      setQuickPhone('');
      notify('Guest added & selected', 'success', created.fullName);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to add guest.');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const customer = customers.find((c) => c.id === form.customerId);
    if (!editing && !customer) {
      setFormError('Please select a customer or add a new guest first.');
      return;
    }
    const table = modalAvailableTables.find((t) => t.id === form.tableId);
    if (!table) {
      setFormError(
        'No available table selected for this date, time, and party size. Adjust the time slot or guest count.'
      );
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await updateReservation(editing.id, {
          tableId: table.id,
          tableNumber: table.tableNumber,
          reservationDate: form.reservationDate,
          reservationTime: form.reservationTime,
          durationMinutes: form.durationMinutes,
          guests: form.guests,
          specialRequests: form.specialRequests,
          status: form.status,
        });
        notify('Reservation updated', 'success', `${editing.reservationId} · Table ${table.tableNumber}`);
      } else {
        await createReservation({
          customerId: customer!.id,
          customerName: customer!.fullName,
          tableId: table.id,
          tableNumber: table.tableNumber,
          reservationDate: form.reservationDate,
          reservationTime: form.reservationTime,
          durationMinutes: form.durationMinutes,
          guests: form.guests,
          specialRequests: form.specialRequests,
          status: form.status,
        });
        notify(
          'Table reserved successfully',
          'success',
          `${customer!.fullName} booked Table ${table.tableNumber} for ${formatTime12h(form.reservationTime)}`
        );
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save reservation.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (res: Reservation, nextStatus: ReservationStatus) => {
    try {
      await updateReservationStatus(res.id, nextStatus);
      notify(`Reservation ${nextStatus.toLowerCase()}`, 'success', `${res.reservationId} · ${res.customerName}`);
    } catch (err) {
      notify('Status update failed', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelling) return;
    setSaving(true);
    try {
      await updateReservationStatus(cancelling.id, 'Cancelled');
      notify('Reservation cancelled', 'info', `${cancelling.reservationId} · Table ${cancelling.tableNumber} freed`);
      setCancelling(null);
    } catch (err) {
      notify('Could not cancel reservation', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setSaving(true);
    try {
      await deleteReservation(deleting.id);
      notify('Reservation deleted', 'success', deleting.reservationId);
      setDeleting(null);
    } catch (err) {
      notify('Could not delete reservation', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const filteredReservations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reservations.filter((r) => {
      if (statusFilter !== 'All' && r.status !== statusFilter) return false;
      if (dateFilter && r.reservationDate !== dateFilter) return false;
      if (!q) return true;
      return (
        r.reservationId.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        r.tableNumber.toLowerCase().includes(q) ||
        (r.specialRequests || '').toLowerCase().includes(q)
      );
    });
  }, [reservations, search, statusFilter, dateFilter]);

  return (
    <div className="space-y-6">
      {/* Smart Table Availability Finder */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Smart Table Availability Checker
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Select a date, time, and guest count to inspect conflict-free tables with sufficient seating capacity.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Date</label>
              <input
                type="date"
                value={checkDate}
                onChange={(e) => setCheckDate(e.target.value)}
                className="px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Time Slot</label>
              <select
                value={checkTime}
                onChange={(e) => setCheckTime(e.target.value)}
                className="px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              >
                {timeSlots.map((slot) => (
                  <option key={slot} value={slot}>
                    {formatTime12h(slot)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Guests</label>
              <input
                type="number"
                min={1}
                max={30}
                value={checkGuests}
                onChange={(e) => setCheckGuests(Math.max(1, Number(e.target.value)))}
                className="w-20 px-3 py-1.5 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>
            <button
              type="button"
              onClick={() => openCreateModal({ date: checkDate, time: checkTime, guests: checkGuests })}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              New Reservation
            </button>
          </div>
        </div>

        <div className="pt-4">
          {checkerAvailableTables.length === 0 ? (
            <div className="flex items-center gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>
                No tables with {checkGuests}+ seats are free at {formatTime12h(checkTime)} on{' '}
                {formatDisplayDate(checkDate)}. Try another time slot or party size.
              </span>
            </div>
          ) : (
            <div className="space-y-2.5">
              <p className="text-xs text-slate-600 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  <strong className="font-semibold text-slate-900">{checkerAvailableTables.length}</strong>{' '}
                  available table(s) for {checkGuests} guests on {formatDisplayDate(checkDate)} at{' '}
                  {formatTime12h(checkTime)} — click any table to book:
                </span>
              </p>
              <div className="flex flex-wrap gap-2">
                {checkerAvailableTables.map((tbl) => (
                  <button
                    key={tbl.id}
                    type="button"
                    onClick={() =>
                      openCreateModal({
                        date: checkDate,
                        time: checkTime,
                        guests: checkGuests,
                        tableId: tbl.id,
                      })
                    }
                    className="px-3 py-2 text-xs bg-slate-50 hover:bg-teal-50 border border-slate-200 hover:border-teal-300 rounded-lg text-left transition-colors"
                  >
                    <span className="font-mono font-semibold text-slate-900">{tbl.tableNumber}</span>
                    <span className="text-slate-400 mx-1.5">·</span>
                    <span className="text-slate-600">{tbl.capacity} seats</span>
                    <span className="text-slate-400 mx-1.5">·</span>
                    <span className="text-slate-500">{tbl.location}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Filter & Search Row */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search guest, table, ID, or notes..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
            />
          </div>
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label="Filter reservations by date"
            className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-teal-600"
          />
          {dateFilter && (
            <button
              type="button"
              onClick={() => setDateFilter('')}
              className="text-xs text-teal-700 hover:underline whitespace-nowrap"
            >
              Clear date
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 overflow-x-auto">
          {(['All', ...RESERVATION_STATUSES] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === status
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {/* Reservations Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredReservations.length === 0 ? (
          <div className="p-12 text-center">
            <CalendarClock className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-medium text-slate-900">No reservations found</h3>
            <p className="text-sm text-slate-500 mt-1">
              Schedule a new reservation using the Smart Table Availability checker above.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Reservation ID</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Table</th>
                  <th className="py-3 px-4">Date & Time</th>
                  <th className="py-3 px-4 text-right">Guests</th>
                  <th className="py-3 px-4">Special Requests</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredReservations.map((r) => {
                  const isTerminal = r.status === 'Completed' || r.status === 'Cancelled';
                  return (
                    <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {r.reservationId}
                      </td>
                      <td className="py-3.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                        {r.customerName}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs font-medium text-slate-800 whitespace-nowrap">
                        {r.tableNumber}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap tabular-nums">
                        {formatDisplayDate(r.reservationDate)} · {formatTime12h(r.reservationTime)}
                        <span className="text-slate-400 ml-1">({r.durationMinutes}m)</span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-800 tabular-nums">
                        {r.guests}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 max-w-[200px] truncate">
                        {r.specialRequests || '—'}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusText status={r.status} />
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {r.status === 'Pending' && (
                            <button
                              type="button"
                              onClick={() => void handleStatusChange(r, 'Confirmed')}
                              className="px-2 py-1 text-xs font-medium text-teal-700 hover:bg-teal-50 rounded-md transition-colors"
                              title="Confirm reservation"
                            >
                              Confirm
                            </button>
                          )}
                          {r.status === 'Confirmed' && (
                            <button
                              type="button"
                              onClick={() => void handleStatusChange(r, 'Completed')}
                              className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-md transition-colors"
                              title="Mark completed"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                          )}
                          {(!isTerminal || isAdmin) && (
                            <button
                              type="button"
                              onClick={() => openEditModal(r)}
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                              title="Edit reservation"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                          )}
                          {!isTerminal && (
                            <button
                              type="button"
                              onClick={() => setCancelling(r)}
                              className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                              title="Cancel reservation"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => setDeleting(r)}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                              title="Delete record"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Reservation Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Update Reservation ${editing.reservationId}` : 'Create New Reservation'}
        subtitle="Only conflict-free tables with sufficient seating capacity are listed."
        maxWidth="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="flex items-start gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          {/* Customer Selector + Inline Quick Add */}
          {!editing && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-slate-700">Customer *</label>
                <button
                  type="button"
                  onClick={() => setShowQuickCustomer((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {showQuickCustomer ? 'Select existing' : 'Quick add guest'}
                </button>
              </div>

              {showQuickCustomer ? (
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={quickName}
                      onChange={(e) => setQuickName(e.target.value)}
                      placeholder="Guest full name"
                      className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                    />
                    <input
                      type="tel"
                      value={quickPhone}
                      onChange={(e) => setQuickPhone(e.target.value)}
                      placeholder="Phone number"
                      className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleQuickAddCustomer()}
                    disabled={saving}
                    className="px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md"
                  >
                    Save & Select Guest
                  </button>
                </div>
              ) : (
                <select
                  required
                  value={form.customerId}
                  onChange={(e) => setForm((f) => ({ ...f, customerId: e.target.value }))}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                >
                  <option value="">Select a customer...</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} ({c.phone})
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {/* Date, Time, Duration, Guests */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Date *
              </label>
              <input
                type="date"
                required
                value={form.reservationDate}
                onChange={(e) => setForm((f) => ({ ...f, reservationDate: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Time *
              </label>
              <select
                required
                value={form.reservationTime}
                onChange={(e) => setForm((f) => ({ ...f, reservationTime: e.target.value }))}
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
                Duration
              </label>
              <select
                value={form.durationMinutes}
                onChange={(e) => setForm((f) => ({ ...f, durationMinutes: Number(e.target.value) }))}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              >
                <option value={60}>60 mins</option>
                <option value={90}>90 mins</option>
                <option value={120}>120 mins</option>
                <option value={180}>180 mins</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Guests *
              </label>
              <input
                type="number"
                required
                min={1}
                max={30}
                value={form.guests}
                onChange={(e) => setForm((f) => ({ ...f, guests: Math.max(1, Number(e.target.value)) }))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>
          </div>

          {/* Smart Filtered Table Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Available Table ({modalAvailableTables.length} matching) *
              </label>
              {modalAvailableTables.length === 0 ? (
                <div className="px-3 py-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">
                  No tables available for {form.guests} guests at {formatTime12h(form.reservationTime)}.
                </div>
              ) : (
                <select
                  required
                  value={form.tableId}
                  onChange={(e) => setForm((f) => ({ ...f, tableId: e.target.value }))}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                >
                  {modalAvailableTables.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.tableNumber} — {t.capacity} seats ({t.location})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Reservation Status
              </label>
              <select
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as ReservationStatus }))}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              >
                {RESERVATION_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Special Requests
            </label>
            <textarea
              rows={2}
              maxLength={400}
              value={form.specialRequests}
              onChange={(e) => setForm((f) => ({ ...f, specialRequests: e.target.value }))}
              placeholder="Allergies, high chair, celebration cake, quiet corner..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || modalAvailableTables.length === 0}
              className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg disabled:opacity-50"
            >
              {saving ? 'Checking & Saving...' : editing ? 'Update Reservation' : 'Confirm Booking'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(cancelling)}
        title="Cancel Reservation"
        message={`Cancel reservation ${cancelling?.reservationId} for ${cancelling?.customerName} at Table ${cancelling?.tableNumber}? This will free the time slot for other guests.`}
        confirmLabel="Cancel Reservation"
        destructive
        busy={saving}
        onConfirm={() => void handleConfirmCancel()}
        onCancel={() => setCancelling(null)}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete Reservation Record"
        message={`Permanently delete ${deleting?.reservationId}?`}
        confirmLabel="Delete"
        destructive
        busy={saving}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
