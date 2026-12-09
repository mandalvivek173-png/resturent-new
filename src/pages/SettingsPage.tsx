import React, { useEffect, useState } from 'react';
import { Database, Save, ShieldCheck, Users } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { useToast } from '../context/ToastContext';
import type { UserRole, UserStatus } from '../types';
import { StatusText } from '../components/StatusText';

export function SettingsPage() {
  const {
    settings,
    users,
    userProfile,
    isAdmin,
    activePortalMode,
    setActivePortalMode,
    saveSettings,
    updateStaffRoleStatus,
    loadSampleData,
  } = useAppData();
  const { notify } = useToast();

  const [form, setForm] = useState({
    restaurantName: settings.restaurantName,
    tagline: settings.tagline,
    phone: settings.phone,
    email: settings.email,
    address: settings.address,
    currencySymbol: settings.currencySymbol,
    defaultTaxRate: settings.defaultTaxRate,
    defaultSlotMinutes: settings.defaultSlotMinutes,
    openTime: settings.openTime,
    closeTime: settings.closeTime,
  });
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    setForm({
      restaurantName: settings.restaurantName,
      tagline: settings.tagline,
      phone: settings.phone,
      email: settings.email,
      address: settings.address,
      currencySymbol: settings.currencySymbol,
      defaultTaxRate: settings.defaultTaxRate,
      defaultSlotMinutes: settings.defaultSlotMinutes,
      openTime: settings.openTime,
      closeTime: settings.closeTime,
    });
  }, [settings]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSaving(true);
    try {
      await saveSettings(form);
      notify('Restaurant settings saved', 'success');
    } catch (err) {
      notify('Unable to save settings', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleUserRoleUpdate = async (
    uid: string,
    displayName: string,
    email: string,
    role: UserRole,
    status: UserStatus
  ) => {
    try {
      await updateStaffRoleStatus(uid, { displayName, email, role, status });
      notify('Team member permissions updated', 'success', `${displayName} (${role})`);
    } catch (err) {
      notify('Could not update user', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await loadSampleData();
      notify('Sample data loaded into Firestore', 'success');
    } catch (err) {
      notify('Could not load sample data', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Restaurant Configuration */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="pb-4 border-b border-slate-200 mb-5">
          <h2 className="text-base font-semibold text-slate-900">Restaurant Profile & Billing Rules</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {isAdmin
              ? 'Configure branding shown on printed and PDF invoices, default tax rate, and dining hours.'
              : 'View restaurant configuration. Contact an Administrator to edit these settings.'}
          </p>
        </div>

        <form onSubmit={handleSaveSettings} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Restaurant Name
              </label>
              <input
                type="text"
                required
                disabled={!isAdmin}
                maxLength={100}
                value={form.restaurantName}
                onChange={(e) => setForm((f) => ({ ...f, restaurantName: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Tagline
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                maxLength={150}
                value={form.tagline}
                onChange={(e) => setForm((f) => ({ ...f, tagline: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 disabled:bg-slate-50"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Phone</label>
              <input
                type="text"
                disabled={!isAdmin}
                maxLength={30}
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Email</label>
              <input
                type="email"
                disabled={!isAdmin}
                maxLength={120}
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 disabled:bg-slate-50"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Address</label>
            <input
              type="text"
              disabled={!isAdmin}
              maxLength={250}
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 disabled:bg-slate-50"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Currency</label>
              <select
                disabled={!isAdmin}
                value={form.currencySymbol}
                onChange={(e) => setForm((f) => ({ ...f, currencySymbol: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 disabled:bg-slate-50"
              >
                <option value="₹">₹ (INR)</option>
                <option value="$">$ (USD)</option>
                <option value="€">€ (EUR)</option>
                <option value="£">£ (GBP)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Tax Rate (%)</label>
              <input
                type="number"
                disabled={!isAdmin}
                min={0}
                max={30}
                step="0.5"
                value={form.defaultTaxRate}
                onChange={(e) => setForm((f) => ({ ...f, defaultTaxRate: Number(e.target.value) }))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Slot (mins)</label>
              <select
                disabled={!isAdmin}
                value={form.defaultSlotMinutes}
                onChange={(e) => setForm((f) => ({ ...f, defaultSlotMinutes: Number(e.target.value) }))}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 disabled:bg-slate-50"
              >
                <option value={60}>60</option>
                <option value={90}>90</option>
                <option value={120}>120</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Opens</label>
              <input
                type="time"
                disabled={!isAdmin}
                value={form.openTime}
                onChange={(e) => setForm((f) => ({ ...f, openTime: e.target.value }))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Closes</label>
              <input
                type="time"
                disabled={!isAdmin}
                value={form.closeTime}
                onChange={(e) => setForm((f) => ({ ...f, closeTime: e.target.value }))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 disabled:bg-slate-50"
              />
            </div>
          </div>

          {isAdmin && (
            <div className="pt-3 border-t border-slate-200 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          )}
        </form>
      </section>

      {/* Active Workspace View Mode (For Admins) */}
      {isAdmin && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Workspace Portal View</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Switch between Administrator and Staff label mode for your active session.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 shrink-0">
            <button
              type="button"
              onClick={() => setActivePortalMode('admin')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                activePortalMode === 'admin'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Admin Mode
            </button>
            <button
              type="button"
              onClick={() => setActivePortalMode('staff')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                activePortalMode === 'staff'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Staff Mode
            </button>
            <button
              type="button"
              onClick={() => setActivePortalMode('customer')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                activePortalMode === 'customer'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Customer Portal
            </button>
          </div>
        </section>
      )}

      {/* Team & Role Access Management (Admin only) */}
      {isAdmin && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">Staff & Customer Accounts</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Manage Firebase-authenticated user roles and active access status.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">User</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const isSelf = u.uid === userProfile?.uid;
                  return (
                    <tr key={u.id}>
                      <td className="py-3.5 px-5">
                        <p className="font-medium text-slate-900">
                          {u.displayName} {isSelf && <span className="text-xs text-slate-400">(You)</span>}
                        </p>
                        <p className="text-xs text-slate-500">{u.email}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <select
                          disabled={isSelf}
                          value={u.role}
                          onChange={(e) =>
                            void handleUserRoleUpdate(
                              u.uid,
                              u.displayName,
                              u.email,
                              e.target.value as UserRole,
                              u.status
                            )
                          }
                          className="text-xs bg-white border border-slate-200 rounded-md px-2.5 py-1.5 disabled:bg-slate-50"
                        >
                          <option value="admin">Admin</option>
                          <option value="staff">Staff</option>
                          <option value="customer">Customer</option>
                        </select>
                      </td>
                      <td className="py-3.5 px-5">
                        {isSelf ? (
                          <StatusText status={u.status} />
                        ) : (
                          <select
                            value={u.status}
                            onChange={(e) =>
                              void handleUserRoleUpdate(
                                u.uid,
                                u.displayName,
                                u.email,
                                u.role,
                                e.target.value as UserStatus
                              )
                            }
                            className="text-xs bg-white border border-slate-200 rounded-md px-2.5 py-1.5"
                          >
                            <option value="active">Active</option>
                            <option value="inactive">Inactive</option>
                          </select>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Sample Dataset Utility */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Starter Sample Dataset</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Populate 8 dining tables, 24 curated dishes priced in ₹ across 6 categories, 5 customers, reservations, orders, and bills.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleSeed()}
          disabled={seeding}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          <Database className="w-4 h-4 text-teal-700" />
          {seeding ? 'Populating...' : 'Load Sample Data'}
        </button>
      </section>
    </div>
  );
}
