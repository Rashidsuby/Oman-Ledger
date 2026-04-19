export interface BusinessSettings {
  companyName: string;
  phone: string;
  address: string;
  taxCR: string;
  logo: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  balance: number;
}

export interface Product {
  id: string;
  name: string;
  defaultPrice: number;
  costPrice: number;
}

export interface InvoiceItem {
  productId: string;
  productName: string;
  quantity: number;
  sellingPrice: number;
  costPrice: number;
  total: number;
}

export interface Invoice {
  id: string;
  invoiceNumber: number;
  customerId: string;
  customerName: string;
  customerPhone: string;
  items: InvoiceItem[];
  paymentType: "cash" | "credit";
  totalAmount: number;
  amountPaid: number;
  remainingBalance: number;
  date: string;
  createdBy: string;
}

export interface SalesUser {
  id: string;
  name: string;
}

export interface Expense {
  id: string;
  name: string;
  amount: number;
  date: string;
  createdBy: string;
}

const KEYS = {
  SETTINGS: "lahb_settings",
  CUSTOMERS: "lahb_customers",
  PRODUCTS: "lahb_products",
  INVOICES: "lahb_invoices",
  INVOICE_COUNTER: "lahb_invoice_counter",
  ADMIN_PIN: "lahb_admin_pin",
  USERS: "lahb_users",
  EXPENSES: "lahb_expenses",
};

function get<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function set<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value));
}

export const storage = {
  getSettings: (): BusinessSettings =>
    get<BusinessSettings>(KEYS.SETTINGS, {
      companyName: "Lahb Al Shahba",
      phone: "",
      address: "",
      taxCR: "",
      logo: "",
    }),
  saveSettings: (s: BusinessSettings) => set(KEYS.SETTINGS, s),

  getAdminPin: (): string => get<string>(KEYS.ADMIN_PIN, "1234"),
  saveAdminPin: (pin: string) => set(KEYS.ADMIN_PIN, pin),

  getUsers: (): SalesUser[] => get<SalesUser[]>(KEYS.USERS, []),
  saveUsers: (u: SalesUser[]) => set(KEYS.USERS, u),
  addUser: (name: string): SalesUser => {
    const users = storage.getUsers();
    const newU: SalesUser = { id: crypto.randomUUID(), name: name.trim() };
    users.push(newU);
    set(KEYS.USERS, users);
    return newU;
  },
  deleteUser: (id: string) => {
    const users = storage.getUsers().filter((u) => u.id !== id);
    set(KEYS.USERS, users);
  },

  getCustomers: (): Customer[] => get<Customer[]>(KEYS.CUSTOMERS, []),
  saveCustomers: (c: Customer[]) => set(KEYS.CUSTOMERS, c),
  addCustomer: (c: Omit<Customer, "id">): Customer => {
    const customers = storage.getCustomers();
    const newC: Customer = {
      ...c,
      id: crypto.randomUUID(),
      balance: c.balance || 0,
    };
    customers.push(newC);
    set(KEYS.CUSTOMERS, customers);
    return newC;
  },
  updateCustomerBalance: (id: string, delta: number) => {
    const customers = storage.getCustomers();
    const idx = customers.findIndex((c) => c.id === id);
    if (idx !== -1) {
      customers[idx].balance = Math.max(
        0,
        (customers[idx].balance || 0) + delta,
      );
      set(KEYS.CUSTOMERS, customers);
    }
  },
  recordPayment: (id: string, amount: number) => {
    const customers = storage.getCustomers();
    const idx = customers.findIndex((c) => c.id === id);
    if (idx !== -1) {
      customers[idx].balance = Math.max(
        0,
        (customers[idx].balance || 0) - amount,
      );
      set(KEYS.CUSTOMERS, customers);
    }
  },
  settleDebt: (id: string) => {
    const customers = storage.getCustomers();
    const idx = customers.findIndex((c) => c.id === id);
    if (idx !== -1) {
      customers[idx].balance = 0;
      set(KEYS.CUSTOMERS, customers);
    }
  },
  deleteCustomer: (id: string) => {
    const customers = storage.getCustomers().filter((c) => c.id !== id);
    set(KEYS.CUSTOMERS, customers);
  },

  getProducts: (): Product[] => get<Product[]>(KEYS.PRODUCTS, []),
  saveProducts: (p: Product[]) => set(KEYS.PRODUCTS, p),
  addProduct: (p: Omit<Product, "id">): Product => {
    const products = storage.getProducts();
    const newP: Product = { ...p, id: crypto.randomUUID() };
    products.push(newP);
    set(KEYS.PRODUCTS, products);
    return newP;
  },
  deleteProduct: (id: string) => {
    const products = storage.getProducts().filter((p) => p.id !== id);
    set(KEYS.PRODUCTS, products);
  },

  getInvoices: (): Invoice[] => get<Invoice[]>(KEYS.INVOICES, []),
  saveInvoices: (inv: Invoice[]) => set(KEYS.INVOICES, inv),
  addInvoice: (inv: Omit<Invoice, "id" | "invoiceNumber">): Invoice => {
    const invoices = storage.getInvoices();
    const counter = get<number>(KEYS.INVOICE_COUNTER, 999);
    const newCounter = counter + 1;
    set(KEYS.INVOICE_COUNTER, newCounter);
    const newInv: Invoice = {
      ...inv,
      id: crypto.randomUUID(),
      invoiceNumber: newCounter,
    };
    invoices.push(newInv);
    set(KEYS.INVOICES, invoices);
    return newInv;
  },
  deleteInvoice: (id: string) => {
    const invoices = storage.getInvoices().filter((i) => i.id !== id);
    set(KEYS.INVOICES, invoices);
  },

  getNextInvoiceNumber: (): number =>
    get<number>(KEYS.INVOICE_COUNTER, 999) + 1,

  getExpenses: (): Expense[] => get<Expense[]>(KEYS.EXPENSES, []),
  saveExpenses: (e: Expense[]) => set(KEYS.EXPENSES, e),
  addExpense: (name: string, amount: number, createdBy: string): Expense => {
    const expenses = storage.getExpenses();
    const newE: Expense = {
      id: crypto.randomUUID(),
      name: name.trim(),
      amount,
      date: new Date().toISOString(),
      createdBy,
    };
    expenses.push(newE);
    set(KEYS.EXPENSES, expenses);
    return newE;
  },
  deleteExpense: (id: string) => {
    const expenses = storage.getExpenses().filter((e) => e.id !== id);
    set(KEYS.EXPENSES, expenses);
  },
};

export function formatOMR(amount: number): string {
  return amount.toFixed(3) + " OMR";
}

export function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("en-GB");
}

export function toDateKey(dateStr: string): string {
  return dateStr.slice(0, 10);
}
