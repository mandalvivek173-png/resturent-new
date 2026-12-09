import React, { useState } from 'react';
import {
  LayoutDashboard,
  Users,
  Grid2x2,
  CalendarClock,
  UtensilsCrossed,
  Receipt,
  BarChart3,
  Settings,
  LogOut,
  Menu,
  X,
  Plus,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import type { NavModule } from '../types';

interface LayoutProps {
  activeModule: NavModule;
  onSelectModule: (mod: NavModule) => void;
  onQuickAction: () => void;
  quickActionLabel: string;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavModule;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'tables', label: 'Tables', icon: Grid2x2 },
  { id: 'reservations', label: 'Reservations', icon: CalendarClock },
  { id: 'orders', label: 'Orders', icon: UtensilsCrossed },
  { id: 'billing', label: 'Billing', icon: Receipt },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const MODULE_TITLES: Record<NavModule, string> = {
  dashboard: 'Overview Dashboard',
  customers: 'Customers Directory',
  tables: 'Restaurant Tables',
  reservations: 'Table Reservations',
  orders: 'Food Orders & Kitchen',
  billing: 'Billing & Payments',
  reports: 'Reports & Analytics',
  settings: 'Restaurant Settings',
};

export function Layout({
  activeModule,
  onSelectModule,
  onQuickAction,
  quickActionLabel,
  children,
}: LayoutProps) {
  const { userProfile, activePortalMode, isAdmin, settings, setActivePortalMode, logout } =
    useAppData();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNavClick = (mod: NavModule) => {
    onSelectModule(mod);
    setMobileMenuOpen(false);
  };

  const roleLabel =
    isAdmin && activePortalMode === 'admin' ? 'Administrator' : 'Staff Member';

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      {/* Brand Wordmark */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 shrink-0">
        <button
          type="button"
          onClick={() => handleNavClick('dashboard')}
          className="flex items-center gap-2.5 text-left min-w-0"
        >
          <div className="w-8 h-8 rounded-lg bg-teal-700 text-white flex items-center justify-center shrink-0">
            <UtensilsCrossed className="w-4 h-4" />
          </div>
          <span className="text-base font-semibold text-slate-900 tracking-tight truncate font-display">
            {settings.restaurantName.split(' ')[0] || 'TableFlow'}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-800 rounded-md"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary Navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeModule === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-teal-50 text-teal-800'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  active ? 'text-teal-700' : 'text-slate-400'
                }`}
              />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Account Footer + Customer View Switch + Logout */}
      <div className="p-3 border-t border-slate-200 shrink-0 space-y-1.5">
        <div className="px-3 py-2">
          <p className="text-sm font-medium text-slate-900 truncate">
            {userProfile?.displayName || 'User'}
          </p>
          <p className="text-xs text-slate-500 truncate mt-0.5">
            {roleLabel} · {userProfile?.email}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setActivePortalMode('customer');
            setMobileMenuOpen(false);
          }}
          className="w-full flex items-center gap-3 px-3 py-2 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <UtensilsCrossed className="w-3.5 h-3.5 shrink-0" />
          <span>Open Customer Portal</span>
        </button>
        <button
          type="button"
          onClick={() => void logout()}
          className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden flex no-print"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] h-full">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg shrink-0"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">
                {settings.restaurantName}
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="text-base font-semibold text-slate-900 truncate">
                {MODULE_TITLES[activeModule]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onQuickAction}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>{quickActionLabel}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
