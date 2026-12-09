import React, { useState } from 'react';
import { UtensilsCrossed } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { LoginScreen } from './components/LoginScreen';
import { AppDataProvider, useAppData } from './context/AppDataContext';
import { ToastProvider } from './context/ToastContext';
import { BillingPage } from './pages/BillingPage';
import { CustomerPortalPage } from './pages/CustomerPortalPage';
import { CustomersPage } from './pages/CustomersPage';
import { DashboardPage } from './pages/DashboardPage';
import { OrdersPage } from './pages/OrdersPage';
import { ReportsPage } from './pages/ReportsPage';
import { ReservationsPage } from './pages/ReservationsPage';
import { SettingsPage } from './pages/SettingsPage';
import { TablesPage } from './pages/TablesPage';
import type { NavModule } from './types';

const QUICK_ACTION_LABELS: Record<NavModule, string> = {
  dashboard: 'New Reservation',
  customers: 'Add Customer',
  tables: 'Add Table',
  reservations: 'New Reservation',
  orders: 'New Order',
  billing: 'Generate Bill',
  reports: 'New Reservation',
  settings: 'New Reservation',
};

function ProtectedWorkspace() {
  const { firebaseUser, authReady, activePortalMode, isStaffOrAdmin } = useAppData();
  const [activeModule, setActiveModule] = useState<NavModule>('dashboard');
  const [triggerCounters, setTriggerCounters] = useState<Record<NavModule, number>>({
    dashboard: 0,
    customers: 0,
    tables: 0,
    reservations: 0,
    orders: 0,
    billing: 0,
    reports: 0,
    settings: 0,
  });

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-teal-700 text-white flex items-center justify-center">
          <UtensilsCrossed className="w-5 h-5" />
        </div>
        <p className="text-sm font-medium text-slate-600">Connecting to restaurant workspace...</p>
      </div>
    );
  }

  if (!firebaseUser) {
    return <LoginScreen />;
  }

  if (!isStaffOrAdmin || activePortalMode === 'customer') {
    return <CustomerPortalPage />;
  }

  const handleQuickAction = () => {
    const targetMod: NavModule =
      activeModule === 'dashboard' || activeModule === 'reports' || activeModule === 'settings'
        ? 'reservations'
        : activeModule;
    setActiveModule(targetMod);
    setTriggerCounters((prev) => ({ ...prev, [targetMod]: prev[targetMod] + 1 }));
  };

  return (
    <Layout
      activeModule={activeModule}
      onSelectModule={setActiveModule}
      onQuickAction={handleQuickAction}
      quickActionLabel={QUICK_ACTION_LABELS[activeModule]}
    >
      {activeModule === 'dashboard' && <DashboardPage onNavigate={setActiveModule} />}
      {activeModule === 'customers' && (
        <CustomersPage externalOpenCreate={triggerCounters.customers} />
      )}
      {activeModule === 'tables' && (
        <TablesPage externalOpenCreate={triggerCounters.tables} />
      )}
      {activeModule === 'reservations' && (
        <ReservationsPage externalOpenCreate={triggerCounters.reservations} />
      )}
      {activeModule === 'orders' && (
        <OrdersPage
          externalOpenCreate={triggerCounters.orders}
          onGoToBilling={() => setActiveModule('billing')}
        />
      )}
      {activeModule === 'billing' && (
        <BillingPage externalOpenCreate={triggerCounters.billing} />
      )}
      {activeModule === 'reports' && <ReportsPage />}
      {activeModule === 'settings' && <SettingsPage />}
    </Layout>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AppDataProvider>
          <ProtectedWorkspace />
        </AppDataProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
