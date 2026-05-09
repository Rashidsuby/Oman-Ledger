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

export interface Expense {
  id: string;
  name: string;
  amount: number;
  date: string;
  createdBy: string;
}

const defaultSettings: BusinessSettings = {
  companyName: 'Lahb Al Shahba',
  phone: '',
  address: '',
  taxCR: '',
  logo: '',
};

export const storage = {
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
    const { data } = await supabase.from('customers').select('balance').eq('id', id).single();
    const newBalance = Math.max(0, Number(data?.balance || 0) - amount);
    await supabase.from('customers').update({ balance: newBalance }).eq('id', id);
    return newBalance;
  },

  settleDebt: async (id: string) => {
    await supabase.from('customers').update({ balance: 0 }).eq('id', id);
  },

  deleteCustomer: async (id: string) => {
    await supabase.from('customers').delete().eq('id', id);
  },

  getProducts: async (): Promise<Product[]> => {
    const { data } = await supabase.from('products').select('*').order('name');
    return (data || []).map(p => ({ id: p.id, name: p.name, defaultPrice: Number(p.default_price) || 0, costPrice: Number(p.cost_price) || 0 }));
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

  addInvoice: async (inv: Omit<Invoice, 'id' | 'invoiceNumber'>): Promise<Invoice> => {
    const { data: settings } = await supabase.from('settings').select('invoice_counter').eq('id', 1).single();
    const counter = Number(settings?.invoice_counter || 999) + 1;
    await supabase.from('settings').update({ invoice_counter: counter }).eq('id', 1);
    const { data } = await supabase.from('invoices').insert({
      invoice_number: counter,
      customer_id: inv.customerId || null,
      customer_name: inv.customerName,
      customer_phone: inv.customerPhone || '',
      items: inv.items,
      payment_type: inv.paymentType,
      total_amount: inv.totalAmount,
      amount_paid: inv.amountPaid,
      remaining_balance: inv.remainingBalance,
      date: inv.date,
      created_by: inv.createdBy || '',
    }).select().single();
    return mapInvoice(data!);
  },

  deleteInvoice: async (id: string) => {
    await supabase.from('invoices').delete().eq('id', id);
  },

  getExpenses: async (): Promise<Expense[]> => {
    const { data } = await supabase.from('expenses').select('*').order('date', { ascending: false });
    return (data || []).map(e => ({ id: e.id, name: e.name, amount: Number(e.amount) || 0, date: e.date, createdBy: e.created_by || '' }));
  },

  addExpense: async (name: string, amount: number, createdBy: string): Promise<Expense> => {
    const { data } = await supabase.from('expenses').insert({
      name: name.trim(),
      amount,
      date: new Date().toISOString(),
      created_by: createdBy,
    }).select().single();
    return { id: data!.id, name: data!.name, amount: Number(data!.amount), date: data!.date, createdBy: data!.created_by || '' };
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
