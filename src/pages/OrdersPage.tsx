import React, { useMemo, useState } from 'react';
import {
  Plus,
  Minus,
  Search,
  Trash2,
  Receipt,
  UtensilsCrossed,
  Pencil,
  ShoppingBag,
  BookOpen,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { useToast } from '../context/ToastContext';
import {
  MENU_CATEGORIES,
  ORDER_STATUSES,
  type MenuCategory,
  type MenuItem,
  type Order,
  type OrderLineItem,
  type OrderStatus,
} from '../types';
import {
  calculateOrderTotals,
  formatCurrency,
  formatDateTime,
  roundMoney,
} from '../utils/helpers';
import { ConfirmDialog, Modal } from '../components/Modal';
import { StatusText } from '../components/StatusText';

interface OrdersPageProps {
  externalOpenCreate?: number;
  onGoToBilling: () => void;
}

export function OrdersPage({ externalOpenCreate, onGoToBilling }: OrdersPageProps) {
  const {
    customers,
    tables,
    menuItems,
    orders,
    settings,
    isAdmin,
    createOrder,
    updateOrderStatus,
    updateOrderItems,
    deleteOrder,
    generateBillFromOrder,
    addMenuItem,
    updateMenuItem,
    toggleMenuItemAvailability,
    deleteMenuItem,
    loadRupeeMenu,
  } = useAppData();
  const { notify } = useToast();

  const [activeTab, setActiveTab] = useState<'orders' | 'menu'>('orders');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | OrderStatus>('All');

  // Order Creation / Edit Modal
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [menuCategoryFilter, setMenuCategoryFilter] = useState<'All' | MenuCategory>('All');
  const [menuSearch, setMenuSearch] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState('walk-in');
  const [walkInName, setWalkInName] = useState('Walk-in Guest');
  const [selectedTableId, setSelectedTableId] = useState('');
  const [cart, setCart] = useState<OrderLineItem[]>([]);
  const [orderNotes, setOrderNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [orderError, setOrderError] = useState('');
  const [deletingOrder, setDeletingOrder] = useState<Order | null>(null);

  // Menu Management Modal
  const [menuModalOpen, setMenuModalOpen] = useState(false);
  const [editingMenuItem, setEditingMenuItem] = useState<MenuItem | null>(null);
  const [deletingMenuItem, setDeletingMenuItem] = useState<MenuItem | null>(null);
  const [menuForm, setMenuForm] = useState({
    name: '',
    category: 'Main Course' as MenuCategory,
    price: 250,
    description: '',
    available: true,
  });

  const sym = settings.currencySymbol || '₹';
  const taxRate = settings.defaultTaxRate ?? 5;

  React.useEffect(() => {
    if (externalOpenCreate && externalOpenCreate > 0) {
      openNewOrderModal();
    }
  }, [externalOpenCreate]);

  const openNewOrderModal = () => {
    setEditingOrder(null);
    setSelectedCustomerId(customers[0]?.id || 'walk-in');
    setWalkInName('Walk-in Guest');
    const usableTables = tables.filter((t) => t.status !== 'Maintenance');
    setSelectedTableId(usableTables[0]?.id || '');
    setCart([]);
    setOrderNotes('');
    setMenuCategoryFilter('All');
    setMenuSearch('');
    setOrderError('');
    setOrderModalOpen(true);
  };

  const openEditOrderModal = (order: Order) => {
    setEditingOrder(order);
    setSelectedCustomerId(order.customerId);
    setWalkInName(order.customerName);
    setSelectedTableId(order.tableId);
    setCart(order.items.map((i) => ({ ...i })));
    setOrderNotes(order.notes || '');
    setMenuCategoryFilter('All');
    setMenuSearch('');
    setOrderError('');
    setOrderModalOpen(true);
  };

  const addToCart = (item: MenuItem) => {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.menuItemId === item.id);
      if (idx >= 0) {
        const next = [...prev];
        const qty = Math.min(100, next[idx].quantity + 1);
        next[idx] = { ...next[idx], quantity: qty, total: roundMoney(qty * next[idx].price) };
        return next;
      }
      if (prev.length >= 50) return prev;
      return [
        ...prev,
        {
          menuItemId: item.id,
          name: item.name,
          category: item.category,
          price: item.price,
          quantity: 1,
          total: item.price,
        },
      ];
    });
  };

  const updateCartQty = (menuItemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.menuItemId !== menuItemId) return item;
          const nextQty = item.quantity + delta;
          if (nextQty <= 0) return null;
          return {
            ...item,
            quantity: Math.min(100, nextQty),
            total: roundMoney(Math.min(100, nextQty) * item.price),
          };
        })
        .filter(Boolean) as OrderLineItem[]
    );
  };

  const removeFromCart = (menuItemId: string) => {
    setCart((prev) => prev.filter((item) => item.menuItemId !== menuItemId));
  };

  const cartTotals = useMemo(
    () => calculateOrderTotals(cart, editingOrder ? editingOrder.taxRate : taxRate),
    [cart, editingOrder, taxRate]
  );

  const handleSaveOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setOrderError('');
    if (cart.length === 0) {
      setOrderError('Add at least one food item to place the order.');
      return;
    }

    setSaving(true);
    try {
      if (editingOrder) {
        await updateOrderItems(editingOrder.id, cart, editingOrder.taxRate, orderNotes);
        notify('Order updated', 'success', editingOrder.orderId);
      } else {
        const table = tables.find((t) => t.id === selectedTableId);
        if (!table) {
          setOrderError('Please select a dining table.');
          setSaving(false);
          return;
        }
        const cust = customers.find((c) => c.id === selectedCustomerId);
        const customerName = cust ? cust.fullName : walkInName.trim() || 'Walk-in Guest';
        const customerId = cust ? cust.id : 'walk-in';

        const created = await createOrder({
          customerId,
          customerName,
          tableId: table.id,
          tableNumber: table.tableNumber,
          items: cart,
          taxRate,
          notes: orderNotes,
        });
        notify(
          'Food order placed',
          'success',
          `${created.orderId} · Table ${table.tableNumber} (${formatCurrency(created.grandTotal, sym)})`
        );
      }
      setOrderModalOpen(false);
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : 'Unable to save order.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickBill = async (order: Order) => {
    setSaving(true);
    try {
      const bill = await generateBillFromOrder(order, 'fixed', 0);
      notify(
        `Invoice ${bill.billId} generated`,
        'success',
        `Total: ${formatCurrency(bill.grandTotal, sym)} — opening Billing module.`
      );
      onGoToBilling();
    } catch (err) {
      notify('Could not generate bill', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleOrderStatus = async (order: Order, nextStatus: OrderStatus) => {
    try {
      await updateOrderStatus(order.id, nextStatus);
      notify(`Order ${order.orderId} marked ${nextStatus}`, 'success');
    } catch (err) {
      notify('Could not update status', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const handleDeleteOrder = async () => {
    if (!deletingOrder) return;
    setSaving(true);
    try {
      await deleteOrder(deletingOrder.id);
      notify('Order deleted', 'success', deletingOrder.orderId);
      setDeletingOrder(null);
    } catch (err) {
      notify('Could not delete order', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  // Menu Item Actions
  const openMenuModal = (item?: MenuItem) => {
    if (item) {
      setEditingMenuItem(item);
      setMenuForm({
        name: item.name,
        category: item.category,
        price: item.price,
        description: item.description || '',
        available: item.available,
      });
    } else {
      setEditingMenuItem(null);
      setMenuForm({
        name: '',
        category: 'Main Course',
        price: 250,
        description: '',
        available: true,
      });
    }
    setMenuModalOpen(true);
  };

  const handleSaveMenuItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!menuForm.name.trim()) return;
    setSaving(true);
    try {
      if (editingMenuItem) {
        await updateMenuItem(editingMenuItem.id, menuForm);
        notify('Menu item updated', 'success', menuForm.name);
      } else {
        await addMenuItem(menuForm);
        notify('Menu item added', 'success', menuForm.name);
      }
      setMenuModalOpen(false);
    } catch (err) {
      notify('Unable to save menu item', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleLoadStarterMenu = async () => {
    setSaving(true);
    try {
      await loadRupeeMenu({ removeLegacyUsd: true });
      notify(
        'Indian Rupee menu loaded',
        'success',
        '24 dishes priced in ₹ added across all 6 categories.'
      );
    } catch (err) {
      notify('Could not load starter menu', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteMenuItem = async () => {
    if (!deletingMenuItem) return;
    setSaving(true);
    try {
      await deleteMenuItem(deletingMenuItem.id);
      notify('Menu item removed', 'success', deletingMenuItem.name);
      setDeletingMenuItem(null);
    } catch (err) {
      notify('Could not delete menu item', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'All' && o.status !== statusFilter) return false;
      if (!q) return true;
      return (
        o.orderId.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.tableNumber.toLowerCase().includes(q) ||
        o.items.some((i) => i.name.toLowerCase().includes(q))
      );
    });
  }, [orders, search, statusFilter]);

  const filteredCatalog = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    return menuItems.filter((m) => {
      if (menuCategoryFilter !== 'All' && m.category !== menuCategoryFilter) return false;
      if (!q) return true;
      return m.name.toLowerCase().includes(q) || m.category.toLowerCase().includes(q);
    });
  }, [menuItems, menuCategoryFilter, menuSearch]);

  return (
    <div className="space-y-6">
      {/* Top Sub-Navigation Tabs + Primary CTA */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'orders'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            Orders ({orders.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('menu')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'menu'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            Food Menu ({menuItems.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {activeTab === 'menu' ? (
            <>
              <button
                type="button"
                onClick={() => void handleLoadStarterMenu()}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <BookOpen className="w-3.5 h-3.5 text-teal-700" />
                {saving ? 'Loading...' : 'Load 24 Rupee Dishes (₹)'}
              </button>
              <button
                type="button"
                onClick={() => openMenuModal()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                Add Menu Item
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={openNewOrderModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              New Food Order
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: ORDERS LIST */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search order ID, guest, table, or dish..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 overflow-x-auto">
              {(['All', ...ORDER_STATUSES] as const).map((status) => (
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
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {filteredOrders.length === 0 ? (
              <div className="p-12 text-center">
                <UtensilsCrossed className="w-8 h-8 text-slate-300 mx-auto mb-3" />
                <h3 className="text-base font-medium text-slate-900">No orders found</h3>
                <p className="text-sm text-slate-500 mt-1">
                  Create a new dining order to send tickets to the kitchen and calculate bills automatically.
                </p>
                <button
                  type="button"
                  onClick={openNewOrderModal}
                  className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
                >
                  <Plus className="w-4 h-4" />
                  Create Order
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-3 px-4">Order ID & Time</th>
                      <th className="py-3 px-4">Guest & Table</th>
                      <th className="py-3 px-4">Items Ordered</th>
                      <th className="py-3 px-4 text-right">Subtotal / Tax</th>
                      <th className="py-3 px-4 text-right">Grand Total</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredOrders.map((o) => (
                      <tr key={o.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <p className="font-mono text-xs font-semibold text-slate-900">{o.orderId}</p>
                          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                            {formatDateTime(o.orderDateTime)}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <p className="font-medium text-slate-900">{o.customerName}</p>
                          <p className="text-xs text-slate-500 font-mono">Table {o.tableNumber}</p>
                        </td>
                        <td className="py-3.5 px-4 max-w-[260px]">
                          <p className="text-xs text-slate-700 line-clamp-2 leading-relaxed">
                            {o.items.map((i) => `${i.quantity}x ${i.name}`).join(' · ')}
                          </p>
                          {o.notes && (
                            <p className="text-xs text-slate-400 truncate mt-0.5">Note: {o.notes}</p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap font-mono text-xs text-slate-600 tabular-nums">
                          <p>{formatCurrency(o.subtotal, sym)}</p>
                          <p className="text-slate-400">+{formatCurrency(o.tax, sym)} ({o.taxRate}%)</p>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap font-mono text-sm font-semibold text-slate-900 tabular-nums">
                          {formatCurrency(o.grandTotal, sym)}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="space-y-1">
                            <StatusText status={o.status} />
                            {o.status !== 'Cancelled' && (
                              <select
                                value={o.status}
                                onChange={(e) => void handleOrderStatus(o, e.target.value as OrderStatus)}
                                aria-label={`Update status for ${o.orderId}`}
                                className="block text-xs bg-white border border-slate-200 rounded px-1.5 py-0.5 text-slate-600 focus:outline-none focus:border-teal-600"
                              >
                                {ORDER_STATUSES.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {!o.billed && o.status !== 'Cancelled' && (
                              <button
                                type="button"
                                onClick={() => void handleQuickBill(o)}
                                disabled={saving}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-md transition-colors whitespace-nowrap"
                              >
                                <Receipt className="w-3.5 h-3.5" />
                                Generate Bill
                              </button>
                            )}
                            {o.billed && (
                              <button
                                type="button"
                                onClick={onGoToBilling}
                                className="text-xs font-medium text-slate-500 hover:text-teal-700 px-2 py-1"
                              >
                                Billed
                              </button>
                            )}
                            {!o.billed && o.status !== 'Cancelled' && (
                              <button
                                type="button"
                                onClick={() => openEditOrderModal(o)}
                                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                                title="Edit order items"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                            )}
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => setDeletingOrder(o)}
                                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md"
                                title="Delete order"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: FOOD MENU CATALOG */}
      {activeTab === 'menu' && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={menuSearch}
                onChange={(e) => setMenuSearch(e.target.value)}
                placeholder="Search dishes..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 overflow-x-auto">
              {(['All', ...MENU_CATEGORIES] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setMenuCategoryFilter(cat)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    menuCategoryFilter === cat
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {menuItems.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
              <BookOpen className="w-8 h-8 text-slate-300 mx-auto mb-3" />
              <h3 className="text-base font-medium text-slate-900">Your menu catalog is empty</h3>
              <p className="text-sm text-slate-500 mt-1">
                Add dishes manually or load our curated 6-category starter menu (Starters, Main Course, Pizza, Burgers, Beverages, Desserts).
              </p>
              <div className="mt-4 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => void handleLoadStarterMenu()}
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg disabled:opacity-50"
                >
                  Load 24 Rupee Dishes (₹)
                </button>
                <button
                  type="button"
                  onClick={() => openMenuModal()}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
                >
                  Add Custom Dish
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredCatalog.map((item) => (
                <div
                  key={item.id}
                  className={`bg-white border rounded-xl p-5 flex flex-col justify-between gap-4 ${
                    item.available ? 'border-slate-200' : 'border-slate-200 opacity-70'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-slate-500">{item.category}</p>
                        <h3 className="text-sm font-semibold text-slate-900 mt-0.5">{item.name}</h3>
                      </div>
                      <span className="font-mono text-sm font-semibold text-teal-800 tabular-nums shrink-0">
                        {formatCurrency(item.price, sym)}
                      </span>
                    </div>
                    {item.description && (
                      <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                        {item.description}
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => void toggleMenuItemAvailability(item.id, !item.available)}
                      className={`text-xs font-medium ${
                        item.available ? 'text-emerald-700 hover:text-emerald-800' : 'text-red-600 hover:text-red-700'
                      }`}
                    >
                      {item.available ? 'Available · Mark Sold Out' : 'Sold Out · Mark Available'}
                    </button>
                    {isAdmin && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openMenuModal(item)}
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                          title="Edit dish"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingMenuItem(item)}
                          className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-md"
                          title="Delete dish"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CREATE / EDIT ORDER MODAL */}
      <Modal
        open={orderModalOpen}
        onClose={() => setOrderModalOpen(false)}
        title={editingOrder ? `Edit Order ${editingOrder.orderId}` : 'Create Food Order'}
        subtitle="Select menu items to automatically compute subtotal, tax, and grand total."
        maxWidth="2xl"
      >
        <form onSubmit={handleSaveOrder} className="space-y-5">
          {orderError && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
              {orderError}
            </p>
          )}

          {!editingOrder && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pb-4 border-b border-slate-200">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Customer
                </label>
                <select
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                >
                  <option value="walk-in">Walk-in Guest</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} ({c.phone})
                    </option>
                  ))}
                </select>
              </div>
              {selectedCustomerId === 'walk-in' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Guest Name
                  </label>
                  <input
                    type="text"
                    value={walkInName}
                    onChange={(e) => setWalkInName(e.target.value)}
                    placeholder="Walk-in Guest"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Table *
                </label>
                <select
                  required
                  value={selectedTableId}
                  onChange={(e) => setSelectedTableId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                >
                  <option value="">Select table...</option>
                  {tables
                    .filter((t) => t.status !== 'Maintenance')
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.tableNumber} ({t.location} · {t.status})
                      </option>
                    ))}
                </select>
              </div>
            </div>
          )}

          {/* Split Catalog + Order Ticket */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: Menu Selector */}
            <div className="lg:col-span-7 space-y-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(['All', ...MENU_CATEGORIES] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setMenuCategoryFilter(cat)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                      menuCategoryFilter === cat
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[320px] overflow-y-auto pr-1">
                {menuItems.filter(
                  (m) =>
                    m.available &&
                    (menuCategoryFilter === 'All' || m.category === menuCategoryFilter)
                ).length === 0 ? (
                  <div className="col-span-2 p-6 text-center border border-dashed border-slate-200 rounded-lg text-xs text-slate-500">
                    No available menu items in this category. Add items in the Food Menu tab.
                  </div>
                ) : (
                  menuItems
                    .filter(
                      (m) =>
                        m.available &&
                        (menuCategoryFilter === 'All' || m.category === menuCategoryFilter)
                    )
                    .map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => addToCart(item)}
                        className="text-left p-3 rounded-lg border border-slate-200 hover:border-teal-500 hover:bg-teal-50/40 transition-colors flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-slate-900 truncate">{item.name}</p>
                          <p className="text-[11px] text-slate-500 mt-0.5">{item.category}</p>
                        </div>
                        <span className="font-mono text-xs font-semibold text-teal-800 tabular-nums shrink-0">
                          {formatCurrency(item.price, sym)}
                        </span>
                      </button>
                    ))
                )}
              </div>
            </div>

            {/* Right: Live Order Ticket */}
            <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
              <div>
                <h3 className="text-xs font-semibold text-slate-800 pb-2.5 border-b border-slate-200">
                  Order Items ({cart.reduce((s, i) => s + i.quantity, 0)})
                </h3>

                {cart.length === 0 ? (
                  <p className="py-10 text-center text-xs text-slate-500">
                    Click menu items on the left to build this order.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200/80 max-h-[210px] overflow-y-auto my-2">
                    {cart.map((item) => (
                      <div key={item.menuItemId} className="py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-slate-900 truncate">{item.name}</p>
                          <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                            {formatCurrency(item.price, sym)} each
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.menuItemId, -1)}
                            className="w-6 h-6 rounded border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-100"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-6 text-center font-mono text-xs font-medium tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.menuItemId, 1)}
                            className="w-6 h-6 rounded border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-100"
                            aria-label="Increase quantity"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeFromCart(item.menuItemId)}
                            className="p-1 text-slate-400 hover:text-red-600"
                            aria-label="Remove item"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-200 space-y-2">
                <input
                  type="text"
                  maxLength={300}
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  placeholder="Kitchen notes (allergies, spice level)..."
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-teal-600"
                />
                <div className="space-y-1 text-xs pt-1">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal</span>
                    <span className="font-mono tabular-nums">{formatCurrency(cartTotals.subtotal, sym)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Tax ({editingOrder ? editingOrder.taxRate : taxRate}%)</span>
                    <span className="font-mono tabular-nums">{formatCurrency(cartTotals.tax, sym)}</span>
                  </div>
                  <div className="flex justify-between text-sm font-semibold text-slate-900 pt-1.5 border-t border-slate-200">
                    <span>Grand Total</span>
                    <span className="font-mono tabular-nums">{formatCurrency(cartTotals.grandTotal, sym)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setOrderModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || cart.length === 0}
              className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg disabled:opacity-50"
            >
              {saving ? 'Saving...' : editingOrder ? 'Save Order Changes' : 'Place Food Order'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ADD / EDIT MENU ITEM MODAL */}
      <Modal
        open={menuModalOpen}
        onClose={() => setMenuModalOpen(false)}
        title={editingMenuItem ? `Edit ${editingMenuItem.name}` : 'Add Menu Item'}
        maxWidth="md"
      >
        <form onSubmit={handleSaveMenuItem} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Dish Name *</label>
            <input
              type="text"
              required
              maxLength={100}
              value={menuForm.name}
              onChange={(e) => setMenuForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="e.g., Paneer Butter Masala"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Category *</label>
              <select
                value={menuForm.category}
                onChange={(e) => setMenuForm((f) => ({ ...f, category: e.target.value as MenuCategory }))}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              >
                {MENU_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Price ({sym}) *
              </label>
              <input
                type="number"
                required
                min={0}
                max={10000}
                step="0.01"
                value={menuForm.price}
                onChange={(e) => setMenuForm((f) => ({ ...f, price: Number(e.target.value) }))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Description</label>
            <textarea
              rows={2}
              maxLength={250}
              value={menuForm.description}
              onChange={(e) => setMenuForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Key ingredients and preparation notes"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600 resize-none"
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={menuForm.available}
              onChange={(e) => setMenuForm((f) => ({ ...f, available: e.target.checked }))}
              className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
            />
            Currently available for ordering
          </label>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setMenuModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg disabled:opacity-50"
            >
              {saving ? 'Saving...' : editingMenuItem ? 'Save Dish' : 'Add to Menu'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingOrder)}
        title="Delete Order"
        message={`Delete order ${deletingOrder?.orderId}?`}
        confirmLabel="Delete Order"
        destructive
        busy={saving}
        onConfirm={() => void handleDeleteOrder()}
        onCancel={() => setDeletingOrder(null)}
      />

      <ConfirmDialog
        open={Boolean(deletingMenuItem)}
        title="Delete Menu Item"
        message={`Remove "${deletingMenuItem?.name}" from the food menu?`}
        confirmLabel="Delete Dish"
        destructive
        busy={saving}
        onConfirm={() => void handleDeleteMenuItem()}
        onCancel={() => setDeletingMenuItem(null)}
      />
    </div>
  );
}
