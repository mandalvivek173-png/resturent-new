import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { PAYMENT_METHODS } from '../types';
import {
  dateOffsetString,
  formatCurrency,
  formatDisplayDate,
  todayDateString,
} from '../utils/helpers';

type PresetRange = '7d' | '30d' | 'month' | 'all' | 'custom';

const PIE_COLORS = ['#0f766e', '#0d9488', '#334155', '#d97706'];

export function ReportsPage() {
  const { customers, reservations, orders, bills, payments, settings } = useAppData();

  const [preset, setPreset] = useState<PresetRange>('30d');
  const [fromDate, setFromDate] = useState(dateOffsetString(-29));
  const [toDate, setToDate] = useState(todayDateString());

  const sym = settings.currencySymbol || '₹';
  const today = todayDateString();

  const effectiveRange = useMemo(() => {
    if (preset === '7d') return { from: dateOffsetString(-6), to: today };
    if (preset === '30d') return { from: dateOffsetString(-29), to: today };
    if (preset === 'month') return { from: `${today.slice(0, 7)}-01`, to: today };
    if (preset === 'all') return { from: '2000-01-01', to: '2099-12-31' };
    return { from: fromDate || '2000-01-01', to: toDate || '2099-12-31' };
  }, [preset, fromDate, toDate, today]);

  const inRange = (dateStr: string) => {
    const d = (dateStr || '').slice(0, 10);
    if (!d) return false;
    return d >= effectiveRange.from && d <= effectiveRange.to;
  };

  const filteredPayments = useMemo(
    () => payments.filter((p) => inRange(p.paymentDate)),
    [payments, effectiveRange]
  );

  const filteredReservations = useMemo(
    () => reservations.filter((r) => inRange(r.reservationDate)),
    [reservations, effectiveRange]
  );

  const filteredOrders = useMemo(
    () => orders.filter((o) => inRange(o.orderDateTime)),
    [orders, effectiveRange]
  );

  // Core KPIs
  const summary = useMemo(() => {
    const dailyRevenue = payments
      .filter((p) => p.paymentDate.slice(0, 10) === today)
      .reduce((s, p) => s + p.amount, 0);

    const currentMonthPrefix = today.slice(0, 7);
    const monthlyRevenue = payments
      .filter((p) => p.paymentDate.slice(0, 7) === currentMonthPrefix)
      .reduce((s, p) => s + p.amount, 0);

    const rangeRevenue = filteredPayments.reduce((s, p) => s + p.amount, 0);
    const totalRes = filteredReservations.length;
    const cancelledRes = filteredReservations.filter((r) => r.status === 'Cancelled').length;
    const cancelRate = totalRes > 0 ? Math.round((cancelledRes / totalRes) * 100) : 0;

    const activeCustomerIds = new Set(
      filteredOrders.map((o) => o.customerId).filter((id) => id && id !== 'walk-in')
    );

    return {
      dailyRevenue,
      monthlyRevenue,
      rangeRevenue,
      totalRes,
      cancelledRes,
      cancelRate,
      activeGuests: activeCustomerIds.size,
      totalCustomers: customers.length,
    };
  }, [payments, filteredPayments, filteredReservations, filteredOrders, customers.length, today]);

  // Daily Revenue Chart Series
  const dailyRevenueSeries = useMemo(() => {
    const byDay = new Map<string, number>();
    for (const p of filteredPayments) {
      const d = p.paymentDate.slice(0, 10);
      byDay.set(d, (byDay.get(d) || 0) + p.amount);
    }
    return Array.from(byDay.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([date, amount]) => ({
        date: formatDisplayDate(date).replace(/,\s*\d{4}$/, ''),
        revenue: Math.round(amount * 100) / 100,
      }));
  }, [filteredPayments]);

  // Monthly Revenue Series (last 6 months / available months)
  const monthlyRevenueSeries = useMemo(() => {
    const byMonth = new Map<string, number>();
    for (const p of payments) {
      const m = p.paymentDate.slice(0, 7);
      if (m) byMonth.set(m, (byMonth.get(m) || 0) + p.amount);
    }
    return Array.from(byMonth.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([ym, amount]) => ({
        month: ym,
        revenue: Math.round(amount * 100) / 100,
      }));
  }, [payments]);

  // Most Ordered Food Items
  const topDishes = useMemo(() => {
    const map = new Map<string, { name: string; category: string; qty: number; revenue: number }>();
    for (const o of filteredOrders) {
      if (o.status === 'Cancelled') continue;
      for (const item of o.items) {
        const prev = map.get(item.name) || {
          name: item.name,
          category: item.category,
          qty: 0,
          revenue: 0,
        };
        prev.qty += item.quantity;
        prev.revenue += item.total;
        map.set(item.name, prev);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
      .slice(0, 8);
  }, [filteredOrders]);

  // Payment Method Breakdown
  const paymentReport = useMemo(() => {
    return PAYMENT_METHODS.map((method) => {
      const rows = filteredPayments.filter((p) => p.method === method);
      const total = rows.reduce((s, p) => s + p.amount, 0);
      return {
        method,
        count: rows.length,
        total: Math.round(total * 100) / 100,
      };
    });
  }, [filteredPayments]);

  // Top Customers by Spend
  const topCustomers = useMemo(() => {
    const map = new Map<string, { name: string; orders: number; reservations: number; spend: number }>();
    for (const c of customers) {
      map.set(c.id, { name: c.fullName, orders: 0, reservations: 0, spend: 0 });
    }
    for (const r of filteredReservations) {
      const rec = map.get(r.customerId);
      if (rec) rec.reservations += 1;
    }
    for (const b of bills) {
      if (!inRange(b.billDate)) continue;
      const rec = map.get(b.customerId);
      if (rec) {
        rec.orders += 1;
        rec.spend += b.paidAmount;
      }
    }
    return Array.from(map.values())
      .filter((c) => c.orders > 0 || c.reservations > 0)
      .sort((a, b) => b.spend - a.spend || b.reservations - a.reservations)
      .slice(0, 6);
  }, [customers, filteredReservations, bills, effectiveRange]);

  const handleExportCsv = () => {
    const headers = ['Date', 'Payment ID', 'Bill ID', 'Customer', 'Table', 'Method', 'Amount'];
    const rows = filteredPayments.map((p) => [
      p.paymentDate.slice(0, 10),
      p.paymentId,
      p.billCode,
      `"${p.customerName.replace(/"/g, '""')}"`,
      p.tableNumber,
      p.method,
      p.amount.toFixed(2),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `restaurant-revenue-report-${effectiveRange.from}-to-${effectiveRange.to}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Date Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            {(
              [
                { id: '7d', label: 'Last 7 Days' },
                { id: '30d', label: 'Last 30 Days' },
                { id: 'month', label: 'This Month' },
                { id: 'all', label: 'All Time' },
                { id: 'custom', label: 'Custom' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPreset(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  preset === opt.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {preset === 'custom' && (
            <div className="flex items-center gap-2 text-xs">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="px-2.5 py-1.5 border border-slate-200 rounded-lg"
              />
              <span className="text-slate-400">to</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="px-2.5 py-1.5 border border-slate-200 rounded-lg"
              />
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          Export CSV
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Daily Revenue (Today)</p>
          <p className="text-xl font-semibold font-mono tabular-nums text-teal-700 mt-1.5">
            {formatCurrency(summary.dailyRevenue, sym)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Monthly Revenue</p>
          <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1.5">
            {formatCurrency(summary.monthlyRevenue, sym)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Selected Range Revenue</p>
          <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1.5">
            {formatCurrency(summary.rangeRevenue, sym)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Total Reservations</p>
          <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1.5">
            {summary.totalRes}
          </p>
          <p className="text-xs text-slate-500 mt-1">In selected period</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">Cancelled Reservations</p>
          <p className="text-xl font-semibold font-mono tabular-nums text-red-700 mt-1.5">
            {summary.cancelledRes}
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            {summary.cancelRate}% cancellation rate
          </p>
        </div>
      </div>

      {/* Revenue Charts: Daily & Monthly */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900">Daily Revenue</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-5">Collected revenue per day in selected range</p>
          {dailyRevenueSeries.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-sm text-slate-400">
              No payment records in this date range.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyRevenueSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} width={52} tickFormatter={(v) => `${sym}${v}`} />
                  <Tooltip
                    formatter={(val) => [formatCurrency(Number(val ?? 0), sym), 'Revenue']}
                    contentStyle={{ borderRadius: 8, borderColor: '#e2e8f0', fontSize: 12 }}
                  />
                  <Bar dataKey="revenue" fill="#0f766e" radius={[6, 6, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900">Monthly Revenue</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-5">Aggregated monthly payment performance</p>
          {monthlyRevenueSeries.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-sm text-slate-400">
              No monthly revenue data yet.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyRevenueSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} width={52} tickFormatter={(v) => `${sym}${v}`} />
                  <Tooltip
                    formatter={(val) => [formatCurrency(Number(val ?? 0), sym), 'Monthly Revenue']}
                    contentStyle={{ borderRadius: 8, borderColor: '#e2e8f0', fontSize: 12 }}
                  />
                  <Bar dataKey="revenue" fill="#334155" radius={[6, 6, 0, 0]} maxBarSize={42} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Most Ordered Food Items + Payment Method Report */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">Most Ordered Food Items</h2>
            <p className="text-xs text-slate-500 mt-0.5">Top selling dishes by quantity and revenue</p>
          </div>
          {topDishes.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No food orders placed in this date range.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-5">Dish</th>
                    <th className="py-2.5 px-4">Category</th>
                    <th className="py-2.5 px-4 text-right">Qty Sold</th>
                    <th className="py-2.5 px-5 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {topDishes.map((dish) => (
                    <tr key={dish.name} className="hover:bg-slate-50/70">
                      <td className="py-3 px-5 font-medium text-slate-900">{dish.name}</td>
                      <td className="py-3 px-4 text-xs text-slate-500">{dish.category}</td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-slate-800 tabular-nums">
                        {dish.qty}
                      </td>
                      <td className="py-3 px-5 text-right font-mono text-xs font-semibold text-teal-800 tabular-nums">
                        {formatCurrency(dish.revenue, sym)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900">Payment Reports</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">Collection breakdown by tender method</p>

          {filteredPayments.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-sm text-slate-400">
              No settled payments in this period.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={paymentReport.filter((p) => p.total > 0)}
                      dataKey="total"
                      nameKey="method"
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={72}
                      paddingAngle={2}
                    >
                      {paymentReport
                        .filter((p) => p.total > 0)
                        .map((entry, idx) => (
                          <Cell key={entry.method} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                    </Pie>
                    <Tooltip
                      formatter={(val) => [formatCurrency(Number(val ?? 0), sym), 'Collected']}
                      contentStyle={{ borderRadius: 8, borderColor: '#e2e8f0', fontSize: 12 }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="divide-y divide-slate-100 border-t border-slate-200">
                {paymentReport.map((row, idx) => (
                  <div key={row.method} className="py-2.5 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                      />
                      <span className="font-medium text-slate-800">{row.method}</span>
                      <span className="text-slate-400 font-mono">({row.count})</span>
                    </div>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(row.total, sym)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Customer Statistics */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Customer Statistics</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {summary.totalCustomers} registered guests · {summary.activeGuests} active ordering guests in selected period
            </p>
          </div>
        </div>
        {topCustomers.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No customer activity in the selected date window.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-5">Customer</th>
                  <th className="py-2.5 px-4 text-right">Reservations</th>
                  <th className="py-2.5 px-4 text-right">Paid Bills</th>
                  <th className="py-2.5 px-5 text-right">Total Spend</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {topCustomers.map((c) => (
                  <tr key={c.name} className="hover:bg-slate-50/70">
                    <td className="py-3 px-5 font-medium text-slate-900">{c.name}</td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {c.reservations}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {c.orders}
                    </td>
                    <td className="py-3 px-5 text-right font-mono text-xs font-semibold text-teal-800 tabular-nums">
                      {formatCurrency(c.spend, sym)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
