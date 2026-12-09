import React, { useState } from 'react';
import { ShieldCheck, Users, UtensilsCrossed, CalendarCheck, Receipt, AlertCircle } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import type { UserRole } from '../types';

export function LoginScreen() {
  const { signInWithRole } = useAppData();
  const [selectedRole, setSelectedRole] = useState<UserRole>('admin');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const handleSignIn = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      await signInWithRole(selectedRole);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in could not be completed.';
      if (!msg.includes('popup-closed-by-user')) {
        setErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 grid grid-cols-1 lg:grid-cols-12">
      {/* Left Architectural Visual Panel */}
      <div className="relative hidden lg:flex lg:col-span-6 bg-slate-900 overflow-hidden flex-col justify-between p-12">
        {!imgFailed ? (
          <img
            src="/src/assets/images/login_dining_interior_1796658571956.jpg"
            alt="Contemporary restaurant dining floor prepared for evening service"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-80"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/35" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-teal-600 text-white flex items-center justify-center">
            <UtensilsCrossed className="w-5 h-5" />
          </div>
          <span className="text-lg font-semibold text-white tracking-tight font-display">
            TableFlow
          </span>
        </div>

        <div className="relative z-10 max-w-md space-y-6">
          <h1 className="text-3xl font-semibold text-white leading-tight tracking-tight">
            Centralized floor operations, smart reservations, and instant table billing.
          </h1>
          <div className="grid grid-cols-1 gap-3.5 pt-2 border-t border-white/15 text-sm text-slate-200">
            <div className="flex items-start gap-3">
              <CalendarCheck className="w-4 h-4 text-teal-400 mt-0.5 shrink-0" />
              <span>Conflict-free table scheduling with automatic seating capacity matching.</span>
            </div>
            <div className="flex items-start gap-3">
              <Receipt className="w-4 h-4 text-teal-400 mt-0.5 shrink-0" />
              <span>Automated order-to-invoice calculation with tax, discounts, and PDF receipts.</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right Authentication Panel */}
      <div className="lg:col-span-6 flex flex-col justify-center items-center px-6 py-12 sm:px-12">
        <div className="w-full max-w-md">
          <div className="flex items-center gap-2.5 lg:hidden mb-8">
            <div className="w-9 h-9 rounded-lg bg-teal-700 text-white flex items-center justify-center">
              <UtensilsCrossed className="w-5 h-5" />
            </div>
            <span className="text-lg font-semibold text-slate-900 tracking-tight font-display">
              TableFlow
            </span>
          </div>

          <div className="mb-8">
            <h2 className="text-2xl font-semibold text-slate-900 tracking-tight">
              Restaurant Management Portal
            </h2>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Choose your workspace access level and sign in with your verified Google account.
            </p>
          </div>

          {/* Role Portal Selector */}
          <div className="mb-6">
            <label className="block text-xs font-medium text-slate-600 mb-2">
              Access Portal
            </label>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => setSelectedRole('customer')}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-2 text-xs sm:text-sm font-medium rounded-md transition-all whitespace-nowrap shrink-0 ${
                  selectedRole === 'customer'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <UtensilsCrossed className="w-4 h-4 shrink-0" />
                Customer
              </button>
              <button
                type="button"
                onClick={() => setSelectedRole('staff')}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-2 text-xs sm:text-sm font-medium rounded-md transition-all whitespace-nowrap shrink-0 ${
                  selectedRole === 'staff'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Users className="w-4 h-4 shrink-0" />
                Staff
              </button>
              <button
                type="button"
                onClick={() => setSelectedRole('admin')}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-2 text-xs sm:text-sm font-medium rounded-md transition-all whitespace-nowrap shrink-0 ${
                  selectedRole === 'admin'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                Admin
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div>
              <p className="text-sm font-medium text-slate-900">
                {selectedRole === 'customer'
                  ? 'Customer Dining Portal'
                  : selectedRole === 'admin'
                  ? 'Administrator Workspace'
                  : 'Floor & Kitchen Staff Workspace'}
              </p>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                {selectedRole === 'customer'
                  ? 'Reserve available tables online, order dishes from the live menu, pay online via UPI or Card, and download your payment invoice PDF.'
                  : selectedRole === 'admin'
                  ? 'Full management over restaurant tables, menu catalog, reservations, billing, revenue analytics, team roles, and global settings.'
                  : 'Day-to-day floor access to manage guests, book available tables, process food orders, and settle customer bills.'}
              </p>
            </div>

            {errorMsg && (
              <div className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleSignIn}
              disabled={loading}
              className="w-full flex items-center justify-center gap-3 px-4 py-3 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.38-1.54 4.04-5.27 4.04-3.17 0-5.76-2.63-5.76-5.87s2.59-5.87 5.76-5.87c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 3.85 14.69 3 12.17 3 7.11 3 3 7.11 3 12.25s4.11 9.25 9.17 9.25c5.29 0 8.8-3.72 8.8-8.96 0-.6-.06-1.06-.15-1.44z"
                />
              </svg>
              {loading
                ? 'Signing in...'
                : `Continue with Google (${
                    selectedRole === 'customer'
                      ? 'Customer'
                      : selectedRole === 'admin'
                      ? 'Admin'
                      : 'Staff'
                  })`}
            </button>

            <p className="text-xs text-slate-500 text-center">
              Protected by Firebase Authentication & Cloud Firestore role-based access rules.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
