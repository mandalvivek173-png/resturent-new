import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Users,
  MapPin,
  Pencil,
  Trash2,
  Eye,
  Grid2x2,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { useToast } from '../context/ToastContext';
import {
  TABLE_LOCATIONS,
  TABLE_STATUSES,
  type DiningTable,
  type TableLocation,
  type TableStatus,
} from '../types';
import { formatDisplayDate, formatTime12h, formatCurrency } from '../utils/helpers';
import { ConfirmDialog, Modal } from '../components/Modal';
import { StatusText } from '../components/StatusText';

interface TablesPageProps {
  externalOpenCreate?: number;
}

const INITIAL_FORM = {
  tableNumber: '',
  capacity: 4,
  location: 'Indoor' as TableLocation,
  status: 'Available' as TableStatus,
  notes: '',
};

export function TablesPage({ externalOpenCreate }: TablesPageProps) {
  const {
    tables,
    reservations,
    orders,
    settings,
    isAdmin,
    addTable,
    updateTable,
    updateTableStatus,
    deleteTable,
  } = useAppData();
  const { notify } = useToast();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | TableStatus>('All');
  const [locationFilter, setLocationFilter] = useState<'All' | TableLocation>('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTable, setEditingTable] = useState<DiningTable | null>(null);
  const [viewingTable, setViewingTable] = useState<DiningTable | null>(null);
  const [deletingTable, setDeletingTable] = useState<DiningTable | null>(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  React.useEffect(() => {
    if (externalOpenCreate && externalOpenCreate > 0) {
      openCreateModal();
    }
  }, [externalOpenCreate]);

  const openCreateModal = () => {
    setEditingTable(null);
    setForm({
      ...INITIAL_FORM,
      tableNumber: `T-${String(tables.length + 1).padStart(2, '0')}`,
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (table: DiningTable) => {
    setEditingTable(table);
    setForm({
      tableNumber: table.tableNumber,
      capacity: table.capacity,
      location: table.location,
      status: table.status,
      notes: table.notes || '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const filteredTables = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tables.filter((t) => {
      if (statusFilter !== 'All' && t.status !== statusFilter) return false;
      if (locationFilter !== 'All' && t.location !== locationFilter) return false;
      if (!q) return true;
      return (
        t.tableNumber.toLowerCase().includes(q) ||
        t.tableId.toLowerCase().includes(q) ||
        t.location.toLowerCase().includes(q) ||
        (t.notes || '').toLowerCase().includes(q)
      );
    });
  }, [tables, search, statusFilter, locationFilter]);

  const summary = useMemo(() => {
    return {
      total: tables.length,
      available: tables.filter((t) => t.status === 'Available').length,
      reserved: tables.filter((t) => t.status === 'Reserved').length,
      occupied: tables.filter((t) => t.status === 'Occupied').length,
      maintenance: tables.filter((t) => t.status === 'Maintenance').length,
      totalSeats: tables.reduce((s, t) => s + t.capacity, 0),
    };
  }, [tables]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const num = form.tableNumber.trim();
    if (!num) {
      setFormError('Table number is required (e.g., T-01, V-02).');
      return;
    }
    if (form.capacity < 1 || form.capacity > 30) {
      setFormError('Seating capacity must be between 1 and 30.');
      return;
    }
    const duplicate = tables.find(
      (t) =>
        t.tableNumber.toLowerCase() === num.toLowerCase() &&
        (!editingTable || t.id !== editingTable.id)
    );
    if (duplicate) {
      setFormError(`Table "${num}" already exists.`);
      return;
    }

    setSaving(true);
    try {
      if (editingTable) {
        await updateTable(editingTable.id, form);
        notify(`Table ${num} updated`, 'success');
      } else {
        await addTable(form);
        notify(`Table ${num} added to floor`, 'success');
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save table.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (table: DiningTable, nextStatus: TableStatus) => {
    try {
      await updateTableStatus(table.id, nextStatus);
      notify(`Table ${table.tableNumber} marked ${nextStatus}`, 'success');
    } catch (err) {
      notify('Could not update table status', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const handleDelete = async () => {
    if (!deletingTable) return;
    setSaving(true);
    try {
      await deleteTable(deletingTable.id);
      notify(`Table ${deletingTable.tableNumber} deleted`, 'success');
      setDeletingTable(null);
    } catch (err) {
      notify('Unable to delete table', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const viewingTableReservations = useMemo(() => {
    if (!viewingTable) return [];
    return reservations.filter((r) => r.tableId === viewingTable.id).slice(0, 8);
  }, [viewingTable, reservations]);

  const viewingTableOrders = useMemo(() => {
    if (!viewingTable) return [];
    return orders.filter((o) => o.tableId === viewingTable.id).slice(0, 6);
  }, [viewingTable, orders]);

  return (
    <div className="space-y-6">
      {/* Summary Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-6 text-sm">
          <div>
            <span className="text-slate-500 text-xs block">Total Tables</span>
            <span className="font-mono font-semibold text-lg text-slate-900 tabular-nums">{summary.total}</span>
          </div>
          <div className="h-8 w-px bg-slate-200 hidden sm:block" />
          <div>
            <span className="text-slate-500 text-xs block">Total Seats</span>
            <span className="font-mono font-semibold text-lg text-slate-900 tabular-nums">{summary.totalSeats}</span>
          </div>
          <div className="h-8 w-px bg-slate-200 hidden sm:block" />
          <div>
            <span className="text-slate-500 text-xs block">Available</span>
            <span className="font-mono font-semibold text-lg text-emerald-700 tabular-nums">{summary.available}</span>
          </div>
          <div>
            <span className="text-slate-500 text-xs block">Reserved</span>
            <span className="font-mono font-semibold text-lg text-amber-700 tabular-nums">{summary.reserved}</span>
          </div>
          <div>
            <span className="text-slate-500 text-xs block">Occupied</span>
            <span className="font-mono font-semibold text-lg text-teal-700 tabular-nums">{summary.occupied}</span>
          </div>
          <div>
            <span className="text-slate-500 text-xs block">Maintenance</span>
            <span className="font-mono font-semibold text-lg text-red-700 tabular-nums">{summary.maintenance}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Table
        </button>
      </div>

      {/* Filters & Search Toolbar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by table number, ID, or notes..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Status Filter Tabs */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 overflow-x-auto">
            {(['All', ...TABLE_STATUSES] as const).map((status) => (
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

          <select
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value as 'All' | TableLocation)}
            aria-label="Filter by zone"
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-teal-600"
          >
            <option value="All">All Zones</option>
            {TABLE_LOCATIONS.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Visual Table Cards Grid */}
      {filteredTables.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <Grid2x2 className="w-8 h-8 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-medium text-slate-900">No matching tables</h3>
          <p className="text-sm text-slate-500 mt-1">
            {tables.length === 0
              ? 'Add tables to configure your dining floor layout and enable reservations.'
              : 'Try clearing your search or changing the status filter.'}
          </p>
          {tables.length === 0 && (
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add First Table
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredTables.map((table) => {
            const surfaceTint =
              table.status === 'Available'
                ? 'border-slate-200 bg-white'
                : table.status === 'Reserved'
                ? 'border-amber-200/80 bg-amber-50/20'
                : table.status === 'Occupied'
                ? 'border-teal-200/80 bg-teal-50/20'
                : 'border-red-200/80 bg-red-50/20';

            return (
              <div
                key={table.id}
                className={`rounded-xl border p-5 flex flex-col justify-between gap-4 transition-colors ${surfaceTint}`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-lg font-semibold font-mono text-slate-900 leading-tight">
                        {table.tableNumber}
                      </h3>
                      <p className="text-xs text-slate-500 font-mono mt-0.5">{table.tableId}</p>
                    </div>
                    <StatusText status={table.status} />
                  </div>

                  <div className="mt-4 flex items-center gap-4 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-slate-400" />
                      <span className="font-mono tabular-nums">{table.capacity}</span> seats
                    </span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      {table.location}
                    </span>
                  </div>

                  {table.notes && (
                    <p className="text-xs text-slate-500 mt-3 line-clamp-2 leading-relaxed">
                      {table.notes}
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-200/70 flex items-center justify-between gap-2">
                  <select
                    value={table.status}
                    onChange={(e) => void handleQuickStatus(table, e.target.value as TableStatus)}
                    aria-label={`Change status for ${table.tableNumber}`}
                    className="text-xs font-medium bg-white border border-slate-200 rounded-md px-2 py-1.5 text-slate-700 focus:outline-none focus:border-teal-600"
                  >
                    {TABLE_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setViewingTable(table)}
                      className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                      title="View table details"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(table)}
                      className="p-1.5 text-slate-500 hover:text-teal-700 hover:bg-teal-50 rounded-md transition-colors"
                      title="Edit table"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setDeletingTable(table)}
                        className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                        title="Delete table"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Table Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingTable ? `Edit Table ${editingTable.tableNumber}` : 'Add Restaurant Table'}
        subtitle="Configure table identifier, seating capacity, dining zone, and current status."
        maxWidth="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {formError}
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Table Number *
              </label>
              <input
                type="text"
                required
                maxLength={20}
                disabled={Boolean(editingTable && !isAdmin)}
                value={form.tableNumber}
                onChange={(e) => setForm((f) => ({ ...f, tableNumber: e.target.value }))}
                placeholder="e.g., T-09 or V-03"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Seating Capacity *
              </label>
              <input
                type="number"
                required
                min={1}
                max={30}
                disabled={Boolean(editingTable && !isAdmin)}
                value={form.capacity}
                onChange={(e) => setForm((f) => ({ ...f, capacity: Number(e.target.value) }))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 disabled:bg-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Location Zone
              </label>
              <select
                value={form.location}
                disabled={Boolean(editingTable && !isAdmin)}
                onChange={(e) => setForm((f) => ({ ...f, location: e.target.value as TableLocation }))}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 disabled:bg-slate-100"
              >
                {TABLE_LOCATIONS.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Current Status
              </label>
              <select
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as TableStatus }))}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              >
                {TABLE_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Table Notes
            </label>
            <textarea
              rows={2}
              maxLength={200}
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Window view, wheelchair accessible, private alcove..."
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
              {saving ? 'Saving...' : editingTable ? 'Save Changes' : 'Add Table'}
            </button>
          </div>
        </form>
      </Modal>

      {/* View Table Details Modal */}
      <Modal
        open={Boolean(viewingTable)}
        onClose={() => setViewingTable(null)}
        title={viewingTable ? `Table ${viewingTable.tableNumber} Details` : ''}
        subtitle={viewingTable ? `${viewingTable.tableId} · ${viewingTable.location} · ${viewingTable.capacity} seats` : ''}
        maxWidth="lg"
      >
        {viewingTable && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
              <div className="space-y-1">
                <p className="text-xs text-slate-500">Current Floor Status</p>
                <StatusText status={viewingTable.status} />
              </div>
              {viewingTable.notes && (
                <div className="max-w-sm">
                  <p className="text-xs text-slate-500">Notes</p>
                  <p className="text-sm text-slate-800">{viewingTable.notes}</p>
                </div>
              )}
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-3">
                Scheduled Reservations ({viewingTableReservations.length})
              </h3>
              {viewingTableReservations.length === 0 ? (
                <p className="text-xs text-slate-500">No reservations linked to this table yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {viewingTableReservations.map((r) => (
                    <div key={r.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-sm">
                      <div>
                        <p className="font-medium text-slate-900">{r.customerName}</p>
                        <p className="text-xs text-slate-500 font-mono">
                          {formatDisplayDate(r.reservationDate)} · {formatTime12h(r.reservationTime)} · {r.guests} guests
                        </p>
                      </div>
                      <StatusText status={r.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-3">
                Recent Orders ({viewingTableOrders.length})
              </h3>
              {viewingTableOrders.length === 0 ? (
                <p className="text-xs text-slate-500">No orders placed at this table yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {viewingTableOrders.map((o) => (
                    <div key={o.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-sm">
                      <div>
                        <p className="font-medium text-slate-900">{o.orderId} · {o.customerName}</p>
                        <p className="text-xs text-slate-500">{o.items.length} item(s)</p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-xs font-medium text-slate-900 tabular-nums">
                          {formatCurrency(o.grandTotal, settings.currencySymbol)}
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
        open={Boolean(deletingTable)}
        title="Delete Restaurant Table"
        message={`Are you sure you want to remove table ${deletingTable?.tableNumber}? Existing historical records will keep their text reference.`}
        confirmLabel="Delete Table"
        destructive
        busy={saving}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeletingTable(null)}
      />
    </div>
  );
}
