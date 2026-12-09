import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  DEFAULT_SETTINGS,
  FIELD_LIMITS,
  type Bill,
  type Customer,
  type DiningTable,
  type DiscountType,
  type MenuCategory,
  type MenuItem,
  type Order,
  type OrderLineItem,
  type OrderStatus,
  type Payment,
  type PaymentMethod,
  type Reservation,
  type ReservationSlot,
  type ReservationStatus,
  type RestaurantSettings,
  type TableLocation,
  type TableStatus,
  type UserProfile,
  type UserRole,
  type UserStatus,
} from '../types';
import {
  calculateBillTotals,
  calculateOrderTotals,
  clampText,
  generateCode,
  generateDocId,
  hasTimeSlotOverlap,
  roundMoney,
  todayDateString,
} from '../utils/helpers';
import { seedRupeeMenuItems, seedSampleRestaurantData } from '../utils/sampleSeed';

interface AppDataContextValue {
  firebaseUser: FirebaseUser | null;
  userProfile: UserProfile | null;
  authReady: boolean;
  dataLoading: boolean;
  activePortalMode: UserRole;
  isAdmin: boolean;
  isStaffOrAdmin: boolean;
  customers: Customer[];
  tables: DiningTable[];
  reservations: Reservation[];
  reservationSlots: ReservationSlot[];
  menuItems: MenuItem[];
  orders: Order[];
  bills: Bill[];
  payments: Payment[];
  users: UserProfile[];
  settings: RestaurantSettings;
  signInWithRole: (preferredPortal: UserRole) => Promise<void>;
  setActivePortalMode: (mode: UserRole) => void;
  logout: () => Promise<void>;

  // Customer self-profile helper
  ensureSelfCustomerRecord: (input: {
    fullName: string;
    phone: string;
    email: string;
    address?: string;
  }) => Promise<Customer>;

  // Customers CRUD
  addCustomer: (input: {
    fullName: string;
    phone: string;
    email: string;
    address: string;
    registrationDate: string;
    notes: string;
  }) => Promise<Customer>;
  updateCustomer: (
    id: string,
    input: {
      fullName: string;
      phone: string;
      email: string;
      address: string;
      registrationDate: string;
      notes: string;
    }
  ) => Promise<void>;
  deleteCustomer: (id: string) => Promise<void>;

  // Tables CRUD
  addTable: (input: {
    tableNumber: string;
    capacity: number;
    location: TableLocation;
    status: TableStatus;
    notes: string;
  }) => Promise<void>;
  updateTable: (
    id: string,
    input: {
      tableNumber: string;
      capacity: number;
      location: TableLocation;
      status: TableStatus;
      notes: string;
    }
  ) => Promise<void>;
  updateTableStatus: (id: string, status: TableStatus) => Promise<void>;
  deleteTable: (id: string) => Promise<void>;

  // Reservations CRUD (with smart overlap check)
  createReservation: (input: {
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
  }) => Promise<Reservation>;
  updateReservation: (
    id: string,
    input: {
      tableId: string;
      tableNumber: string;
      reservationDate: string;
      reservationTime: string;
      durationMinutes: number;
      guests: number;
      specialRequests: string;
      status: ReservationStatus;
    }
  ) => Promise<void>;
  updateReservationStatus: (id: string, status: ReservationStatus) => Promise<void>;
  deleteReservation: (id: string) => Promise<void>;

  // Menu Items CRUD
  addMenuItem: (input: {
    name: string;
    category: MenuCategory;
    price: number;
    description: string;
    available: boolean;
  }) => Promise<void>;
  updateMenuItem: (
    id: string,
    input: {
      name: string;
      category: MenuCategory;
      price: number;
      description: string;
      available: boolean;
    }
  ) => Promise<void>;
  toggleMenuItemAvailability: (id: string, available: boolean) => Promise<void>;
  deleteMenuItem: (id: string) => Promise<void>;

  // Orders CRUD
  createOrder: (input: {
    customerId: string;
    customerName: string;
    tableId: string;
    tableNumber: string;
    items: OrderLineItem[];
    taxRate: number;
    notes: string;
  }) => Promise<Order>;
  updateOrderStatus: (id: string, status: OrderStatus) => Promise<void>;
  updateOrderItems: (id: string, items: OrderLineItem[], taxRate: number, notes: string) => Promise<void>;
  deleteOrder: (id: string) => Promise<void>;

  // Billing & Payments CRUD
  generateBillFromOrder: (
    order: Order,
    discountType: DiscountType,
    discountValue: number
  ) => Promise<Bill>;
  updateBillDiscount: (
    bill: Bill,
    discountType: DiscountType,
    discountValue: number
  ) => Promise<void>;
  recordPayment: (input: {
    bill: Bill;
    amount: number;
    method: PaymentMethod;
    reference: string;
  }) => Promise<{ updatedBill: Bill; paymentId: string }>;

  // Customer combined food order + bill + optional instant online payment
  placeCustomerFoodOrder: (input: {
    customerId: string;
    customerName: string;
    tableId: string;
    tableNumber: string;
    items: OrderLineItem[];
    notes: string;
    payNowOnline: boolean;
    paymentMethod?: PaymentMethod;
    paymentReference?: string;
  }) => Promise<{ order: Order; bill: Bill; paymentId?: string }>;

  // Settings & Team
  saveSettings: (next: Omit<RestaurantSettings, 'updatedAt'>) => Promise<void>;
  updateStaffRoleStatus: (
    userId: string,
    updates: { role: UserRole; status: UserStatus; displayName: string; email: string }
  ) => Promise<void>;
  loadSampleData: () => Promise<void>;
  loadRupeeMenu: (options?: { removeLegacyUsd?: boolean }) => Promise<void>;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [dataLoading, setDataLoading] = useState(true);
  const [activePortalMode, setActivePortalModeState] = useState<UserRole>('admin');

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [tables, setTables] = useState<DiningTable[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [reservationSlots, setReservationSlots] = useState<ReservationSlot[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [settings, setSettings] = useState<RestaurantSettings>(DEFAULT_SETTINGS);
  const autoRupeeSyncRef = useRef(false);

  const isAdmin = useMemo(() => {
    if (!firebaseUser) return false;
    if (firebaseUser.email === BOOTSTRAPPED_ADMIN_EMAIL && firebaseUser.emailVerified) {
      return true;
    }
    return userProfile?.role === 'admin' && userProfile?.status === 'active';
  }, [firebaseUser, userProfile]);

  const isStaffOrAdmin = useMemo(() => {
    if (isAdmin) return true;
    return userProfile?.role === 'staff' && userProfile?.status === 'active';
  }, [isAdmin, userProfile]);

  const setActivePortalMode = useCallback(
    (mode: UserRole) => {
      if (mode === 'admin' && !isAdmin) {
        setActivePortalModeState(isStaffOrAdmin ? 'staff' : 'customer');
        return;
      }
      if (mode === 'staff' && !isStaffOrAdmin) {
        setActivePortalModeState('customer');
        return;
      }
      setActivePortalModeState(mode);
      try {
        window.sessionStorage.setItem('tableflow_portal_mode', mode);
      } catch {
        // ignore
      }
    },
    [isAdmin, isStaffOrAdmin]
  );

  // Auth listener & profile provisioning
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (!fbUser) {
        setUserProfile(null);
        setProfileReady(false);
        setAuthReady(true);
        setDataLoading(false);
        setCustomers([]);
        setTables([]);
        setReservations([]);
        setReservationSlots([]);
        setMenuItems([]);
        setOrders([]);
        setBills([]);
        setPayments([]);
        setUsers([]);
        return;
      }

      setProfileReady(false);
      setDataLoading(true);
      const userPath = `users/${fbUser.uid}`;
      try {
        const userRef = doc(db, 'users', fbUser.uid);
        const snap = await getDoc(userRef);
        const isBootAdmin =
          fbUser.email === BOOTSTRAPPED_ADMIN_EMAIL && fbUser.emailVerified;
        const savedPortal = window.sessionStorage.getItem('tableflow_portal_mode') as UserRole | null;

        if (!snap.exists()) {
          const requestedInitial: UserRole = isBootAdmin
            ? 'admin'
            : savedPortal === 'staff'
            ? 'staff'
            : 'customer';
          const newProfile = {
            uid: fbUser.uid,
            displayName: clampText(
              fbUser.displayName || fbUser.email?.split('@')[0] || 'Guest',
              FIELD_LIMITS.fullName
            ),
            email: clampText(fbUser.email || 'user@restaurant.local', FIELD_LIMITS.email),
            role: requestedInitial,
            status: 'active' as UserStatus,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(userRef, newProfile);
          setUserProfile({
            id: fbUser.uid,
            uid: newProfile.uid,
            displayName: newProfile.displayName,
            email: newProfile.email,
            role: newProfile.role,
            status: newProfile.status,
          });
          if (savedPortal === 'customer') {
            setActivePortalModeState('customer');
          } else if (savedPortal === 'staff' && (isBootAdmin || requestedInitial === 'staff')) {
            setActivePortalModeState('staff');
          } else {
            setActivePortalModeState(requestedInitial);
          }
        } else {
          const data = snap.data() as Omit<UserProfile, 'id'>;
          const effectiveRole: UserRole = isBootAdmin ? 'admin' : data.role;
          setUserProfile({ id: snap.id, ...data, role: effectiveRole });
          if (savedPortal === 'customer') {
            setActivePortalModeState('customer');
          } else if (savedPortal === 'staff' && (effectiveRole === 'admin' || effectiveRole === 'staff')) {
            setActivePortalModeState('staff');
          } else if (savedPortal === 'admin' && effectiveRole === 'admin') {
            setActivePortalModeState('admin');
          } else {
            setActivePortalModeState(effectiveRole);
          }
        }
        setProfileReady(true);
      } catch (error) {
        setAuthReady(true);
        setDataLoading(false);
        handleFirestoreError(error, OperationType.GET, userPath);
      } finally {
        setAuthReady(true);
      }
    });

    return unsubscribe;
  }, []);

  // Real-time Firestore subscriptions (scoped automatically by role for PII security)
  const uid = firebaseUser?.uid;
  const userIsAdmin = isAdmin;
  const userIsStaffOrAdmin = isStaffOrAdmin;

  useEffect(() => {
    if (!authReady || !profileReady || !uid) return;
    setDataLoading(true);

    let settledCount = 0;
    const markSettled = () => {
      settledCount += 1;
      if (settledCount >= 6) {
        setDataLoading(false);
      }
    };

    const unsubs: Array<() => void> = [];

    const customersQuery = userIsStaffOrAdmin
      ? query(collection(db, 'customers'), limit(200))
      : query(collection(db, 'customers'), where('createdBy', '==', uid), limit(20));

    unsubs.push(
      onSnapshot(
        customersQuery,
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Customer, 'id'>) }))
            .sort(
              (a, b) =>
                (b.registrationDate || '').localeCompare(a.registrationDate || '') ||
                a.fullName.localeCompare(b.fullName)
            );
          setCustomers(list);
          markSettled();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'customers')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'tables'), limit(100)),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<DiningTable, 'id'>) }))
            .sort((a, b) =>
              a.tableNumber.localeCompare(b.tableNumber, undefined, { numeric: true })
            );
          setTables(list);
          markSettled();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'tables')
      )
    );

    const reservationsQuery = userIsStaffOrAdmin
      ? query(collection(db, 'reservations'), limit(250))
      : query(collection(db, 'reservations'), where('createdBy', '==', uid), limit(100));

    unsubs.push(
      onSnapshot(
        reservationsQuery,
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Reservation, 'id'>) }))
            .sort((a, b) =>
              `${b.reservationDate} ${b.reservationTime}`.localeCompare(
                `${a.reservationDate} ${a.reservationTime}`
              )
            );
          setReservations(list);
          markSettled();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'reservations')
      )
    );

    // PII-free slot occupancy feed for conflict-free booking across all users
    unsubs.push(
      onSnapshot(
        query(collection(db, 'reservationSlots'), limit(300)),
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ReservationSlot, 'id'>),
          }));
          setReservationSlots(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'reservationSlots')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'menuItems'), limit(150)),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<MenuItem, 'id'>) }))
            .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
          setMenuItems(list);
          markSettled();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'menuItems')
      )
    );

    const ordersQuery = userIsStaffOrAdmin
      ? query(collection(db, 'orders'), limit(250))
      : query(collection(db, 'orders'), where('createdBy', '==', uid), limit(100));

    unsubs.push(
      onSnapshot(
        ordersQuery,
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }))
            .sort((a, b) => (b.orderDateTime || '').localeCompare(a.orderDateTime || ''));
          setOrders(list);
          markSettled();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
      )
    );

    const billsQuery = userIsStaffOrAdmin
      ? query(collection(db, 'bills'), limit(250))
      : query(collection(db, 'bills'), where('createdBy', '==', uid), limit(100));

    unsubs.push(
      onSnapshot(
        billsQuery,
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Bill, 'id'>) }))
            .sort(
              (a, b) =>
                (b.billDate || '').localeCompare(a.billDate || '') ||
                b.billId.localeCompare(a.billId)
            );
          setBills(list);
          markSettled();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'bills')
      )
    );

    const paymentsQuery = userIsStaffOrAdmin
      ? query(collection(db, 'payments'), limit(250))
      : query(collection(db, 'payments'), where('recordedBy', '==', uid), limit(100));

    unsubs.push(
      onSnapshot(
        paymentsQuery,
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Payment, 'id'>) }))
            .sort((a, b) => (b.paymentDate || '').localeCompare(a.paymentDate || ''));
          setPayments(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'payments')
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'settings', 'restaurant'),
        (snap) => {
          if (snap.exists()) {
            setSettings({ ...DEFAULT_SETTINGS, ...(snap.data() as RestaurantSettings) });
          } else {
            setSettings(DEFAULT_SETTINGS);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'settings/restaurant')
      )
    );

    if (userIsAdmin) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'users'), limit(100)),
          (snap) => {
            const list = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<UserProfile, 'id'>),
            }));
            setUsers(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'users')
        )
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, profileReady, uid, userIsAdmin, userIsStaffOrAdmin]);

  // Auth Actions
  const signInWithRole = useCallback(async (preferredPortal: UserRole) => {
    try {
      window.sessionStorage.setItem('tableflow_portal_mode', preferredPortal);
    } catch {
      // ignore
    }
    await signInWithPopup(auth, googleProvider);
  }, []);

  const logout = useCallback(async () => {
    try {
      window.sessionStorage.removeItem('tableflow_portal_mode');
    } catch {
      // ignore
    }
    await signOut(auth);
  }, []);

  // Customers CRUD
  const addCustomer = useCallback(
    async (input: {
      fullName: string;
      phone: string;
      email: string;
      address: string;
      registrationDate: string;
      notes: string;
    }): Promise<Customer> => {
      if (!auth.currentUser) throw new Error('Authentication required');
      const docId = generateDocId('cust');
      const customerId = generateCode('CUST');
      const payload = {
        customerId,
        fullName: clampText(input.fullName, FIELD_LIMITS.fullName),
        phone: clampText(input.phone, FIELD_LIMITS.phone),
        email: clampText(input.email, FIELD_LIMITS.email),
        address: clampText(input.address, FIELD_LIMITS.address),
        registrationDate: input.registrationDate || todayDateString(),
        notes: clampText(input.notes, FIELD_LIMITS.notes),
        createdBy: auth.currentUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      try {
        await setDoc(doc(db, 'customers', docId), payload);
        return {
          id: docId,
          customerId: payload.customerId,
          fullName: payload.fullName,
          phone: payload.phone,
          email: payload.email,
          address: payload.address,
          registrationDate: payload.registrationDate,
          notes: payload.notes,
          createdBy: payload.createdBy,
        };
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `customers/${docId}`);
      }
    },
    []
  );

  const ensureSelfCustomerRecord = useCallback(
    async (input: {
      fullName: string;
      phone: string;
      email: string;
      address?: string;
    }): Promise<Customer> => {
      if (!auth.currentUser) throw new Error('Authentication required');
      const selfUid = auth.currentUser.uid;
      const existingSelf = customers.find(
        (c) => c.createdBy === selfUid && (c.email === input.email || c.phone === input.phone)
      ) || customers.find((c) => c.createdBy === selfUid);

      if (existingSelf) {
        if (
          existingSelf.fullName !== input.fullName.trim() ||
          existingSelf.phone !== input.phone.trim()
        ) {
          await updateDoc(doc(db, 'customers', existingSelf.id), {
            fullName: clampText(input.fullName, FIELD_LIMITS.fullName),
            phone: clampText(input.phone, FIELD_LIMITS.phone),
            email: clampText(input.email, FIELD_LIMITS.email),
            address: clampText(input.address || existingSelf.address || '', FIELD_LIMITS.address),
            registrationDate: existingSelf.registrationDate || todayDateString(),
            notes: existingSelf.notes || 'Online Customer Portal',
            updatedAt: serverTimestamp(),
          });
        }
        return {
          ...existingSelf,
          fullName: clampText(input.fullName, FIELD_LIMITS.fullName),
          phone: clampText(input.phone, FIELD_LIMITS.phone),
        };
      }

      return addCustomer({
        fullName: input.fullName,
        phone: input.phone,
        email: input.email,
        address: input.address || '',
        registrationDate: todayDateString(),
        notes: 'Registered via Customer Portal',
      });
    },
    [customers, addCustomer]
  );

  const updateCustomer = useCallback(
    async (
      id: string,
      input: {
        fullName: string;
        phone: string;
        email: string;
        address: string;
        registrationDate: string;
        notes: string;
      }
    ) => {
      try {
        await updateDoc(doc(db, 'customers', id), {
          fullName: clampText(input.fullName, FIELD_LIMITS.fullName),
          phone: clampText(input.phone, FIELD_LIMITS.phone),
          email: clampText(input.email, FIELD_LIMITS.email),
          address: clampText(input.address, FIELD_LIMITS.address),
          registrationDate: input.registrationDate || todayDateString(),
          notes: clampText(input.notes, FIELD_LIMITS.notes),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `customers/${id}`);
      }
    },
    []
  );

  const deleteCustomer = useCallback(async (id: string) => {
    try {
      await deleteDoc(doc(db, 'customers', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `customers/${id}`);
    }
  }, []);

  // Tables CRUD
  const addTable = useCallback(
    async (input: {
      tableNumber: string;
      capacity: number;
      location: TableLocation;
      status: TableStatus;
      notes: string;
    }) => {
      if (!auth.currentUser) throw new Error('Authentication required');
      const docId = generateDocId('tbl');
      const tableId = generateCode('TBL');
      try {
        await setDoc(doc(db, 'tables', docId), {
          tableId,
          tableNumber: clampText(input.tableNumber, FIELD_LIMITS.tableNumber),
          capacity: Math.max(1, Math.min(30, Math.round(input.capacity))),
          location: input.location,
          status: input.status,
          notes: clampText(input.notes, FIELD_LIMITS.tableNotes),
          createdBy: auth.currentUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `tables/${docId}`);
      }
    },
    []
  );

  const updateTable = useCallback(
    async (
      id: string,
      input: {
        tableNumber: string;
        capacity: number;
        location: TableLocation;
        status: TableStatus;
        notes: string;
      }
    ) => {
      try {
        const updatePayload = isAdmin
          ? {
              tableNumber: clampText(input.tableNumber, FIELD_LIMITS.tableNumber),
              capacity: Math.max(1, Math.min(30, Math.round(input.capacity))),
              location: input.location,
              status: input.status,
              notes: clampText(input.notes, FIELD_LIMITS.tableNotes),
              updatedAt: serverTimestamp(),
            }
          : {
              status: input.status,
              notes: clampText(input.notes, FIELD_LIMITS.tableNotes),
              updatedAt: serverTimestamp(),
            };
        await updateDoc(doc(db, 'tables', id), updatePayload);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `tables/${id}`);
      }
    },
    [isAdmin]
  );

  const updateTableStatus = useCallback(async (id: string, status: TableStatus) => {
    try {
      await updateDoc(doc(db, 'tables', id), {
        status,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `tables/${id}`);
    }
  }, []);

  const deleteTable = useCallback(async (id: string) => {
    try {
      await deleteDoc(doc(db, 'tables', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `tables/${id}`);
    }
  }, []);

  // Reservations CRUD with server-verified overlap protection via PII-free reservationSlots
  const verifyNoTableConflict = useCallback(
    async (
      tableId: string,
      reservationDate: string,
      reservationTime: string,
      durationMinutes: number,
      excludeId?: string
    ) => {
      const slotSnap = await getDocs(
        query(
          collection(db, 'reservationSlots'),
          where('tableId', '==', tableId),
          where('reservationDate', '==', reservationDate),
          limit(50)
        )
      );
      const daySlots = slotSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ReservationSlot, 'id'>),
      }));

      // Also check reservations directly if Staff/Admin (covers legacy docs created before reservationSlots existed)
      let combinedSlots: Array<{
        id: string;
        tableId: string;
        tableNumber: string;
        reservationDate: string;
        reservationTime: string;
        durationMinutes: number;
        status: ReservationStatus;
      }> = daySlots;

      if (isStaffOrAdmin) {
        const resSnap = await getDocs(
          query(
            collection(db, 'reservations'),
            where('tableId', '==', tableId),
            where('reservationDate', '==', reservationDate),
            limit(50)
          )
        );
        const resItems = resSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Reservation, 'id'>),
        }));
        const seen = new Set(daySlots.map((s) => s.id));
        combinedSlots = [...daySlots, ...resItems.filter((r) => !seen.has(r.id))];
      }

      const conflict = hasTimeSlotOverlap(
        combinedSlots,
        tableId,
        reservationDate,
        reservationTime,
        durationMinutes,
        excludeId
      );
      if (conflict) {
        throw new Error(
          `Table ${conflict.tableNumber} is already reserved at ${conflict.reservationTime} on ${conflict.reservationDate}. Please choose another table or time slot.`
        );
      }
    },
    [isStaffOrAdmin]
  );

  const createReservation = useCallback(
    async (input: {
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
    }): Promise<Reservation> => {
      if (!auth.currentUser) throw new Error('Authentication required');
      const duration = Math.max(30, Math.min(360, Math.round(input.durationMinutes || 90)));
      const guests = Math.max(1, Math.min(30, Math.round(input.guests)));

      const selectedTable = tables.find((t) => t.id === input.tableId);
      if (selectedTable && selectedTable.capacity < guests) {
        throw new Error(
          `Table ${selectedTable.tableNumber} seats ${selectedTable.capacity}, which is insufficient for ${guests} guests.`
        );
      }
      if (selectedTable && selectedTable.status === 'Maintenance') {
        throw new Error(`Table ${selectedTable.tableNumber} is currently under maintenance.`);
      }

      if (input.status !== 'Cancelled' && input.status !== 'Completed') {
        await verifyNoTableConflict(
          input.tableId,
          input.reservationDate,
          input.reservationTime,
          duration
        );
      }

      const docId = generateDocId('res');
      const reservationId = generateCode('RES');
      const payload = {
        reservationId,
        customerId: input.customerId,
        customerName: clampText(input.customerName, FIELD_LIMITS.fullName),
        tableId: input.tableId,
        tableNumber: clampText(input.tableNumber, FIELD_LIMITS.tableNumber),
        reservationDate: input.reservationDate,
        reservationTime: input.reservationTime,
        durationMinutes: duration,
        guests,
        specialRequests: clampText(input.specialRequests, FIELD_LIMITS.specialRequests),
        status: input.status,
        createdBy: auth.currentUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, 'reservations', docId), payload);
        await setDoc(doc(db, 'reservationSlots', docId), {
          reservationDocId: docId,
          tableId: payload.tableId,
          tableNumber: payload.tableNumber,
          reservationDate: payload.reservationDate,
          reservationTime: payload.reservationTime,
          durationMinutes: payload.durationMinutes,
          status: payload.status,
          createdBy: auth.currentUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        if (
          isStaffOrAdmin &&
          input.reservationDate === todayDateString() &&
          (input.status === 'Confirmed' || input.status === 'Pending') &&
          selectedTable?.status === 'Available'
        ) {
          await updateDoc(doc(db, 'tables', input.tableId), {
            status: 'Reserved',
            updatedAt: serverTimestamp(),
          });
        }

        return {
          id: docId,
          ...payload,
          createdAt: undefined,
          updatedAt: undefined,
        };
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `reservations/${docId}`);
      }
    },
    [tables, isStaffOrAdmin, verifyNoTableConflict]
  );

  const updateReservation = useCallback(
    async (
      id: string,
      input: {
        tableId: string;
        tableNumber: string;
        reservationDate: string;
        reservationTime: string;
        durationMinutes: number;
        guests: number;
        specialRequests: string;
        status: ReservationStatus;
      }
    ) => {
      const duration = Math.max(30, Math.min(360, Math.round(input.durationMinutes || 90)));
      const guests = Math.max(1, Math.min(30, Math.round(input.guests)));

      const selectedTable = tables.find((t) => t.id === input.tableId);
      if (selectedTable && selectedTable.capacity < guests) {
        throw new Error(
          `Table ${selectedTable.tableNumber} seats ${selectedTable.capacity}, which is insufficient for ${guests} guests.`
        );
      }

      if (input.status !== 'Cancelled' && input.status !== 'Completed') {
        await verifyNoTableConflict(
          input.tableId,
          input.reservationDate,
          input.reservationTime,
          duration,
          id
        );
      }

      try {
        await updateDoc(doc(db, 'reservations', id), {
          tableId: input.tableId,
          tableNumber: clampText(input.tableNumber, FIELD_LIMITS.tableNumber),
          reservationDate: input.reservationDate,
          reservationTime: input.reservationTime,
          durationMinutes: duration,
          guests,
          specialRequests: clampText(input.specialRequests, FIELD_LIMITS.specialRequests),
          status: input.status,
          updatedAt: serverTimestamp(),
        });

        // Keep reservationSlots synchronized
        const slotRef = doc(db, 'reservationSlots', id);
        const slotSnap = await getDoc(slotRef);
        if (slotSnap.exists()) {
          await updateDoc(slotRef, {
            tableId: input.tableId,
            tableNumber: clampText(input.tableNumber, FIELD_LIMITS.tableNumber),
            reservationDate: input.reservationDate,
            reservationTime: input.reservationTime,
            durationMinutes: duration,
            status: input.status,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `reservations/${id}`);
      }
    },
    [tables, verifyNoTableConflict]
  );

  const updateReservationStatus = useCallback(
    async (id: string, status: ReservationStatus) => {
      const target = reservations.find((r) => r.id === id);
      try {
        await updateDoc(doc(db, 'reservations', id), {
          status,
          updatedAt: serverTimestamp(),
        });

        const slotRef = doc(db, 'reservationSlots', id);
        const slotSnap = await getDoc(slotRef);
        if (slotSnap.exists()) {
          await updateDoc(slotRef, {
            status,
            updatedAt: serverTimestamp(),
          });
        }

        if (isStaffOrAdmin && target) {
          const tbl = tables.find((t) => t.id === target.tableId);
          if (tbl) {
            if (
              status === 'Confirmed' &&
              target.reservationDate === todayDateString() &&
              tbl.status === 'Available'
            ) {
              await updateDoc(doc(db, 'tables', tbl.id), {
                status: 'Reserved',
                updatedAt: serverTimestamp(),
              });
            } else if ((status === 'Cancelled' || status === 'Completed') && tbl.status === 'Reserved') {
              await updateDoc(doc(db, 'tables', tbl.id), {
                status: 'Available',
                updatedAt: serverTimestamp(),
              });
            }
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `reservations/${id}`);
      }
    },
    [reservations, tables, isStaffOrAdmin]
  );

  const deleteReservation = useCallback(async (id: string) => {
    try {
      await deleteDoc(doc(db, 'reservations', id));
      try {
        await deleteDoc(doc(db, 'reservationSlots', id));
      } catch {
        // slot may not exist on legacy docs
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `reservations/${id}`);
    }
  }, []);

  // Menu Items CRUD
  const addMenuItem = useCallback(
    async (input: {
      name: string;
      category: MenuCategory;
      price: number;
      description: string;
      available: boolean;
    }) => {
      if (!auth.currentUser) throw new Error('Authentication required');
      const docId = generateDocId('menu');
      try {
        await setDoc(doc(db, 'menuItems', docId), {
          name: clampText(input.name, FIELD_LIMITS.menuName),
          category: input.category,
          price: roundMoney(Math.max(0, Math.min(10000, input.price))),
          description: clampText(input.description, FIELD_LIMITS.menuDescription),
          available: Boolean(input.available),
          createdBy: auth.currentUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `menuItems/${docId}`);
      }
    },
    []
  );

  const updateMenuItem = useCallback(
    async (
      id: string,
      input: {
        name: string;
        category: MenuCategory;
        price: number;
        description: string;
        available: boolean;
      }
    ) => {
      try {
        await updateDoc(doc(db, 'menuItems', id), {
          name: clampText(input.name, FIELD_LIMITS.menuName),
          category: input.category,
          price: roundMoney(Math.max(0, Math.min(10000, input.price))),
          description: clampText(input.description, FIELD_LIMITS.menuDescription),
          available: Boolean(input.available),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `menuItems/${id}`);
      }
    },
    []
  );

  const toggleMenuItemAvailability = useCallback(async (id: string, available: boolean) => {
    try {
      await updateDoc(doc(db, 'menuItems', id), {
        available,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `menuItems/${id}`);
    }
  }, []);

  const deleteMenuItem = useCallback(async (id: string) => {
    try {
      await deleteDoc(doc(db, 'menuItems', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `menuItems/${id}`);
    }
  }, []);

  // Orders CRUD
  const sanitizeLineItems = (items: OrderLineItem[]): OrderLineItem[] =>
    items.slice(0, FIELD_LIMITS.maxLineItems).map((item) => {
      const qty = Math.max(1, Math.min(100, Math.round(item.quantity)));
      const price = roundMoney(Math.max(0, item.price));
      return {
        menuItemId: item.menuItemId,
        name: clampText(item.name, FIELD_LIMITS.menuName),
        category: item.category,
        price,
        quantity: qty,
        total: roundMoney(price * qty),
      };
    });

  const createOrder = useCallback(
    async (input: {
      customerId: string;
      customerName: string;
      tableId: string;
      tableNumber: string;
      items: OrderLineItem[];
      taxRate: number;
      notes: string;
    }): Promise<Order> => {
      if (!auth.currentUser) throw new Error('Authentication required');
      const cleanItems = sanitizeLineItems(input.items);
      if (cleanItems.length === 0) throw new Error('Add at least one food item to create an order.');

      const taxRate = Math.max(0, Math.min(30, Number(input.taxRate) || 0));
      const { subtotal, tax, grandTotal } = calculateOrderTotals(cleanItems, taxRate);
      const docId = generateDocId('ord');
      const orderId = generateCode('ORD');
      const orderDateTime = new Date().toISOString().slice(0, 19);

      const payload = {
        orderId,
        customerId: input.customerId || 'walk-in',
        customerName: clampText(input.customerName || 'Walk-in Guest', FIELD_LIMITS.fullName),
        tableId: input.tableId,
        tableNumber: clampText(input.tableNumber, FIELD_LIMITS.tableNumber),
        items: cleanItems,
        subtotal,
        taxRate,
        tax,
        grandTotal,
        orderDateTime,
        status: 'Pending' as OrderStatus,
        billed: false,
        notes: clampText(input.notes, FIELD_LIMITS.notes),
        createdBy: auth.currentUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, 'orders', docId), payload);
        if (isStaffOrAdmin) {
          const tbl = tables.find((t) => t.id === input.tableId);
          if (tbl && (tbl.status === 'Available' || tbl.status === 'Reserved')) {
            await updateDoc(doc(db, 'tables', tbl.id), {
              status: 'Occupied',
              updatedAt: serverTimestamp(),
            });
          }
        }
        return {
          id: docId,
          ...payload,
          createdAt: undefined,
          updatedAt: undefined,
        };
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `orders/${docId}`);
      }
    },
    [tables, isStaffOrAdmin]
  );

  const updateOrderStatus = useCallback(async (id: string, status: OrderStatus) => {
    try {
      await updateDoc(doc(db, 'orders', id), {
        status,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${id}`);
    }
  }, []);

  const updateOrderItems = useCallback(
    async (id: string, items: OrderLineItem[], taxRate: number, notes: string) => {
      const cleanItems = sanitizeLineItems(items);
      if (cleanItems.length === 0) throw new Error('Order must contain at least one item.');
      const cleanTaxRate = Math.max(0, Math.min(30, Number(taxRate) || 0));
      const { subtotal, tax, grandTotal } = calculateOrderTotals(cleanItems, cleanTaxRate);
      try {
        await updateDoc(doc(db, 'orders', id), {
          items: cleanItems,
          subtotal,
          taxRate: cleanTaxRate,
          tax,
          grandTotal,
          notes: clampText(notes, FIELD_LIMITS.notes),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `orders/${id}`);
      }
    },
    []
  );

  const deleteOrder = useCallback(async (id: string) => {
    try {
      await deleteDoc(doc(db, 'orders', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `orders/${id}`);
    }
  }, []);

  // Billing & Payments
  const generateBillFromOrder = useCallback(
    async (
      order: Order,
      discountType: DiscountType,
      discountValue: number
    ): Promise<Bill> => {
      if (!auth.currentUser) throw new Error('Authentication required');
      const existingBill = bills.find((b) => b.orderId === order.id);
      if (existingBill) return existingBill;

      const cleanItems = sanitizeLineItems(order.items);
      const { discountAmount, tax, grandTotal } = calculateBillTotals(
        order.subtotal,
        order.taxRate,
        discountType,
        discountValue
      );

      const docId = generateDocId('inv');
      const billId = generateCode('INV');
      const billDate = todayDateString();

      const payload = {
        billId,
        orderId: order.id,
        orderCode: order.orderId,
        customerId: order.customerId || '',
        customerName: order.customerName,
        tableNumber: order.tableNumber,
        items: cleanItems,
        subtotal: order.subtotal,
        taxRate: order.taxRate,
        tax,
        discountType,
        discountValue: roundMoney(Math.max(0, discountValue)),
        discountAmount,
        grandTotal,
        paidAmount: 0,
        paymentMethod: 'Pending' as const,
        paymentStatus: 'Unpaid' as const,
        billDate,
        createdBy: auth.currentUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, 'bills', docId), payload);
        await updateDoc(doc(db, 'orders', order.id), {
          billed: true,
          updatedAt: serverTimestamp(),
        });
        return {
          id: docId,
          ...payload,
          createdAt: undefined,
          updatedAt: undefined,
        };
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `bills/${docId}`);
      }
    },
    [bills]
  );

  const updateBillDiscount = useCallback(
    async (bill: Bill, discountType: DiscountType, discountValue: number) => {
      const { discountAmount, tax, grandTotal } = calculateBillTotals(
        bill.subtotal,
        bill.taxRate,
        discountType,
        discountValue
      );
      const paymentStatus =
        bill.paidAmount >= grandTotal
          ? 'Paid'
          : bill.paidAmount > 0
          ? 'Partially Paid'
          : 'Unpaid';
      try {
        await updateDoc(doc(db, 'bills', bill.id), {
          discountType,
          discountValue: roundMoney(Math.max(0, discountValue)),
          discountAmount,
          tax,
          grandTotal,
          paymentStatus,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `bills/${bill.id}`);
      }
    },
    []
  );

  const recordPayment = useCallback(
    async (input: {
      bill: Bill;
      amount: number;
      method: PaymentMethod;
      reference: string;
    }): Promise<{ updatedBill: Bill; paymentId: string }> => {
      if (!auth.currentUser) throw new Error('Authentication required');
      const amount = roundMoney(Math.max(0.01, input.amount));
      const newPaidAmount = roundMoney(input.bill.paidAmount + amount);
      const nextStatus: Bill['paymentStatus'] =
        newPaidAmount >= input.bill.grandTotal - 0.005
          ? 'Paid'
          : newPaidAmount > 0
          ? 'Partially Paid'
          : 'Unpaid';
      const clampedPaid = Math.min(roundMoney(input.bill.grandTotal), newPaidAmount);

      const payDocId = generateDocId('pay');
      const paymentId = generateCode('PAY');

      try {
        await setDoc(doc(db, 'payments', payDocId), {
          paymentId,
          billId: input.bill.id,
          billCode: input.bill.billId,
          orderId: input.bill.orderId,
          customerName: input.bill.customerName,
          tableNumber: input.bill.tableNumber,
          amount,
          method: input.method,
          reference: clampText(input.reference, FIELD_LIMITS.reference),
          paymentDate: new Date().toISOString().slice(0, 19),
          recordedBy: auth.currentUser.uid,
          createdAt: serverTimestamp(),
        });

        await updateDoc(doc(db, 'bills', input.bill.id), {
          paidAmount: clampedPaid,
          paymentMethod: input.method,
          paymentStatus: nextStatus,
          updatedAt: serverTimestamp(),
        });

        if (isStaffOrAdmin && nextStatus === 'Paid') {
          const linkedOrder = orders.find((o) => o.id === input.bill.orderId);
          if (linkedOrder) {
            const tbl = tables.find((t) => t.id === linkedOrder.tableId);
            if (tbl && tbl.status === 'Occupied') {
              await updateDoc(doc(db, 'tables', tbl.id), {
                status: 'Available',
                updatedAt: serverTimestamp(),
              });
            }
          }
        }

        return {
          updatedBill: {
            ...input.bill,
            paidAmount: clampedPaid,
            paymentMethod: input.method,
            paymentStatus: nextStatus,
          },
          paymentId,
        };
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `payments/${payDocId}`);
      }
    },
    [orders, tables, isStaffOrAdmin]
  );

  const placeCustomerFoodOrder = useCallback(
    async (input: {
      customerId: string;
      customerName: string;
      tableId: string;
      tableNumber: string;
      items: OrderLineItem[];
      notes: string;
      payNowOnline: boolean;
      paymentMethod?: PaymentMethod;
      paymentReference?: string;
    }): Promise<{ order: Order; bill: Bill; paymentId?: string }> => {
      const order = await createOrder({
        customerId: input.customerId,
        customerName: input.customerName,
        tableId: input.tableId,
        tableNumber: input.tableNumber,
        items: input.items,
        taxRate: settings.defaultTaxRate ?? 5,
        notes: input.notes,
      });

      const bill = await generateBillFromOrder(order, 'fixed', 0);

      if (input.payNowOnline && input.paymentMethod) {
        const refCode =
          input.paymentReference?.trim() ||
          `${input.paymentMethod.replace(/\s+/g, '').toUpperCase()}-${Date.now().toString().slice(-6)}`;
        const { updatedBill, paymentId } = await recordPayment({
          bill,
          amount: bill.grandTotal,
          method: input.paymentMethod,
          reference: refCode,
        });
        return { order: { ...order, billed: true }, bill: updatedBill, paymentId };
      }

      return { order: { ...order, billed: true }, bill };
    },
    [createOrder, generateBillFromOrder, recordPayment, settings.defaultTaxRate]
  );

  // Settings & Team
  const saveSettings = useCallback(async (next: Omit<RestaurantSettings, 'updatedAt'>) => {
    try {
      await setDoc(doc(db, 'settings', 'restaurant'), {
        restaurantName: clampText(next.restaurantName, FIELD_LIMITS.restaurantName),
        tagline: clampText(next.tagline, FIELD_LIMITS.tagline),
        phone: clampText(next.phone, FIELD_LIMITS.phone),
        email: clampText(next.email, FIELD_LIMITS.email),
        address: clampText(next.address, FIELD_LIMITS.address),
        currencySymbol: clampText(next.currencySymbol || '₹', 5),
        defaultTaxRate: roundMoney(Math.max(0, Math.min(30, Number(next.defaultTaxRate) || 0))),
        defaultSlotMinutes: Math.max(30, Math.min(240, Math.round(next.defaultSlotMinutes || 90))),
        openTime: next.openTime || '11:00',
        closeTime: next.closeTime || '23:00',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'settings/restaurant');
    }
  }, []);

  const updateStaffRoleStatus = useCallback(
    async (
      userId: string,
      updates: { role: UserRole; status: UserStatus; displayName: string; email: string }
    ) => {
      try {
        await updateDoc(doc(db, 'users', userId), {
          displayName: clampText(updates.displayName, FIELD_LIMITS.fullName),
          email: clampText(updates.email, FIELD_LIMITS.email),
          role: updates.role,
          status: updates.status,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${userId}`);
      }
    },
    []
  );

  const loadRupeeMenu = useCallback(
    async (options?: { removeLegacyUsd?: boolean }) => {
      if (!auth.currentUser) throw new Error('Authentication required');
      try {
        await seedRupeeMenuItems(auth.currentUser.uid, {
          removeLegacyUsd: Boolean(options?.removeLegacyUsd && isAdmin),
          switchCurrencyToInr: false,
        });
        if (isAdmin && settings.currencySymbol !== '₹') {
          await saveSettings({
            restaurantName: settings.restaurantName,
            tagline: settings.tagline,
            phone: settings.phone,
            email: settings.email,
            address: settings.address,
            currencySymbol: '₹',
            defaultTaxRate: settings.defaultTaxRate === 8 ? 5 : settings.defaultTaxRate,
            defaultSlotMinutes: settings.defaultSlotMinutes,
            openTime: settings.openTime,
            closeTime: settings.closeTime,
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'menuItems');
      }
    },
    [isAdmin, saveSettings, settings]
  );

  const loadSampleData = useCallback(async () => {
    if (!auth.currentUser) throw new Error('Authentication required');
    try {
      await seedSampleRestaurantData(auth.currentUser.uid);
      if (isAdmin && settings.currencySymbol !== '₹') {
        await saveSettings({
          restaurantName: settings.restaurantName,
          tagline: settings.tagline,
          phone: settings.phone,
          email: settings.email,
          address: settings.address,
          currencySymbol: '₹',
          defaultTaxRate: 5,
          defaultSlotMinutes: settings.defaultSlotMinutes,
          openTime: settings.openTime,
          closeTime: settings.closeTime,
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'sample-seed');
    }
  }, [isAdmin, saveSettings, settings]);

  // One-time auto-populate of the 24 Rupee food items & ₹ currency when Admin opens the app
  useEffect(() => {
    if (!authReady || !profileReady || dataLoading || !isAdmin || !firebaseUser) return;
    if (autoRupeeSyncRef.current) return;

    let alreadySynced = false;
    try {
      alreadySynced = window.localStorage.getItem('tableflow_inr_menu_v1') === 'done';
    } catch {
      // ignore storage restrictions
    }

    const hasRupeeDishes = menuItems.some((m) => m.id.startsWith('menu_in_'));
    if (alreadySynced && hasRupeeDishes) {
      autoRupeeSyncRef.current = true;
      return;
    }

    if (!hasRupeeDishes) {
      autoRupeeSyncRef.current = true;
      void loadRupeeMenu({ removeLegacyUsd: true })
        .then(() => {
          try {
            window.localStorage.setItem('tableflow_inr_menu_v1', 'done');
          } catch {
            // ignore
          }
        })
        .catch(() => {
          autoRupeeSyncRef.current = false;
        });
    } else {
      autoRupeeSyncRef.current = true;
    }
  }, [authReady, profileReady, dataLoading, isAdmin, firebaseUser, menuItems, loadRupeeMenu]);

  const value: AppDataContextValue = {
    firebaseUser,
    userProfile,
    authReady,
    dataLoading,
    activePortalMode,
    isAdmin,
    isStaffOrAdmin,
    customers,
    tables,
    reservations,
    reservationSlots,
    menuItems,
    orders,
    bills,
    payments,
    users,
    settings,
    signInWithRole,
    setActivePortalMode,
    logout,
    ensureSelfCustomerRecord,
    addCustomer,
    updateCustomer,
    deleteCustomer,
    addTable,
    updateTable,
    updateTableStatus,
    deleteTable,
    createReservation,
    updateReservation,
    updateReservationStatus,
    deleteReservation,
    addMenuItem,
    updateMenuItem,
    toggleMenuItemAvailability,
    deleteMenuItem,
    createOrder,
    updateOrderStatus,
    updateOrderItems,
    deleteOrder,
    generateBillFromOrder,
    updateBillDiscount,
    recordPayment,
    placeCustomerFoodOrder,
    saveSettings,
    updateStaffRoleStatus,
    loadSampleData,
    loadRupeeMenu,
  };

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used within AppDataProvider');
  return ctx;
}
