import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Database, Users, Grid2x2 } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { useToast } from '../context/ToastContext';
import type { NavModule } from '../types';
import {
  dateOffsetString,
  formatCurrency,
  formatDateTime,
  formatDisplayDate,
  formatTime12h,
  todayDateString,
} from '../utils/helpers';
import { StatusText } from '../components/StatusText';

interface DashboardPageProps {
  onNavigate: (mod: NavModule) => void;
}

export function DashboardPage({ onNavigate }: DashboardPageProps) {
  const {
    customers,
    tables,
    reservations,
    orders,
    bills,
    payments,
    settings,
    dataLoading,
    loadSampleData,
  } = useAppData();
  const { notify } = useToast();
  const [seeding, setSeeding] = useState(false);

  const today = todayDateString();
  const sym = settings.currencySymbol || '₹';

  const metrics = useMemo(() => {
    const availableTables = tables.filter((t) => t.status === 'Available').length;
    const reservedTables = tables.filter((t) => t.status === 'Reserved').length;
    const todaysReservations = reservations.filter(
      (r) => r.reservationDate === today && r.status !== 'Cancelled'
    ).length;

    const todaysRevenue = payments
      .filter((p) => p.paymentDate.slice(0, 10) === today)
      .reduce((sum, p) => sum + p.amount, 0);

    const pendingPayments = bills
      .filter((b) => b.paymentStatus !== 'Paid')
      .reduce((sum, b) => sum + Math.max(0, b.grandTotal - b.paidAmount), 0);

    return {
      totalCustomers: customers.length,
      totalTables: tables.length,
      availableTables,
      reservedTables,
      todaysReservations,
      totalOrders: orders.length,
      todaysRevenue,
      pendingPayments,
    };
  }, [customers, tables, reservations, orders, bills, payments, today]);

  // 7-day Revenue Chart Data
  const revenueSeries = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, i) => dateOffsetString(i - 6));
    return days.map((dateStr) => {
      const revenue = payments
        .filter((p) => p.paymentDate.slice(0, 10) === dateStr)
        .reduce((sum, p) => sum + p.amount, 0);
      const billed = bills
        .filter((b) => b.billDate === dateStr)
        .reduce((sum, b) => sum + b.grandTotal, 0);
      return {
        label: formatDisplayDate(dateStr).replace(/,\s*\d{4}$/, ''),
        revenue: Math.round(revenue * 100) / 100,
        billed: Math.round(billed * 100) / 100,
      };
    });
  }, [payments, bills]);

  // Reservation Status Breakdown
  const reservationStats = useMemo(() => {
    const statuses = ['Confirmed', 'Pending', 'Completed', 'Cancelled'] as const;
    return statuses.map((status) => ({
      status,
      count: reservations.filter((r) => r.status === status).length,
    }));
  }, [reservations]);

  const recentReservations = useMemo(() => reservations.slice(0, 6), [reservations]);
  const recentOrders = useMemo(() => orders.slice(0, 6), [orders]);

  const isEmptyWorkspace =
    !dataLoading &&
    customers.length === 0 &&
    tables.length === 0 &&
    orders.length === 0 &&
    reservations.length === 0;

  const handleLoadSample = async () => {
    setSeeding(true);
    try {
      await loadSampleData();
      notify('Sample restaurant dataset loaded', 'success', 'Tables, menu, customers, reservations, orders, and bills are ready.');
    } catch (err) {
      notify('Could not load sample data', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSeeding(false);
    }
  };

  if (dataLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-xl p-5 animate-pulse">
              <div className="h-3 w-24 bg-slate-200 rounded mb-3" />
              <div className="h-7 w-16 bg-slate-200 rounded" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
          <div className="lg:col-span-5 h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  const kpis = [
    { label: 'Total Customers', value: String(metrics.totalCustomers), sub: 'Registered guests', nav: 'customers' as NavModule },
    { label: 'Total Tables', value: String(metrics.totalTables), sub: 'Dining capacity units', nav: 'tables' as NavModule },
    { label: 'Available Tables', value: String(metrics.availableTables), sub: 'Ready to seat now', nav: 'tables' as NavModule, accent: 'text-emerald-700' },
    { label: 'Reserved Tables', value: String(metrics.reservedTables), sub: 'Held for bookings', nav: 'tables' as NavModule, accent: 'text-amber-700' },
    { label: "Today's Reservations", value: String(metrics.todaysReservations), sub: formatDisplayDate(today), nav: 'reservations' as NavModule },
    { label: 'Total Orders', value: String(metrics.totalOrders), sub: `${orders.filter((o) => o.status === 'Preparing' || o.status === 'Pending').length} active in kitchen`, nav: 'orders' as NavModule },
    { label: "Today's Revenue", value: formatCurrency(metrics.todaysRevenue, sym), sub: 'Collected today', nav: 'reports' as NavModule, accent: 'text-teal-700' },
    { label: 'Pending Payments', value: formatCurrency(metrics.pendingPayments, sym), sub: `${bills.filter((b) => b.paymentStatus !== 'Paid').length} open invoices`, nav: 'billing' as NavModule, accent: metrics.pendingPayments > 0 ? 'text-red-700' : 'text-slate-900' },
  ];

  return (
    <div className="space-y-8">
      {/* First-Time Empty Workspace Banner */}
      {isEmptyWorkspace && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Your restaurant database is connected and ready
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Start adding your own tables, menu items, and reservations, or populate a realistic starter dataset across all modules.
            </p>
          </div>
          <button
            type="button"
            onClick={handleLoadSample}
            disabled={seeding}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Database className="w-4 h-4" />
            {seeding ? 'Loading Sample Data...' : 'Load Sample Restaurant Data'}
          </button>
        </section>
      )}

      {/* 8-KPI Structured Metric Grid */}
      <section aria-label="Key Performance Metrics">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {kpis.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => onNavigate(item.nav)}
              className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 transition-colors"
            >
              <p className="text-xs font-medium text-slate-500">{item.label}</p>
              <p className={`text-2xl font-semibold font-mono tabular-nums mt-2 tracking-tight ${item.accent || 'text-slate-900'}`}>
                {item.value}
              </p>
              <p className="text-xs text-slate-500 mt-1.5">{item.sub}</p>
            </button>
          ))}
        </div>
      </section>

      {/* Charts Row: Revenue + Reservation Statistics */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Revenue Trend</h2>
              <p className="text-xs text-slate-500 mt-0.5">Collected payments over the past 7 days</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0"
            >
              Full reports <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0f766e" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#0f766e" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} width={52} tickFormatter={(v) => `${sym}${v}`} />
                <Tooltip
                  formatter={(value) => [formatCurrency(Number(value ?? 0), sym), 'Revenue']}
                  contentStyle={{ borderRadius: 8, borderColor: '#e2e8f0', fontSize: 12 }}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#0f766e"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#revFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Reservation Statistics</h2>
              <p className="text-xs text-slate-500 mt-0.5">Distribution across booking statuses</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reservations')}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0"
            >
              Manage <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={reservationStats} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="status" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(value) => [Number(value ?? 0), 'Reservations']}
                  contentStyle={{ borderRadius: 8, borderColor: '#e2e8f0', fontSize: 12 }}
                />
                <Bar dataKey="count" fill="#0f766e" radius={[6, 6, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Table Availability Floor Overview */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Table Availability Overview</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Live status across Indoor, Outdoor, and VIP seating areas
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('tables')}
            className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0"
          >
            Open Floor Map <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {tables.length === 0 ? (
          <div className="py-10 text-center border border-dashed border-slate-200 rounded-lg">
            <Grid2x2 className="w-6 h-6 text-slate-400 mx-auto mb-2" />
            <p className="text-sm text-slate-600">No dining tables added yet.</p>
            <button
              type="button"
              onClick={() => onNavigate('tables')}
              className="mt-3 text-xs font-medium text-teal-700 hover:underline"
            >
              Add your first table
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            {tables.slice(0, 16).map((tbl) => (
              <button
                key={tbl.id}
                type="button"
                onClick={() => onNavigate('tables')}
                className="text-left p-3.5 rounded-lg border border-slate-200 hover:border-slate-300 bg-slate-50/50 transition-colors"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-sm font-semibold font-mono text-slate-900">
                    {tbl.tableNumber}
                  </span>
                  <span className="text-xs text-slate-500 font-mono tabular-nums">
                    {tbl.capacity}p
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">{tbl.location}</p>
                <div className="mt-2.5">
                  <StatusText status={tbl.status} />
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Recent Reservations & Recent Orders */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Reservations */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Recent Reservations</h2>
              <p className="text-xs text-slate-500 mt-0.5">Latest table bookings</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reservations')}
              className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0"
            >
              View all
            </button>
          </div>
          {recentReservations.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No reservations scheduled yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/60">
                    <th className="py-2.5 px-4">Guest</th>
                    <th className="py-2.5 px-3">Table</th>
                    <th className="py-2.5 px-3">Slot</th>
                    <th className="py-2.5 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {recentReservations.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900 truncate max-w-[150px]">{r.customerName}</p>
                        <p className="text-xs text-slate-500 font-mono">{r.guests} guests</p>
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                        {r.tableNumber}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                        {formatDisplayDate(r.reservationDate)} · {formatTime12h(r.reservationTime)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <StatusText status={r.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Recent Orders */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Recent Orders</h2>
              <p className="text-xs text-slate-500 mt-0.5">Latest kitchen & dining tickets</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0"
            >
              View all
            </button>
          </div>
          {recentOrders.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No food orders placed yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/60">
                    <th className="py-2.5 px-4">Order</th>
                    <th className="py-2.5 px-3">Table</th>
                    <th className="py-2.5 px-3 text-right">Total</th>
                    <th className="py-2.5 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {recentOrders.map((o) => (
                    <tr key={o.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900 truncate max-w-[160px]">{o.customerName}</p>
                        <p className="text-xs text-slate-500 font-mono">
                          {o.orderId} · {formatDateTime(o.orderDateTime)}
                        </p>
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                        {o.tableNumber}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs font-medium text-slate-900 tabular-nums whitespace-nowrap">
                        {formatCurrency(o.grandTotal, sym)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <StatusText status={o.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Quick Footer Summary if Customers exist */}
      {customers.length > 0 && (
        <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-200">
          <span className="inline-flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5" />
            {customers.length} customers · {tables.length} tables · {reservations.length} reservations synced in real time
          </span>
          <span className="font-mono tabular-nums">{settings.openTime} – {settings.closeTime}</span>
        </div>
      )}
    </div>
  );
}
