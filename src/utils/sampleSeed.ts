import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { DEFAULT_SETTINGS, type MenuCategory, type TableLocation, type TableStatus } from '../types';
import { calculateBillTotals, calculateOrderTotals, dateOffsetString, todayDateString } from './helpers';

export const LEGACY_USD_MENU_IDS = [
  'menu_bruschetta',
  'menu_calamari',
  'menu_salmon',
  'menu_ribeye',
  'menu_margherita',
  'menu_truffle_pizza',
  'menu_wagyu_burger',
  'menu_crispy_chicken',
  'menu_espresso_tonic',
  'menu_berry_spritz',
  'menu_tiramisu',
  'menu_lava_cake',
] as const;

export const STARTER_MENU_ITEMS: Array<{
  id: string;
  name: string;
  category: MenuCategory;
  price: number;
  description: string;
}> = [
  // Starters
  {
    id: 'menu_in_paneer_tikka',
    name: 'Tandoori Paneer Tikka',
    category: 'Starters',
    price: 280,
    description: 'Char-grilled cottage cheese cubes marinated in hung curd, Kashmiri chilli, and mint chutney.',
  },
  {
    id: 'menu_in_veg_manchurian',
    name: 'Crispy Veg Manchurian Dry',
    category: 'Starters',
    price: 220,
    description: 'Golden vegetable dumplings tossed in wok-fried garlic, soy, and spring onion glaze.',
  },
  {
    id: 'menu_in_chicken_tikka',
    name: 'Murgh Malai Chicken Tikka',
    category: 'Starters',
    price: 340,
    description: 'Tender boneless chicken skewered over charcoal with cream, cardamom, and green chutney.',
  },
  {
    id: 'menu_in_crispy_corn',
    name: 'Masala Crispy Corn',
    category: 'Starters',
    price: 190,
    description: 'Crunchy sweet corn kernels tossed with roasted cumin, chaat masala, onions, and fresh lime.',
  },

  // Main Course
  {
    id: 'menu_in_paneer_butter_masala',
    name: 'Paneer Butter Masala',
    category: 'Main Course',
    price: 320,
    description: 'Soft paneer simmered in rich velvety tomato-cashew makhani gravy finished with butter.',
  },
  {
    id: 'menu_in_dal_makhani',
    name: 'Slow-Cooked Dal Makhani',
    category: 'Main Course',
    price: 260,
    description: 'Overnight-simmered black lentils enriched with white butter, fresh cream, and roasted spices.',
  },
  {
    id: 'menu_in_butter_chicken',
    name: 'Classic Butter Chicken',
    category: 'Main Course',
    price: 390,
    description: 'Tandoor-roasted chicken tikka folded into spiced tomato-butter gravy with kasuri methi.',
  },
  {
    id: 'menu_in_veg_biryani',
    name: 'Subz Dum Biryani',
    category: 'Main Course',
    price: 290,
    description: 'Long-grain saffron basmati rice slow-cooked on dum with spiced vegetables and burani raita.',
  },
  {
    id: 'menu_in_chicken_biryani',
    name: 'Hyderabadi Chicken Dum Biryani',
    category: 'Main Course',
    price: 360,
    description: 'Aromatic basmati layered with marinated chicken, caramelized onions, mint, and mirchi ka salan.',
  },
  {
    id: 'menu_in_butter_naan',
    name: 'Garlic Butter Naan (2 Pcs)',
    category: 'Main Course',
    price: 110,
    description: 'Tandoor-baked leavened flatbread brushed generously with roasted garlic and melted butter.',
  },

  // Pizza
  {
    id: 'menu_in_margherita_pizza',
    name: 'Classic Margherita Pizza',
    category: 'Pizza',
    price: 299,
    description: 'Hand-stretched crust layered with San Marzano tomato sauce, mozzarella, and fresh basil.',
  },
  {
    id: 'menu_in_farmhouse_pizza',
    name: 'Farmhouse Veg Supreme Pizza',
    category: 'Pizza',
    price: 379,
    description: 'Loaded with crisp bell peppers, sweet corn, mushrooms, red onions, and melted mozzarella.',
  },
  {
    id: 'menu_in_tandoori_paneer_pizza',
    name: 'Tandoori Paneer Tikka Pizza',
    category: 'Pizza',
    price: 419,
    description: 'Spiced makhani base topped with smoky paneer tikka, jalapenos, red paprika, and cheese.',
  },
  {
    id: 'menu_in_peri_chicken_pizza',
    name: 'Peri-Peri Chicken Pizza',
    category: 'Pizza',
    price: 449,
    description: 'Fiery peri-peri grilled chicken, roasted peppers, red onion rings, and mozzarella cheese.',
  },

  // Burgers
  {
    id: 'menu_in_veg_cheese_burger',
    name: 'Classic Veg Cheese Burger',
    category: 'Burgers',
    price: 169,
    description: 'Crispy herb-potato patty, cheddar slice, lettuce, tomato, and tangy burger mayo with fries.',
  },
  {
    id: 'menu_in_crispy_paneer_burger',
    name: 'Crispy Paneer Tikka Burger',
    category: 'Burgers',
    price: 219,
    description: 'Golden panko-crusted paneer slab, tandoori mayo, pickled onions on a toasted brioche bun.',
  },
  {
    id: 'menu_in_spicy_chicken_burger',
    name: 'Spicy Crunch Chicken Burger',
    category: 'Burgers',
    price: 249,
    description: 'Buttermilk fried chicken fillet, chipotle sauce, crunchy slaw, and melted cheese with fries.',
  },

  // Beverages
  {
    id: 'menu_in_masala_chai',
    name: 'Kulhad Masala Chai',
    category: 'Beverages',
    price: 60,
    description: 'Freshly brewed Assam tea infused with crushed ginger, green cardamom, and cinnamon.',
  },
  {
    id: 'menu_in_cold_coffee',
    name: 'Belgian Cold Coffee',
    category: 'Beverages',
    price: 149,
    description: 'Chilled espresso blended thick with milk, vanilla ice cream, and dark cocoa drizzle.',
  },
  {
    id: 'menu_in_fresh_lime_soda',
    name: 'Fresh Lime Soda (Sweet/Salted)',
    category: 'Beverages',
    price: 99,
    description: 'Sparkling soda with freshly squeezed nimbu, roasted jeera, black salt, and mint leaves.',
  },
  {
    id: 'menu_in_mango_lassi',
    name: 'Kesar Mango Lassi',
    category: 'Beverages',
    price: 130,
    description: 'Creamy churned curd blended with Alphonso mango pulp, saffron strands, and pistachios.',
  },

  // Desserts
  {
    id: 'menu_in_gulab_jamun',
    name: 'Warm Gulab Jamun (2 Pcs)',
    category: 'Desserts',
    price: 110,
    description: 'Soft khoya dumplings soaked in rose-cardamom sugar syrup, served warm.',
  },
  {
    id: 'menu_in_rasmalai',
    name: 'Kesar Pista Rasmalai',
    category: 'Desserts',
    price: 140,
    description: 'Delicate chhena patties chilled in saffron-infused thickened milk with slivered pistachios.',
  },
  {
    id: 'menu_in_sizzling_brownie',
    name: 'Sizzling Chocolate Brownie',
    category: 'Desserts',
    price: 210,
    description: 'Warm walnut fudge brownie served on a hot sizzler with vanilla ice cream and hot chocolate sauce.',
  },
];

export async function seedRupeeMenuItems(
  uid: string,
  options?: { removeLegacyUsd?: boolean; switchCurrencyToInr?: boolean }
): Promise<void> {
  await Promise.all(
    STARTER_MENU_ITEMS.map((m) =>
      setDoc(doc(db, 'menuItems', m.id), {
        name: m.name,
        category: m.category,
        price: m.price,
        description: m.description,
        available: true,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    )
  );

  if (options?.removeLegacyUsd) {
    await Promise.all(
      LEGACY_USD_MENU_IDS.map((legacyId) =>
        deleteDoc(doc(db, 'menuItems', legacyId)).catch(() => {
          // ignore if legacy doc does not exist
        })
      )
    );
  }

  if (options?.switchCurrencyToInr) {
    await setDoc(doc(db, 'settings', 'restaurant'), {
      restaurantName: DEFAULT_SETTINGS.restaurantName,
      tagline: DEFAULT_SETTINGS.tagline,
      phone: DEFAULT_SETTINGS.phone,
      email: DEFAULT_SETTINGS.email,
      address: DEFAULT_SETTINGS.address,
      currencySymbol: '₹',
      defaultTaxRate: 5,
      defaultSlotMinutes: DEFAULT_SETTINGS.defaultSlotMinutes,
      openTime: DEFAULT_SETTINGS.openTime,
      closeTime: DEFAULT_SETTINGS.closeTime,
      updatedAt: serverTimestamp(),
    });
  }
}

export async function seedSampleRestaurantData(uid: string): Promise<void> {
  const today = todayDateString();
  const yesterday = dateOffsetString(-1);
  const twoDaysAgo = dateOffsetString(-2);
  const tomorrow = dateOffsetString(1);

  // Stage 1: Independent entities (Tables, Customers, Menu Items, Currency Settings)
  const sampleTables: Array<{
    id: string;
    tableId: string;
    tableNumber: string;
    capacity: number;
    location: TableLocation;
    status: TableStatus;
    notes: string;
  }> = [
    { id: 'tbl_01', tableId: 'TBL-01', tableNumber: 'T-01', capacity: 2, location: 'Indoor', status: 'Available', notes: 'Window banquette seating' },
    { id: 'tbl_02', tableId: 'TBL-02', tableNumber: 'T-02', capacity: 4, location: 'Indoor', status: 'Occupied', notes: 'Center main dining floor' },
    { id: 'tbl_03', tableId: 'TBL-03', tableNumber: 'T-03', capacity: 4, location: 'Indoor', status: 'Reserved', notes: 'Near open kitchen view' },
    { id: 'tbl_04', tableId: 'TBL-04', tableNumber: 'T-04', capacity: 6, location: 'Indoor', status: 'Available', notes: 'Family dining booth' },
    { id: 'tbl_05', tableId: 'TBL-05', tableNumber: 'P-01', capacity: 2, location: 'Outdoor', status: 'Available', notes: 'Garden terrace corner' },
    { id: 'tbl_06', tableId: 'TBL-06', tableNumber: 'P-02', capacity: 4, location: 'Outdoor', status: 'Reserved', notes: 'Covered patio lounge' },
    { id: 'tbl_07', tableId: 'TBL-07', tableNumber: 'V-01', capacity: 8, location: 'VIP', status: 'Available', notes: 'Private glass dining alcove' },
    { id: 'tbl_08', tableId: 'TBL-08', tableNumber: 'V-02', capacity: 10, location: 'VIP', status: 'Maintenance', notes: 'Lighting fixture adjustment' },
  ];

  const sampleCustomers = [
    { id: 'cust_1001', customerId: 'CUST-1001', fullName: 'Aarav Sharma', phone: '+91 98110 44210', email: 'aarav.sharma@example.com', address: '84 Greater Kailash Part 1, New Delhi', registrationDate: twoDaysAgo, notes: 'Prefers window tables, less spicy' },
    { id: 'cust_1002', customerId: 'CUST-1002', fullName: 'Rohan Verma', phone: '+91 98201 90123', email: 'rohan.verma@example.com', address: '215 Bandra West, Mumbai', registrationDate: twoDaysAgo, notes: 'Regular dinner guest' },
    { id: 'cust_1003', customerId: 'CUST-1003', fullName: 'Priya Nair', phone: '+91 98450 22198', email: 'priya.nair@example.com', address: '19 Indiranagar, Bengaluru', registrationDate: yesterday, notes: 'Anniversary celebration notes' },
    { id: 'cust_1004', customerId: 'CUST-1004', fullName: 'Vikram Mehta', phone: '+91 98180 33405', email: 'vikram.mehta@example.com', address: '510 DLF Phase 4, Gurugram', registrationDate: yesterday, notes: 'Corporate lunch host' },
    { id: 'cust_1005', customerId: 'CUST-1005', fullName: 'Ananya Gupta', phone: '+91 98712 77654', email: 'ananya.gupta@example.com', address: '73 Gomti Nagar, Lucknow', registrationDate: today, notes: 'Pure vegetarian preferences' },
  ];

  await Promise.all([
    ...sampleTables.map((t) =>
      setDoc(doc(db, 'tables', t.id), {
        tableId: t.tableId,
        tableNumber: t.tableNumber,
        capacity: t.capacity,
        location: t.location,
        status: t.status,
        notes: t.notes,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    ),
    ...sampleCustomers.map((c) =>
      setDoc(doc(db, 'customers', c.id), {
        customerId: c.customerId,
        fullName: c.fullName,
        phone: c.phone,
        email: c.email,
        address: c.address,
        registrationDate: c.registrationDate,
        notes: c.notes,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    ),
    seedRupeeMenuItems(uid, { removeLegacyUsd: true, switchCurrencyToInr: false }),
  ]);

  // Stage 2: Dependent entities (Reservations, Orders)
  const sampleReservations = [
    {
      id: 'res_1001',
      reservationId: 'RES-1001',
      customerId: 'cust_1001',
      customerName: 'Aarav Sharma',
      tableId: 'tbl_03',
      tableNumber: 'T-03',
      reservationDate: today,
      reservationTime: '19:00',
      durationMinutes: 90,
      guests: 4,
      specialRequests: 'Less spicy starters requested',
      status: 'Confirmed',
    },
    {
      id: 'res_1002',
      reservationId: 'RES-1002',
      customerId: 'cust_1003',
      customerName: 'Priya Nair',
      tableId: 'tbl_06',
      tableNumber: 'P-02',
      reservationDate: today,
      reservationTime: '20:00',
      durationMinutes: 90,
      guests: 3,
      specialRequests: 'Anniversary dessert plate',
      status: 'Confirmed',
    },
    {
      id: 'res_1003',
      reservationId: 'RES-1003',
      customerId: 'cust_1004',
      customerName: 'Vikram Mehta',
      tableId: 'tbl_07',
      tableNumber: 'V-01',
      reservationDate: tomorrow,
      reservationTime: '13:00',
      durationMinutes: 120,
      guests: 6,
      specialRequests: 'Quiet seating for client lunch',
      status: 'Pending',
    },
    {
      id: 'res_1004',
      reservationId: 'RES-1004',
      customerId: 'cust_1002',
      customerName: 'Rohan Verma',
      tableId: 'tbl_02',
      tableNumber: 'T-02',
      reservationDate: yesterday,
      reservationTime: '19:30',
      durationMinutes: 90,
      guests: 4,
      specialRequests: '',
      status: 'Completed',
    },
  ];

  const order1Items = [
    { menuItemId: 'menu_in_paneer_tikka', name: 'Tandoori Paneer Tikka', category: 'Starters' as MenuCategory, price: 280, quantity: 1, total: 280 },
    { menuItemId: 'menu_in_butter_chicken', name: 'Classic Butter Chicken', category: 'Main Course' as MenuCategory, price: 390, quantity: 1, total: 390 },
    { menuItemId: 'menu_in_butter_naan', name: 'Garlic Butter Naan (2 Pcs)', category: 'Main Course' as MenuCategory, price: 110, quantity: 2, total: 220 },
    { menuItemId: 'menu_in_fresh_lime_soda', name: 'Fresh Lime Soda (Sweet/Salted)', category: 'Beverages' as MenuCategory, price: 99, quantity: 2, total: 198 },
  ];
  const order1Totals = calculateOrderTotals(order1Items, 5);

  const order2Items = [
    { menuItemId: 'menu_in_paneer_butter_masala', name: 'Paneer Butter Masala', category: 'Main Course' as MenuCategory, price: 320, quantity: 1, total: 320 },
    { menuItemId: 'menu_in_tandoori_paneer_pizza', name: 'Tandoori Paneer Tikka Pizza', category: 'Pizza' as MenuCategory, price: 419, quantity: 1, total: 419 },
    { menuItemId: 'menu_in_gulab_jamun', name: 'Warm Gulab Jamun (2 Pcs)', category: 'Desserts' as MenuCategory, price: 110, quantity: 2, total: 220 },
  ];
  const order2Totals = calculateOrderTotals(order2Items, 5);

  const order3Items = [
    { menuItemId: 'menu_in_crispy_paneer_burger', name: 'Crispy Paneer Tikka Burger', category: 'Burgers' as MenuCategory, price: 219, quantity: 2, total: 438 },
    { menuItemId: 'menu_in_cold_coffee', name: 'Belgian Cold Coffee', category: 'Beverages' as MenuCategory, price: 149, quantity: 2, total: 298 },
  ];
  const order3Totals = calculateOrderTotals(order3Items, 5);

  await Promise.all([
    ...sampleReservations.map((r) =>
      setDoc(doc(db, 'reservations', r.id), {
        ...r,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    ),
    ...sampleReservations.map((r) =>
      setDoc(doc(db, 'reservationSlots', r.id), {
        reservationDocId: r.id,
        tableId: r.tableId,
        tableNumber: r.tableNumber,
        reservationDate: r.reservationDate,
        reservationTime: r.reservationTime,
        durationMinutes: r.durationMinutes,
        status: r.status,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    ),
    setDoc(doc(db, 'orders', 'ord_1001'), {
      orderId: 'ORD-1001',
      customerId: 'cust_1002',
      customerName: 'Rohan Verma',
      tableId: 'tbl_02',
      tableNumber: 'T-02',
      items: order1Items,
      subtotal: order1Totals.subtotal,
      taxRate: 5,
      tax: order1Totals.tax,
      grandTotal: order1Totals.grandTotal,
      orderDateTime: `${yesterday}T19:45:00`,
      status: 'Served',
      billed: true,
      notes: 'Medium spice level',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
    setDoc(doc(db, 'orders', 'ord_1002'), {
      orderId: 'ORD-1002',
      customerId: 'cust_1001',
      customerName: 'Aarav Sharma',
      tableId: 'tbl_02',
      tableNumber: 'T-02',
      items: order2Items,
      subtotal: order2Totals.subtotal,
      taxRate: 5,
      tax: order2Totals.tax,
      grandTotal: order2Totals.grandTotal,
      orderDateTime: `${today}T12:40:00`,
      status: 'Served',
      billed: true,
      notes: 'Serve gulab jamun warm after main course',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
    setDoc(doc(db, 'orders', 'ord_1003'), {
      orderId: 'ORD-1003',
      customerId: 'cust_1005',
      customerName: 'Ananya Gupta',
      tableId: 'tbl_01',
      tableNumber: 'T-01',
      items: order3Items,
      subtotal: order3Totals.subtotal,
      taxRate: 5,
      tax: order3Totals.tax,
      grandTotal: order3Totals.grandTotal,
      orderDateTime: `${today}T13:15:00`,
      status: 'Preparing',
      billed: false,
      notes: 'Extra crispy fries on the side',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  ]);

  // Stage 3: Bills & Payments
  const bill1Calc = calculateBillTotals(order1Totals.subtotal, 5, 'fixed', 0);
  const bill2Calc = calculateBillTotals(order2Totals.subtotal, 5, 'percent', 10);

  await Promise.all([
    setDoc(doc(db, 'bills', 'inv_1001'), {
      billId: 'INV-1001',
      orderId: 'ord_1001',
      orderCode: 'ORD-1001',
      customerId: 'cust_1002',
      customerName: 'Rohan Verma',
      tableNumber: 'T-02',
      items: order1Items,
      subtotal: order1Totals.subtotal,
      taxRate: 5,
      tax: bill1Calc.tax,
      discountType: 'fixed',
      discountValue: 0,
      discountAmount: bill1Calc.discountAmount,
      grandTotal: bill1Calc.grandTotal,
      paidAmount: bill1Calc.grandTotal,
      paymentMethod: 'Credit Card',
      paymentStatus: 'Paid',
      billDate: yesterday,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
    setDoc(doc(db, 'bills', 'inv_1002'), {
      billId: 'INV-1002',
      orderId: 'ord_1002',
      orderCode: 'ORD-1002',
      customerId: 'cust_1001',
      customerName: 'Aarav Sharma',
      tableNumber: 'T-02',
      items: order2Items,
      subtotal: order2Totals.subtotal,
      taxRate: 5,
      tax: bill2Calc.tax,
      discountType: 'percent',
      discountValue: 10,
      discountAmount: bill2Calc.discountAmount,
      grandTotal: bill2Calc.grandTotal,
      paidAmount: bill2Calc.grandTotal,
      paymentMethod: 'UPI',
      paymentStatus: 'Paid',
      billDate: today,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  ]);

  await Promise.all([
    setDoc(doc(db, 'payments', 'pay_1001'), {
      paymentId: 'PAY-1001',
      billId: 'inv_1001',
      billCode: 'INV-1001',
      orderId: 'ord_1001',
      customerName: 'Rohan Verma',
      tableNumber: 'T-02',
      amount: bill1Calc.grandTotal,
      method: 'Credit Card',
      reference: 'VISA-4921',
      paymentDate: `${yesterday}T21:10:00`,
      recordedBy: uid,
      createdAt: serverTimestamp(),
    }),
    setDoc(doc(db, 'payments', 'pay_1002'), {
      paymentId: 'PAY-1002',
      billId: 'inv_1002',
      billCode: 'INV-1002',
      orderId: 'ord_1002',
      customerName: 'Aarav Sharma',
      tableNumber: 'T-02',
      amount: bill2Calc.grandTotal,
      method: 'UPI',
      reference: 'UPI-883920',
      paymentDate: `${today}T13:20:00`,
      recordedBy: uid,
      createdAt: serverTimestamp(),
    }),
  ]);
}
