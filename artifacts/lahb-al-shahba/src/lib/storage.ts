import { supabase } from './supabase';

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
  sku?: string;
  barcode?: string;
  stockQuantity?: number;
  lowStockThreshold?: number;
}

export interface Supplier { id: string; name: string; phone: string; address: string; }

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
  paymentType: 'cash' | 'credit';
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

export type StaffRole = 'owner' | 'manager' | 'accountant' | 'sales';

export interface StaffProfile extends SalesUser {
  role: StaffRole;
  isActive: boolean;
}

export interface Expense {
  id: string;
  name: string;
  amount: number;
  date: string;
  createdBy: string;
}

export interface CommissionEntry {
  id: number;
  invoiceNumber: number;
  quantity: number;
  ratePerQuantity: number;
  amount: number;
  status: 'pending' | 'paid' | 'voided';
  createdAt: string;
}

export interface DailySummary {
  date: string;
  sales: number;
  cashSales: number;
  creditIssued: number;
  paymentsReceived: number;
  expenses: number;
  outstandingCredit: number;
}

const defaultSettings: BusinessSettings = {
  companyName: 'Lahb Al Shahba',
  phone: '',
  address: '',
  taxCR: '',
  logo: '',
};

function throwIfError(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export const storage = {
  getMyStaffProfile: async (): Promise<StaffProfile | null> => {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    throwIfError(sessionError);
    const user = sessionData.session?.user;
    if (!user) return null;
    const { data, error } = await supabase.from('staff_profiles').select('id,full_name,role,is_active').eq('id', user.id).maybeSingle();
    throwIfError(error);
    if (!data) return null;
    return { id: data.id, name: data.full_name, role: data.role as StaffRole, isActive: data.is_active };
  },

  getSettings: async (): Promise<BusinessSettings> => {
    const { data } = await supabase.from('settings').select('company_name,phone,address,tax_cr,logo').eq('id', 1).single();
    if (!data) return defaultSettings;
    return {
      companyName: data.company_name || 'Lahb Al Shahba',
      phone: data.phone || '',
      address: data.address || '',
      taxCR: data.tax_cr || '',
      logo: data.logo || '',
    };
  },

  saveSettings: async (s: BusinessSettings) => {
    await supabase.from('settings').update({
      company_name: s.companyName,
      phone: s.phone,
      address: s.address,
      tax_cr: s.taxCR,
      logo: s.logo,
    }).eq('id', 1);
  },

  getAdminPin: async (): Promise<string> => {
    const { data } = await supabase.from('settings').select('admin_pin').eq('id', 1).single();
    return data?.admin_pin || '1234';
  },

  saveAdminPin: async (pin: string) => {
    await supabase.from('settings').update({ admin_pin: pin }).eq('id', 1);
  },

  getUsers: async (): Promise<SalesUser[]> => {
    const { data } = await supabase.from('sales_users').select('*').order('name');
    return data || [];
  },

  addUser: async (name: string): Promise<SalesUser> => {
    const { data } = await supabase.from('sales_users').insert({ name: name.trim() }).select().single();
    return data!;
  },

  deleteUser: async (id: string) => {
    await supabase.from('sales_users').delete().eq('id', id);
  },

  getCustomers: async (): Promise<Customer[]> => {
    const { data } = await supabase.from('customers').select('*').order('name');
    return (data || []).map(c => ({ id: c.id, name: c.name, phone: c.phone || '', balance: Number(c.balance) || 0 }));
  },

  addCustomer: async (c: Omit<Customer, 'id'>): Promise<Customer> => {
    const { data } = await supabase.from('customers').insert({
      name: c.name.trim(),
      phone: c.phone?.trim() || '',
      balance: c.balance || 0,
    }).select().single();
    return { id: data!.id, name: data!.name, phone: data!.phone || '', balance: Number(data!.balance) || 0 };
  },

  updateCustomerBalance: async (id: string, delta: number) => {
    const { data: cur } = await supabase.from('customers').select('balance').eq('id', id).single();
    const newBal = Math.max(0, Number(cur?.balance || 0) + delta);
    await supabase.from('customers').update({ balance: newBal }).eq('id', id);
  },

  addPaymentRecord: async (record: {
    customerId: string; customerName: string;
    amount: number; type: 'partial' | 'settled'; recordedBy: string;
  }) => {
    await supabase.from('payment_records').insert({
      customer_id: record.customerId,
      customer_name: record.customerName,
      amount: record.amount,
      type: record.type,
      recorded_by: record.recordedBy,
      date: new Date().toISOString(),
    });
  },

  getPaymentRecords: async (customerId: string) => {
    const { data } = await supabase
      .from('payment_records')
      .select('*')
      .eq('customer_id', customerId)
      .order('date', { ascending: false });
    return (data || []).map((r: {
      id: string; customer_id: string; customer_name: string;
      amount: number; type: string; recorded_by: string; date: string;
    }) => ({
      id: r.id, customerId: r.customer_id, customerName: r.customer_name,
      amount: Number(r.amount), type: r.type as 'partial' | 'settled',
      recordedBy: r.recorded_by, date: r.date,
    }));
  },
  
  getAllPaymentRecords: async () => {
  const { data } = await supabase
    .from('payment_records')
    .select('*')
    .order('date', { ascending: false });
  return (data || []).map((r: {
    id: string; customer_id: string; customer_name: string;
    amount: number; type: string; recorded_by: string; date: string;
  }) => ({
    id: r.id, customerId: r.customer_id, customerName: r.customer_name,
    amount: Number(r.amount), type: r.type as 'partial' | 'settled',
    recordedBy: r.recorded_by, date: r.date,
  }));
},

  recordPayment: async (id: string, amount: number): Promise<number> => {
    const { data, error } = await supabase.rpc('record_customer_payment', { p_customer_id: id, p_amount: amount });
    throwIfError(error);
    return Number(data);
  },

  settleDebt: async (id: string, amount: number): Promise<number> => {
    return storage.recordPayment(id, amount);
  },

  deleteCustomer: async (id: string) => {
    await supabase.from('customers').delete().eq('id', id);
  },

  getProducts: async (): Promise<Product[]> => {
    const { data } = await supabase.from('products').select('*').order('name');
    return (data || []).map(p => ({ id: p.id, name: p.name, defaultPrice: Number(p.default_price) || 0, costPrice: Number(p.cost_price) || 0, sku: p.sku || '', barcode: p.barcode || '', stockQuantity: Number(p.stock_quantity) || 0, lowStockThreshold: Number(p.low_stock_threshold) || 0 }));
  },

  getSuppliers: async (): Promise<Supplier[]> => {
    const { data, error } = await supabase.from('suppliers').select('*').order('name');
    throwIfError(error);
    return (data || []).map(s => ({ id: s.id, name: s.name, phone: s.phone || '', address: s.address || '' }));
  },

  addSupplier: async (supplier: Omit<Supplier, 'id'>): Promise<Supplier> => {
    const { data, error } = await supabase.rpc('add_supplier', { p_name: supplier.name.trim(), p_phone: supplier.phone.trim(), p_address: supplier.address.trim() });
    throwIfError(error); return { id: data.id, name: data.name, phone: data.phone || '', address: data.address || '' };
  },

  recordPurchase: async (supplierId: string, items: { productId: string; quantity: number; costPrice: number }[], reference = '') => {
    const { error } = await supabase.rpc('record_purchase', { p_supplier_id: supplierId, p_items: items, p_reference: reference });
    throwIfError(error);
  },

  voidInvoice: async (invoiceId: string, reason: string) => {
    const { error } = await supabase.rpc('void_invoice', { p_invoice_id: invoiceId, p_reason: reason });
    throwIfError(error);
  },

  closeBusinessDay: async (date: string, countedCash: number, note: string) => {
    const { data, error } = await supabase.rpc('close_business_day', { p_date: date, p_counted_cash: countedCash, p_note: note });
    throwIfError(error); return data;
  },

  addProduct: async (p: Omit<Product, 'id'>): Promise<Product> => {
    const { data } = await supabase.from('products').insert({
      name: p.name.trim(),
      default_price: p.defaultPrice,
      cost_price: p.costPrice,
    }).select().single();
    return { id: data!.id, name: data!.name, defaultPrice: Number(data!.default_price) || 0, costPrice: Number(data!.cost_price) || 0 };
  },

  deleteProduct: async (id: string) => {
    await supabase.from('products').delete().eq('id', id);
  },

  getInvoices: async (): Promise<Invoice[]> => {
    const { data } = await supabase.from('invoices').select('*').order('invoice_number', { ascending: false });
    return (data || []).map(mapInvoice);
  },

  getMyCommissionEntries: async (): Promise<CommissionEntry[]> => {
    const { data, error } = await supabase.from('staff_commission_entries')
      .select('id,invoice_number,quantity,rate_per_quantity,amount,status,created_at')
      .order('created_at', { ascending: false });
    throwIfError(error);
    return (data || []).map(entry => ({
      id: Number(entry.id), invoiceNumber: Number(entry.invoice_number), quantity: Number(entry.quantity),
      ratePerQuantity: Number(entry.rate_per_quantity), amount: Number(entry.amount),
      status: entry.status as CommissionEntry['status'], createdAt: entry.created_at,
    }));
  },

  findPossibleDuplicateInvoice: async (customerId: string, total: number, items: InvoiceItem[]): Promise<Invoice | null> => {
    const today = new Date().toISOString().slice(0, 10);
    const { data, error } = await supabase.from('invoices').select('*').eq('customer_id', customerId).gte('date', `${today}T00:00:00.000Z`).order('date', { ascending: false }).limit(20);
    throwIfError(error);
    const signature = items.map(item => `${item.productId}:${item.quantity}:${item.sellingPrice}`).sort().join('|');
    const match = (data || []).map(mapInvoice).find(invoice => invoice.totalAmount === total && invoice.items.map(item => `${item.productId}:${item.quantity}:${item.sellingPrice}`).sort().join('|') === signature);
    return match || null;
  },

  findPossibleDuplicateExpense: async (name: string, amount: number): Promise<boolean> => {
    const since = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const { data, error } = await supabase.from('expenses').select('id').ilike('name', name.trim()).eq('amount', amount).gte('date', since).limit(1);
    throwIfError(error);
    return (data || []).length > 0;
  },

  findPossibleDuplicatePayment: async (customerId: string, amount: number): Promise<boolean> => {
    const since = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const { data, error } = await supabase.from('payment_records').select('id').eq('customer_id', customerId).eq('amount', amount).gte('date', since).limit(1);
    throwIfError(error);
    return (data || []).length > 0;
  },

  getDailySummary: async (): Promise<DailySummary | null> => {
    const { data, error } = await supabase.rpc('daily_business_summary');
    if (error) return null;
    const summary = data as Record<string, unknown>;
    return { date: String(summary.date), sales: Number(summary.sales) || 0, cashSales: Number(summary.cashSales) || 0, creditIssued: Number(summary.creditIssued) || 0, paymentsReceived: Number(summary.paymentsReceived) || 0, expenses: Number(summary.expenses) || 0, outstandingCredit: Number(summary.outstandingCredit) || 0 };
  },

  addInvoice: async (inv: Omit<Invoice, 'id' | 'invoiceNumber'>): Promise<Invoice> => {
    const { data, error } = await supabase.rpc('post_invoice', {
      p_invoice: {
        customerId: inv.customerId,
        items: inv.items,
        paymentType: inv.paymentType,
        totalAmount: inv.totalAmount,
        amountPaid: inv.amountPaid,
      },
    });
    throwIfError(error);
    return mapInvoice(data as Record<string, unknown>);
  },

  deleteInvoice: async (id: string) => {
    await supabase.from('invoices').delete().eq('id', id);
  },

  getExpenses: async (): Promise<Expense[]> => {
    const { data } = await supabase.from('expenses').select('*').order('date', { ascending: false });
    return (data || []).map(e => ({ id: e.id, name: e.name, amount: Number(e.amount) || 0, date: e.date, createdBy: e.created_by || '' }));
  },

  addExpense: async (name: string, amount: number, createdBy: string): Promise<Expense> => {
    const { data, error } = await supabase.rpc('post_expense', { p_name: name.trim(), p_amount: amount });
    throwIfError(error);
    return { id: data!.id, name: data!.name, amount: Number(data!.amount), date: data!.date, createdBy: data!.created_by || '' };
  },

  registerBackup: async (fileName: string, checksum: string, recordCount: number) => {
    const { error } = await supabase.rpc('register_backup_export', {
      p_file_name: fileName,
      p_checksum: checksum,
      p_record_count: recordCount,
    });
    throwIfError(error);
  },

  deleteExpense: async (id: string) => {
    await supabase.from('expenses').delete().eq('id', id);
  },

  bulkAddCustomers: async (list: Omit<Customer, 'id'>[]): Promise<number> => {
    if (list.length === 0) return 0;
    const rows = list.map(c => ({ name: c.name.trim(), phone: c.phone?.trim() || '', balance: c.balance || 0 }));
    const { error } = await supabase.from('customers').insert(rows);
    return error ? 0 : list.length;
  },

  bulkAddProducts: async (list: Omit<Product, 'id'>[]): Promise<number> => {
    if (list.length === 0) return 0;
    const rows = list.map(p => ({ name: p.name.trim(), default_price: p.defaultPrice, cost_price: p.costPrice }));
    const { error } = await supabase.from('products').insert(rows);
    return error ? 0 : list.length;
  },
};

function mapInvoice(inv: Record<string, unknown>): Invoice {
  return {
    id: inv.id as string,
    invoiceNumber: Number(inv.invoice_number),
    customerId: inv.customer_id as string || '',
    customerName: inv.customer_name as string,
    customerPhone: inv.customer_phone as string || '',
    items: (inv.items as InvoiceItem[]) || [],
    paymentType: inv.payment_type as 'cash' | 'credit',
    totalAmount: Number(inv.total_amount) || 0,
    amountPaid: Number(inv.amount_paid) || 0,
    remainingBalance: Number(inv.remaining_balance) || 0,
    date: inv.date as string,
    createdBy: inv.created_by as string || '',
  };
}

export function formatOMR(amount: number): string {
  return amount.toFixed(3) + ' OMR';
}

export function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-GB');
}

export function toDateKey(dateStr: string): string {
  return dateStr.slice(0, 10);
}
