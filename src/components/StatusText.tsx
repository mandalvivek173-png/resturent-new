import React from 'react';
import {
  CheckCircle2,
  Clock,
  XCircle,
  Wrench,
  ChefHat,
  Utensils,
  AlertCircle,
  CalendarCheck2,
  CreditCard,
} from 'lucide-react';

type StatusValue = string;

const STATUS_CONFIG: Record<
  string,
  { color: string; icon: React.ComponentType<{ className?: string }> }
> = {
  // Tables
  Available: { color: 'text-emerald-700', icon: CheckCircle2 },
  Reserved: { color: 'text-amber-700', icon: CalendarCheck2 },
  Occupied: { color: 'text-teal-700', icon: Utensils },
  Maintenance: { color: 'text-red-700', icon: Wrench },

  // Reservations
  Pending: { color: 'text-amber-700', icon: Clock },
  Confirmed: { color: 'text-teal-700', icon: CheckCircle2 },
  Completed: { color: 'text-emerald-700', icon: CheckCircle2 },
  Cancelled: { color: 'text-red-700', icon: XCircle },

  // Orders
  Preparing: { color: 'text-amber-700', icon: ChefHat },
  Ready: { color: 'text-teal-700', icon: CheckCircle2 },
  Served: { color: 'text-emerald-700', icon: Utensils },

  // Payments / Bills
  Paid: { color: 'text-emerald-700', icon: CheckCircle2 },
  Unpaid: { color: 'text-red-700', icon: AlertCircle },
  'Partially Paid': { color: 'text-amber-700', icon: CreditCard },

  // User
  active: { color: 'text-emerald-700', icon: CheckCircle2 },
  inactive: { color: 'text-slate-500', icon: XCircle },
};

export function StatusText({ status }: { status: StatusValue }) {
  const cfg = STATUS_CONFIG[status] || { color: 'text-slate-600', icon: Clock };
  const Icon = cfg.icon;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${cfg.color}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{status}</span>
    </span>
  );
}
