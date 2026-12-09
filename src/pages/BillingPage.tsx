import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Receipt,
  CreditCard,
  Printer,
  Download,
  Percent,
  History,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { useToast } from '../context/ToastContext';
import {
  PAYMENT_METHODS,
  type Bill,
  type DiscountType,
  type PaymentMethod,
  type PaymentStatus,
} from '../types';
import {
  calculateBillTotals,
  formatCurrency,
  formatDateTime,
  formatDisplayDate,
  roundMoney,
} from '../utils/helpers';
import { downloadInvoicePdf } from '../utils/invoicePdf';
import { Modal } from '../components/Modal';
import { StatusText } from '../components/StatusText';

interface BillingPageProps {
  externalOpenCreate?: number;
}

export function BillingPage({ externalOpenCreate }: BillingPageProps) {
  const {
    orders,
    bills,
    payments,
    settings,
    generateBillFromOrder,
    updateBillDiscount,
    recordPayment,
  } = useAppData();
  const { notify } = useToast();

  const [activeTab, setActiveTab] = useState<'bills' | 'payments'>('bills');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | PaymentStatus>('All');
  const [methodFilter, setMethodFilter] = useState<'All' | PaymentMethod>('All');

  // Generate Bill Modal
  const [generateOpen, setGenerateOpen] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [discountType, setDiscountType] = useState<DiscountType>('fixed');
  const [discountValue, setDiscountValue] = useState(0);

  // Record Payment Modal
  const [payingBill, setPayingBill] = useState<Bill | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('Credit Card');
  const [payReference, setPayReference] = useState('');

  // Edit Discount Modal
  const [discountBill, setDiscountBill] = useState<Bill | null>(null);
  const [editDiscType, setEditDiscType] = useState<DiscountType>('fixed');
  const [editDiscVal, setEditDiscVal] = useState(0);

  // Printable Invoice Preview Modal
  const [previewBill, setPreviewBill] = useState<Bill | null>(null);

  const [saving, setSaving] = useState(false);

  const sym = settings.currencySymbol || '₹';

  const unbilledOrders = useMemo(
    () => orders.filter((o) => !o.billed && o.status !== 'Cancelled'),
    [orders]
  );

  React.useEffect(() => {
    if (externalOpenCreate && externalOpenCreate > 0) {
      openGenerateModal();
    }
  }, [externalOpenCreate]);

  const openGenerateModal = () => {
    setSelectedOrderId(unbilledOrders[0]?.id || '');
    setDiscountType('fixed');
    setDiscountValue(0);
    setGenerateOpen(true);
  };

  const selectedOrder = useMemo(
    () => unbilledOrders.find((o) => o.id === selectedOrderId) || null,
    [unbilledOrders, selectedOrderId]
  );

  const previewCalc = useMemo(() => {
    if (!selectedOrder) return null;
    return calculateBillTotals(
      selectedOrder.subtotal,
      selectedOrder.taxRate,
      discountType,
      discountValue
    );
  }, [selectedOrder, discountType, discountValue]);

  const handleGenerateBill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    setSaving(true);
    try {
      const bill = await generateBillFromOrder(selectedOrder, discountType, discountValue);
      notify(`Bill ${bill.billId} generated`, 'success', `Final Amount: ${formatCurrency(bill.grandTotal, sym)}`);
      setGenerateOpen(false);
    } catch (err) {
      notify('Could not generate bill', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const openPaymentModal = (bill: Bill) => {
    const remaining = roundMoney(Math.max(0, bill.grandTotal - bill.paidAmount));
    setPayingBill(bill);
    setPayAmount(remaining);
    setPayMethod('UPI');
    setPayReference('');
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingBill) return;
    const remaining = roundMoney(Math.max(0, payingBill.grandTotal - payingBill.paidAmount));
    if (payAmount <= 0 || payAmount > remaining + 0.01) {
      notify('Invalid payment amount', 'error', `Enter an amount up to ${formatCurrency(remaining, sym)}.`);
      return;
    }
    setSaving(true);
    try {
      await recordPayment({
        bill: payingBill,
        amount: payAmount,
        method: payMethod,
        reference: payReference,
      });
      notify(
        'Payment recorded',
        'success',
        `${formatCurrency(payAmount, sym)} received via ${payMethod}`
      );
      setPayingBill(null);
    } catch (err) {
      notify('Payment failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const openDiscountModal = (bill: Bill) => {
    setDiscountBill(bill);
    setEditDiscType(bill.discountType);
    setEditDiscVal(bill.discountValue);
  };

  const handleUpdateDiscount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!discountBill) return;
    setSaving(true);
    try {
      await updateBillDiscount(discountBill, editDiscType, editDiscVal);
      notify('Discount updated', 'success', discountBill.billId);
      setDiscountBill(null);
    } catch (err) {
      notify('Could not update discount', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadPdf = (bill: Bill) => {
    try {
      downloadInvoicePdf(bill, settings);
      notify(`Downloaded ${bill.billId}.pdf`, 'success');
    } catch (err) {
      notify('PDF generation failed', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const filteredBills = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bills.filter((b) => {
      if (statusFilter !== 'All' && b.paymentStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        b.billId.toLowerCase().includes(q) ||
        b.orderCode.toLowerCase().includes(q) ||
        b.customerName.toLowerCase().includes(q) ||
        b.tableNumber.toLowerCase().includes(q)
      );
    });
  }, [bills, search, statusFilter]);

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      if (methodFilter !== 'All' && p.method !== methodFilter) return false;
      if (!q) return true;
      return (
        p.paymentId.toLowerCase().includes(q) ||
        p.billCode.toLowerCase().includes(q) ||
        p.customerName.toLowerCase().includes(q) ||
        (p.reference || '').toLowerCase().includes(q)
      );
    });
  }, [payments, search, methodFilter]);

  const billingSummary = useMemo(() => {
    const totalBilled = bills.reduce((s, b) => s + b.grandTotal, 0);
    const totalCollected = bills.reduce((s, b) => s + b.paidAmount, 0);
    const outstanding = bills.reduce((s, b) => s + Math.max(0, b.grandTotal - b.paidAmount), 0);
    return { totalBilled, totalCollected, outstanding };
  }, [bills]);

  return (
    <div className="space-y-6">
      {/* Financial Summary Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div className="flex flex-wrap items-center gap-6">
          <div>
            <p className="text-xs text-slate-500">Total Invoiced</p>
            <p className="text-lg font-semibold font-mono tabular-nums text-slate-900">
              {formatCurrency(billingSummary.totalBilled, sym)}
            </p>
          </div>
          <div className="h-8 w-px bg-slate-200 hidden sm:block" />
          <div>
            <p className="text-xs text-slate-500">Collected</p>
            <p className="text-lg font-semibold font-mono tabular-nums text-emerald-700">
              {formatCurrency(billingSummary.totalCollected, sym)}
            </p>
          </div>
          <div className="h-8 w-px bg-slate-200 hidden sm:block" />
          <div>
            <p className="text-xs text-slate-500">Outstanding Balance</p>
            <p className="text-lg font-semibold font-mono tabular-nums text-red-700">
              {formatCurrency(billingSummary.outstanding, sym)}
            </p>
          </div>
          <div className="h-8 w-px bg-slate-200 hidden sm:block" />
          <div>
            <p className="text-xs text-slate-500">Unbilled Orders</p>
            <p className="text-lg font-semibold font-mono tabular-nums text-amber-700">
              {unbilledOrders.length}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => setActiveTab('bills')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'bills'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              Invoices ({bills.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('payments')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'payments'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              Payments ({payments.length})
            </button>
          </div>

          <button
            type="button"
            onClick={openGenerateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Generate Bill
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 no-print">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              activeTab === 'bills'
                ? 'Search bill ID, order ID, customer, table...'
                : 'Search payment ID, bill, customer, reference...'
            }
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
          />
        </div>

        {activeTab === 'bills' ? (
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 overflow-x-auto">
            {(['All', 'Paid', 'Partially Paid', 'Unpaid'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 overflow-x-auto">
            {(['All', ...PAYMENT_METHODS] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMethodFilter(m)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  methodFilter === m
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* TAB 1: BILLS TABLE */}
      {activeTab === 'bills' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden no-print">
          {filteredBills.length === 0 ? (
            <div className="p-12 text-center">
              <Receipt className="w-8 h-8 text-slate-300 mx-auto mb-3" />
              <h3 className="text-base font-medium text-slate-900">No invoices found</h3>
              <p className="text-sm text-slate-500 mt-1">
                Generate a customer bill automatically from any active or served food order.
              </p>
              {unbilledOrders.length > 0 && (
                <button
                  type="button"
                  onClick={openGenerateModal}
                  className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
                >
                  <Plus className="w-4 h-4" />
                  Generate Bill ({unbilledOrders.length} Ready)
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">Invoice / Order</th>
                    <th className="py-3 px-4">Customer & Table</th>
                    <th className="py-3 px-4 text-right">Subtotal</th>
                    <th className="py-3 px-4 text-right">Tax / Disc</th>
                    <th className="py-3 px-4 text-right">Grand Total</th>
                    <th className="py-3 px-4">Payment</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredBills.map((b) => {
                    const balance = Math.max(0, roundMoney(b.grandTotal - b.paidAmount));
                    return (
                      <tr key={b.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <p className="font-mono text-xs font-semibold text-slate-900">{b.billId}</p>
                          <p className="text-xs text-slate-500 font-mono">
                            {b.orderCode} · {formatDisplayDate(b.billDate)}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <p className="font-medium text-slate-900">{b.customerName}</p>
                          <p className="text-xs text-slate-500 font-mono">Table {b.tableNumber}</p>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                          {formatCurrency(b.subtotal, sym)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                          <p>+{formatCurrency(b.tax, sym)} ({b.taxRate}%)</p>
                          {b.discountAmount > 0 && (
                            <p className="text-emerald-700">-{formatCurrency(b.discountAmount, sym)}</p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                            {formatCurrency(b.grandTotal, sym)}
                          </p>
                          {balance > 0 && (
                            <p className="text-[11px] font-mono text-red-600 tabular-nums">
                              Due: {formatCurrency(balance, sym)}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <StatusText status={b.paymentStatus} />
                          <p className="text-xs text-slate-500 mt-0.5">{b.paymentMethod}</p>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {b.paymentStatus !== 'Paid' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openPaymentModal(b)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors whitespace-nowrap"
                                >
                                  <CreditCard className="w-3.5 h-3.5" />
                                  Pay
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openDiscountModal(b)}
                                  className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                                  title="Apply or edit discount"
                                >
                                  <Percent className="w-4 h-4" />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => setPreviewBill(b)}
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                              title="Preview & Print Bill"
                            >
                              <Printer className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadPdf(b)}
                              className="p-1.5 text-slate-500 hover:text-teal-700 hover:bg-teal-50 rounded-md"
                              title="Download Invoice PDF"
                            >
                              <Download className="w-4 h-4" />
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
      )}

      {/* TAB 2: PAYMENT HISTORY LEDGER */}
      {activeTab === 'payments' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden no-print">
          {filteredPayments.length === 0 ? (
            <div className="p-12 text-center">
              <CreditCard className="w-8 h-8 text-slate-300 mx-auto mb-3" />
              <h3 className="text-base font-medium text-slate-900">No payments recorded</h3>
              <p className="text-sm text-slate-500 mt-1">
                Payments settled against customer bills appear automatically in this ledger.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">Payment ID</th>
                    <th className="py-3 px-4">Invoice</th>
                    <th className="py-3 px-4">Customer & Table</th>
                    <th className="py-3 px-4">Method & Ref</th>
                    <th className="py-3 px-4">Date & Time</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredPayments.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/80">
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {p.paymentId}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                        {p.billCode}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className="font-medium text-slate-900">{p.customerName}</p>
                        <p className="text-xs text-slate-500 font-mono">Table {p.tableNumber}</p>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className="text-xs font-medium text-slate-800">{p.method}</p>
                        {p.reference && (
                          <p className="text-xs text-slate-500 font-mono">{p.reference}</p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                        {formatDateTime(p.paymentDate)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-sm font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                        {formatCurrency(p.amount, sym)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* GENERATE BILL MODAL */}
      <Modal
        open={generateOpen}
        onClose={() => setGenerateOpen(false)}
        title="Generate Customer Bill"
        subtitle="Automatically calculates food subtotal, applicable tax, discount, and final amount from an order."
        maxWidth="lg"
      >
        {unbilledOrders.length === 0 ? (
          <div className="py-6 text-center space-y-2">
            <p className="text-sm font-medium text-slate-900">All active orders have already been billed.</p>
            <p className="text-xs text-slate-500">
              Create a new food order first in the Orders module to generate a new bill.
            </p>
          </div>
        ) : (
          <form onSubmit={handleGenerateBill} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Select Order *
              </label>
              <select
                required
                value={selectedOrderId}
                onChange={(e) => setSelectedOrderId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              >
                {unbilledOrders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.orderId} — {o.customerName} (Table {o.tableNumber}) · {formatCurrency(o.subtotal, sym)}
                  </option>
                ))}
              </select>
            </div>

            {selectedOrder && previewCalc && (
              <>
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-44 overflow-y-auto">
                  {selectedOrder.items.map((item) => (
                    <div key={item.menuItemId} className="px-3.5 py-2 flex items-center justify-between text-xs">
                      <span className="text-slate-800">
                        {item.quantity}x {item.name}
                      </span>
                      <span className="font-mono text-slate-700 tabular-nums">
                        {formatCurrency(item.total, sym)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Discount Type
                    </label>
                    <select
                      value={discountType}
                      onChange={(e) => setDiscountType(e.target.value as DiscountType)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                    >
                      <option value="fixed">Fixed Amount ({sym})</option>
                      <option value="percent">Percentage (%)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Discount Value
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={discountType === 'percent' ? 100 : selectedOrder.subtotal}
                      step="0.01"
                      value={discountValue}
                      onChange={(e) => setDiscountValue(Math.max(0, Number(e.target.value)))}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                    />
                  </div>
                </div>

                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Food Subtotal</span>
                    <span className="font-mono tabular-nums">{formatCurrency(selectedOrder.subtotal, sym)}</span>
                  </div>
                  {previewCalc.discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Discount</span>
                      <span className="font-mono tabular-nums">-{formatCurrency(previewCalc.discountAmount, sym)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-600">
                    <span>Tax ({selectedOrder.taxRate}%)</span>
                    <span className="font-mono tabular-nums">{formatCurrency(previewCalc.tax, sym)}</span>
                  </div>
                  <div className="flex justify-between text-sm font-semibold text-slate-900 pt-2 border-t border-slate-200">
                    <span>Final Payable Amount</span>
                    <span className="font-mono tabular-nums">{formatCurrency(previewCalc.grandTotal, sym)}</span>
                  </div>
                </div>
              </>
            )}

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setGenerateOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || !selectedOrder}
                className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg disabled:opacity-50"
              >
                {saving ? 'Generating...' : 'Generate Invoice'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* RECORD PAYMENT MODAL */}
      <Modal
        open={Boolean(payingBill)}
        onClose={() => setPayingBill(null)}
        title={payingBill ? `Record Payment — ${payingBill.billId}` : ''}
        subtitle={
          payingBill
            ? `${payingBill.customerName} · Table ${payingBill.tableNumber} · Balance Due: ${formatCurrency(
                Math.max(0, payingBill.grandTotal - payingBill.paidAmount),
                sym
              )}`
            : ''
        }
        maxWidth="md"
      >
        {payingBill && (
          <form onSubmit={handleRecordPayment} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Payment Amount ({sym}) *
                </label>
                <input
                  type="number"
                  required
                  min={0.01}
                  max={roundMoney(Math.max(0.01, payingBill.grandTotal - payingBill.paidAmount))}
                  step="0.01"
                  value={payAmount}
                  onChange={(e) => setPayAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Payment Method *
                </label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Transaction Reference / Receipt Note
              </label>
              <input
                type="text"
                maxLength={100}
                value={payReference}
                onChange={(e) => setPayReference(e.target.value)}
                placeholder="e.g., UPI-90231, VISA-4412, Cash counter"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setPayingBill(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg disabled:opacity-50"
              >
                {saving ? 'Recording...' : `Record ${formatCurrency(payAmount, sym)}`}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* EDIT DISCOUNT MODAL */}
      <Modal
        open={Boolean(discountBill)}
        onClose={() => setDiscountBill(null)}
        title={discountBill ? `Adjust Discount — ${discountBill.billId}` : ''}
        maxWidth="sm"
      >
        {discountBill && (
          <form onSubmit={handleUpdateDiscount} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Type</label>
                <select
                  value={editDiscType}
                  onChange={(e) => setEditDiscType(e.target.value as DiscountType)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                >
                  <option value="fixed">Fixed ({sym})</option>
                  <option value="percent">Percent (%)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Value</label>
                <input
                  type="number"
                  min={0}
                  max={editDiscType === 'percent' ? 100 : discountBill.subtotal}
                  step="0.01"
                  value={editDiscVal}
                  onChange={(e) => setEditDiscVal(Math.max(0, Number(e.target.value)))}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setDiscountBill(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg disabled:opacity-50"
              >
                Apply Discount
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* PRINTABLE INVOICE PREVIEW MODAL */}
      <Modal
        open={Boolean(previewBill)}
        onClose={() => setPreviewBill(null)}
        title={previewBill ? `Invoice ${previewBill.billId}` : ''}
        maxWidth="lg"
      >
        {previewBill && (
          <div className="space-y-6">
            <div className="border border-slate-200 rounded-xl p-6 bg-white space-y-5">
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">{settings.restaurantName}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">{settings.address}</p>
                  <p className="text-xs text-slate-500">
                    {settings.phone} · {settings.email}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-mono font-semibold text-slate-900">{previewBill.billId}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{formatDisplayDate(previewBill.billDate)}</p>
                  <div className="mt-1">
                    <StatusText status={previewBill.paymentStatus} />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap justify-between gap-4 text-xs text-slate-600">
                <div>
                  <p className="text-slate-400">Guest</p>
                  <p className="text-sm font-medium text-slate-900">{previewBill.customerName}</p>
                </div>
                <div>
                  <p className="text-slate-400">Table & Order</p>
                  <p className="font-mono text-slate-800">
                    Table {previewBill.tableNumber} · {previewBill.orderCode}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Payment Method</p>
                  <p className="text-slate-800">{previewBill.paymentMethod}</p>
                </div>
              </div>

              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-y border-slate-200 text-slate-500">
                    <th className="py-2">Item</th>
                    <th className="py-2 text-right">Qty</th>
                    <th className="py-2 text-right">Price</th>
                    <th className="py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {previewBill.items.map((item) => (
                    <tr key={item.menuItemId}>
                      <td className="py-2.5 text-slate-900">{item.name}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{item.quantity}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{formatCurrency(item.price, sym)}</td>
                      <td className="py-2.5 text-right font-mono font-medium tabular-nums">
                        {formatCurrency(item.total, sym)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="pt-3 border-t border-slate-200 max-w-xs ml-auto space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">{formatCurrency(previewBill.subtotal, sym)}</span>
                </div>
                {previewBill.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>
                      Discount {previewBill.discountType === 'percent' ? `(${previewBill.discountValue}%)` : ''}
                    </span>
                    <span className="font-mono tabular-nums">-{formatCurrency(previewBill.discountAmount, sym)}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>Tax ({previewBill.taxRate}%)</span>
                  <span className="font-mono tabular-nums">{formatCurrency(previewBill.tax, sym)}</span>
                </div>
                <div className="flex justify-between text-sm font-semibold text-slate-900 pt-2 border-t border-slate-200">
                  <span>Grand Total</span>
                  <span className="font-mono tabular-nums">{formatCurrency(previewBill.grandTotal, sym)}</span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>Paid</span>
                  <span className="font-mono tabular-nums">{formatCurrency(previewBill.paidAmount, sym)}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
              >
                <Printer className="w-4 h-4" />
                Print Bill
              </button>
              <button
                type="button"
                onClick={() => handleDownloadPdf(previewBill)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
              >
                <Download className="w-4 h-4" />
                Download PDF
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Dedicated Print-Only View when previewBill is active */}
      {previewBill && (
        <div className="hidden print-only p-8 bg-white text-slate-900">
          <h1 className="text-xl font-bold">{settings.restaurantName}</h1>
          <p className="text-xs text-slate-600">{settings.address} | {settings.phone}</p>
          <hr className="my-4" />
          <div className="flex justify-between text-sm mb-4">
            <div>
              <p><strong>Invoice:</strong> {previewBill.billId}</p>
              <p><strong>Customer:</strong> {previewBill.customerName}</p>
              <p><strong>Table:</strong> {previewBill.tableNumber}</p>
            </div>
            <div className="text-right">
              <p><strong>Date:</strong> {formatDisplayDate(previewBill.billDate)}</p>
              <p><strong>Status:</strong> {previewBill.paymentStatus}</p>
              <p><strong>Method:</strong> {previewBill.paymentMethod}</p>
            </div>
          </div>
          <table className="w-full text-left border-collapse text-sm mb-4">
            <thead>
              <tr className="border-y border-slate-300">
                <th className="py-2">Item</th>
                <th className="py-2 text-right">Qty</th>
                <th className="py-2 text-right">Price</th>
                <th className="py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {previewBill.items.map((item) => (
                <tr key={item.menuItemId} className="border-b border-slate-200">
                  <td className="py-2">{item.name}</td>
                  <td className="py-2 text-right">{item.quantity}</td>
                  <td className="py-2 text-right">{formatCurrency(item.price, sym)}</td>
                  <td className="py-2 text-right">{formatCurrency(item.total, sym)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="text-right text-sm space-y-1">
            <p>Subtotal: {formatCurrency(previewBill.subtotal, sym)}</p>
            {previewBill.discountAmount > 0 && (
              <p>Discount: -{formatCurrency(previewBill.discountAmount, sym)}</p>
            )}
            <p>Tax ({previewBill.taxRate}%): {formatCurrency(previewBill.tax, sym)}</p>
            <p className="text-base font-bold">Grand Total: {formatCurrency(previewBill.grandTotal, sym)}</p>
            <p>Paid: {formatCurrency(previewBill.paidAmount, sym)}</p>
          </div>
        </div>
      )}
    </div>
  );
}
