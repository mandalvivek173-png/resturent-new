import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  History,
  Users,
  Phone,
  Mail,
  MapPin,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { useToast } from '../context/ToastContext';
import type { Customer } from '../types';
import {
  formatCurrency,
  formatDateTime,
  formatDisplayDate,
  formatTime12h,
  todayDateString,
} from '../utils/helpers';
import { ConfirmDialog, Modal } from '../components/Modal';
import { StatusText } from '../components/StatusText';

interface CustomersPageProps {
  externalOpenCreate?: number;
}

const EMPTY_FORM = {
  fullName: '',
  phone: '',
  email: '',
  address: '',
  registrationDate: todayDateString(),
  notes: '',
};

export function CustomersPage({ externalOpenCreate }: CustomersPageProps) {
  const {
    customers,
    reservations,
    orders,
    bills,
    settings,
    addCustomer,
    updateCustomer,
    deleteCustomer,
  } = useAppData();
  const { notify } = useToast();

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [historyCustomer, setHistoryCustomer] = useState<Customer | null>(null);
  const [deleting, setDeleting] = useState<Customer | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  React.useEffect(() => {
    if (externalOpenCreate && externalOpenCreate > 0) {
      openCreate();
    }
  }, [externalOpenCreate]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, registrationDate: todayDateString() });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (customer: Customer) => {
    setEditing(customer);
    setForm({
      fullName: customer.fullName,
      phone: customer.phone,
      email: customer.email || '',
      address: customer.address || '',
      registrationDate: customer.registrationDate || todayDateString(),
      notes: customer.notes || '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        c.customerId.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q) ||
        (c.address || '').toLowerCase().includes(q)
    );
  }, [customers, search]);

  const customerMetrics = useMemo(() => {
    const map = new Map<string, { resCount: number; orderCount: number; totalSpend: number }>();
    for (const c of customers) {
      map.set(c.id, { resCount: 0, orderCount: 0, totalSpend: 0 });
    }
    for (const r of reservations) {
      const m = map.get(r.customerId);
      if (m) m.resCount += 1;
    }
    for (const o of orders) {
      const m = map.get(o.customerId);
      if (m) {
        m.orderCount += 1;
        if (o.status !== 'Cancelled') m.totalSpend += o.grandTotal;
      }
    }
    return map;
  }, [customers, reservations, orders]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!form.fullName.trim()) {
      setFormError('Full name is required.');
      return;
    }
    if (form.phone.trim().length < 5) {
      setFormError('Please enter a valid phone number (at least 5 characters).');
      return;
    }
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setFormError('Please enter a valid email address.');
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await updateCustomer(editing.id, form);
        notify('Customer updated', 'success', form.fullName);
      } else {
        await addCustomer(form);
        notify('Customer registered', 'success', form.fullName);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save customer.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setSaving(true);
    try {
      await deleteCustomer(deleting.id);
      notify('Customer removed', 'success', deleting.fullName);
      setDeleting(null);
    } catch (err) {
      notify('Could not delete customer', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const historyDetails = useMemo(() => {
    if (!historyCustomer) return null;
    const custRes = reservations.filter((r) => r.customerId === historyCustomer.id);
    const custOrders = orders.filter((o) => o.customerId === historyCustomer.id);
    const custBills = bills.filter((b) => b.customerId === historyCustomer.id);
    const totalPaid = custBills.reduce((s, b) => s + b.paidAmount, 0);
    return { custRes, custOrders, custBills, totalPaid };
  }, [historyCustomer, reservations, orders, bills]);

  const sym = settings.currencySymbol || '₹';

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, phone, email, ID, or address..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-teal-600"
          />
        </div>
        <div className="flex items-center gap-4">
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            {filteredCustomers.length} of {customers.length} customers
          </span>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add Customer
          </button>
        </div>
      </div>

      {/* Data Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredCustomers.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-medium text-slate-900">
              {customers.length === 0 ? 'No customers registered yet' : 'No matching customers found'}
            </h3>
            <p className="text-sm text-slate-500 mt-1">
              {customers.length === 0
                ? 'Register your restaurant guests to link reservations, food orders, and billing history.'
                : 'Try searching by a different name, phone number, or email.'}
            </p>
            {customers.length === 0 && (
              <button
                type="button"
                onClick={openCreate}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
              >
                <Plus className="w-4 h-4" />
                Add First Customer
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Customer ID</th>
                  <th className="py-3 px-4">Full Name</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Address</th>
                  <th className="py-3 px-4">Registered</th>
                  <th className="py-3 px-4 text-right">Activity</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredCustomers.map((c) => {
                  const m = customerMetrics.get(c.id) || { resCount: 0, orderCount: 0, totalSpend: 0 };
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {c.customerId}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-slate-900">{c.fullName}</p>
                        {c.notes && (
                          <p className="text-xs text-slate-500 truncate max-w-[200px] mt-0.5">
                            {c.notes}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="text-xs text-slate-800 font-mono tabular-nums">{c.phone}</p>
                        {c.email && (
                          <p className="text-xs text-slate-500 truncate max-w-[190px] mt-0.5">
                            {c.email}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 max-w-[200px] truncate">
                        {c.address || '—'}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                        {formatDisplayDate(c.registrationDate)}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <p className="font-mono text-xs font-medium text-slate-900 tabular-nums">
                          {formatCurrency(m.totalSpend, sym)}
                        </p>
                        <p className="text-xs text-slate-500">
                          {m.resCount} res · {m.orderCount} ord
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setHistoryCustomer(c)}
                            className="p-1.5 text-slate-500 hover:text-teal-700 hover:bg-teal-50 rounded-md transition-colors"
                            title="View customer history"
                          >
                            <History className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(c)}
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                            title="Edit customer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleting(c)}
                            className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                            title="Delete customer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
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

      {/* Add / Edit Customer Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.fullName}` : 'Add New Customer'}
        subtitle={editing ? `Customer ID: ${editing.customerId}` : 'Customer ID is generated automatically upon saving.'}
        maxWidth="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {formError}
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
              value={form.fullName}
              onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
              placeholder="e.g., Elena Rostova"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Phone Number *
              </label>
              <input
                type="tel"
                required
                maxLength={30}
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="+1 (555) 123-4567"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                maxLength={120}
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="guest@example.com"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Address
              </label>
              <input
                type="text"
                maxLength={250}
                value={form.address}
                onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                placeholder="Street address, apartment, city"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Registration Date
              </label>
              <input
                type="date"
                value={form.registrationDate}
                onChange={(e) => setForm((f) => ({ ...f, registrationDate: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Guest Preferences / Notes
            </label>
            <textarea
              rows={2}
              maxLength={300}
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Dietary requirements, seating preferences..."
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
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg disabled:opacity-50"
            >
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Register Customer'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Customer History Modal */}
      <Modal
        open={Boolean(historyCustomer)}
        onClose={() => setHistoryCustomer(null)}
        title={historyCustomer ? `${historyCustomer.fullName}` : ''}
        subtitle={historyCustomer ? `${historyCustomer.customerId} · Registered ${formatDisplayDate(historyCustomer.registrationDate)}` : ''}
        maxWidth="xl"
      >
        {historyCustomer && historyDetails && (
          <div className="space-y-6">
            {/* Profile Info */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pb-5 border-b border-slate-200 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="font-mono">{historyCustomer.phone}</span>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">{historyCustomer.email || 'No email'}</span>
              </div>
              <div className="flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">{historyCustomer.address || 'No address'}</span>
              </div>
            </div>

            {/* Summary KPIs */}
            <div className="grid grid-cols-3 gap-4">
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-500">Reservations</p>
                <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
                  {historyDetails.custRes.length}
                </p>
              </div>
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-500">Orders Placed</p>
                <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
                  {historyDetails.custOrders.length}
                </p>
              </div>
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-500">Total Paid</p>
                <p className="text-xl font-semibold font-mono tabular-nums text-teal-700 mt-1">
                  {formatCurrency(historyDetails.totalPaid, sym)}
                </p>
              </div>
            </div>

            {/* Reservation History */}
            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-2.5">
                Reservation History
              </h3>
              {historyDetails.custRes.length === 0 ? (
                <p className="text-xs text-slate-500">No table reservations on record.</p>
              ) : (
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                  {historyDetails.custRes.map((r) => (
                    <div key={r.id} className="px-4 py-3 flex items-center justify-between gap-4 text-sm">
                      <div>
                        <p className="font-medium text-slate-900">
                          Table {r.tableNumber} · {r.guests} guests
                        </p>
                        <p className="text-xs text-slate-500 font-mono">
                          {r.reservationId} · {formatDisplayDate(r.reservationDate)} at {formatTime12h(r.reservationTime)}
                        </p>
                      </div>
                      <StatusText status={r.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Order History */}
            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-2.5">
                Order History
              </h3>
              {historyDetails.custOrders.length === 0 ? (
                <p className="text-xs text-slate-500">No food orders on record.</p>
              ) : (
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                  {historyDetails.custOrders.map((o) => (
                    <div key={o.id} className="px-4 py-3 flex items-center justify-between gap-4 text-sm">
                      <div>
                        <p className="font-medium text-slate-900">
                          {o.orderId} · Table {o.tableNumber}
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatDateTime(o.orderDateTime)} · {o.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono text-xs font-medium text-slate-900 tabular-nums">
                          {formatCurrency(o.grandTotal, sym)}
                        </p>
                        <StatusText status={o.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete Customer Record"
        message={`Delete ${deleting?.fullName} (${deleting?.customerId})? This removes the customer from the active directory.`}
        confirmLabel="Delete Customer"
        destructive
        busy={saving}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
