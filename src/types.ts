import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'admin' | 'staff' | 'customer';
export type UserStatus = 'active' | 'inactive';

export type TableLocation = 'Indoor' | 'Outdoor' | 'VIP';
export type TableStatus = 'Available' | 'Reserved' | 'Occupied' | 'Maintenance';

export type ReservationStatus = 'Pending' | 'Confirmed' | 'Completed' | 'Cancelled';

export type MenuCategory =
  | 'Starters'
  | 'Main Course'
  | 'Pizza'
  | 'Burgers'
  | 'Beverages'
  | 'Desserts';

export type OrderStatus = 'Pending' | 'Preparing' | 'Ready' | 'Served' | 'Cancelled';

export type PaymentMethod = 'Cash' | 'UPI' | 'Credit Card' | 'Debit Card';
export type BillPaymentMethod = PaymentMethod | 'Pending';
export type PaymentStatus = 'Paid' | 'Unpaid' | 'Partially Paid';
export type DiscountType = 'fixed' | 'percent';

export type NavModule =
  | 'dashboard'
  | 'customers'
  | 'tables'
  | 'reservations'
  | 'orders'
  | 'billing'
  | 'reports'
  | 'settings';

export const MENU_CATEGORIES: MenuCategory[] = [
  'Starters',
  'Main Course',
  'Pizza',
  'Burgers',
  'Beverages',
  'Desserts',
];

export const TABLE_LOCATIONS: TableLocation[] = ['Indoor', 'Outdoor', 'VIP'];
export const TABLE_STATUSES: TableStatus[] = ['Available', 'Reserved', 'Occupied', 'Maintenance'];
export const RESERVATION_STATUSES: ReservationStatus[] = [
  'Pending',
  'Confirmed',
  'Completed',
  'Cancelled',
];
export const ORDER_STATUSES: OrderStatus[] = [
  'Pending',
  'Preparing',
  'Ready',
  'Served',
  'Cancelled',
];
export const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'UPI', 'Credit Card', 'Debit Card'];

// Synced verbatim with firebase-blueprint.json constraints
export const FIELD_LIMITS = {
  fullName: 100,
  phone: 30,
  email: 120,
  address: 250,
  notes: 300,
  tableNumber: 20,
  tableNotes: 200,
  specialRequests: 400,
  menuName: 100,
  menuDescription: 250,
  reference: 100,
  restaurantName: 100,
  tagline: 150,
  maxLineItems: 50,
} as const;

export interface UserProfile {
  id: string;
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Customer {
  id: string;
  customerId: string;
  fullName: string;
  phone: string;
  email: string;
  address: string;
  registrationDate: string;
  notes: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface DiningTable {
  id: string;
  tableId: string;
  tableNumber: string;
  capacity: number;
  location: TableLocation;
  status: TableStatus;
  notes: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Reservation {
  id: string;
  reservationId: string;
  customerId: string;
  customerName: string;
  tableId: string;
  tableNumber: string;
  reservationDate: string;
  reservationTime: string;
  durationMinutes: number;
  guests: number;
  specialRequests: string;
  status: ReservationStatus;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ReservationSlot {
  id: string;
  reservationDocId: string;
  tableId: string;
  tableNumber: string;
  reservationDate: string;
  reservationTime: string;
  durationMinutes: number;
  status: ReservationStatus;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MenuItem {
  id: string;
  name: string;
  category: MenuCategory;
  price: number;
  description: string;
  available: boolean;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface OrderLineItem {
  menuItemId: string;
  name: string;
  category: MenuCategory;
  price: number;
  quantity: number;
  total: number;
}

export interface Order {
  id: string;
  orderId: string;
  customerId: string;
  customerName: string;
  tableId: string;
  tableNumber: string;
  items: OrderLineItem[];
  subtotal: number;
  taxRate: number;
  tax: number;
  grandTotal: number;
  orderDateTime: string;
  status: OrderStatus;
  billed: boolean;
  notes: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Bill {
  id: string;
  billId: string;
  orderId: string;
  orderCode: string;
  customerId: string;
  customerName: string;
  tableNumber: string;
  items: OrderLineItem[];
  subtotal: number;
  taxRate: number;
  tax: number;
  discountType: DiscountType;
  discountValue: number;
  discountAmount: number;
  grandTotal: number;
  paidAmount: number;
  paymentMethod: BillPaymentMethod;
  paymentStatus: PaymentStatus;
  billDate: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Payment {
  id: string;
  paymentId: string;
  billId: string;
  billCode: string;
  orderId: string;
  customerName: string;
  tableNumber: string;
  amount: number;
  method: PaymentMethod;
  reference: string;
  paymentDate: string;
  recordedBy: string;
  createdAt?: Timestamp;
}

export interface RestaurantSettings {
  restaurantName: string;
  tagline: string;
  phone: string;
  email: string;
  address: string;
  currencySymbol: string;
  defaultTaxRate: number;
  defaultSlotMinutes: number;
  openTime: string;
  closeTime: string;
  updatedAt?: Timestamp;
}

export const DEFAULT_SETTINGS: RestaurantSettings = {
  restaurantName: 'TableFlow Bistro & Dining',
  tagline: 'Contemporary Indian & Multi-Cuisine Dining',
  phone: '+91 98765 43210',
  email: 'reservations@tableflowdining.in',
  address: '42 Connaught Place, Block B, New Delhi',
  currencySymbol: '₹',
  defaultTaxRate: 5,
  defaultSlotMinutes: 90,
  openTime: '11:00',
  closeTime: '23:00',
};
