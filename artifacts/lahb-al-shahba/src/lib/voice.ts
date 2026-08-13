import type { Customer, InvoiceItem, Product } from './storage';

export type VoiceInvoiceDraft = { customer: Customer; item: InvoiceItem; paymentType: 'cash' | 'credit'; transcript: string };
export type VoiceCommand =
  | { kind: 'balance'; customer: Customer; transcript: string }
  | { kind: 'payment'; customer: Customer; amount: number; transcript: string }
  | { kind: 'expense'; name: string; amount: number; transcript: string }
  | { kind: 'invoice'; draft: VoiceInvoiceDraft }
  | { kind: 'error'; message: string; transcript: string };

const clean = (value: string) => value.toLocaleLowerCase().replace(/[،,.:;!?]/g, ' ').replace(/\s+/g, ' ').trim();

function findByName<T extends { name: string }>(items: T[], spokenName: string): T | undefined {
  const spoken = clean(spokenName);
  return items.find(item => clean(item.name) === spoken)
    || items.find(item => clean(item.name).startsWith(spoken) || spoken.startsWith(clean(item.name)))
    || items.find(item => clean(item.name).includes(spoken));
}

function error(message: string, transcript: string): VoiceCommand { return { kind: 'error', message, transcript }; }

export function parseVoiceCommand(transcript: string, customers: Customer[], products: Product[]): VoiceCommand {
  const text = clean(transcript);
  const isArabic = /[\u0600-\u06ff]/.test(transcript);
  const balance = isArabic
    ? text.match(/(?:رصيد|كم.*(?:آجل|مديونية)|حساب)\s+(.+)/)
    : text.match(/(?:balance|credit|how much.*(?:owe|owes))\s+(?:for )?(.+)/);
  if (balance) {
    const customer = findByName(customers, balance[1]);
    return customer ? { kind: 'balance', customer, transcript } : error(`Customer “${balance[1]}” was not found.`, transcript);
  }

  const payment = isArabic
    ? text.match(/(?:استلمنا|استلمت|دفع|دفعة)\s+(\d+(?:\.\d+)?)\s+(?:من)\s+(.+)/)
    : text.match(/(?:received|receive|payment|paid)\s+(\d+(?:\.\d+)?)\s+(?:from|by)\s+(.+)/);
  if (payment) {
    const customer = findByName(customers, payment[2]);
    const amount = Number(payment[1]);
    return customer && amount > 0 ? { kind: 'payment', customer, amount, transcript } : error(customer ? 'Please say a payment amount greater than zero.' : `Customer “${payment[2]}” was not found.`, transcript);
  }

  const expense = isArabic
    ? text.match(/(?:مصروف|اضف مصروف|إضافة مصروف)\s+(.+?)\s+(\d+(?:\.\d+)?)$/)
    : text.match(/(?:expense|add expense)\s+(.+?)\s+(\d+(?:\.\d+)?)$/);
  if (expense) {
    const name = expense[1].trim(); const amount = Number(expense[2]);
    return name && amount > 0 ? { kind: 'expense', name, amount, transcript } : error('Please say an expense name and amount.', transcript);
  }

  const invoice = isArabic
    ? text.match(/(?:فاتورة|انشئ فاتورة|إنشاء فاتورة)\s+(?:ل|للعميل)?\s*(.+?)\s*[:،]\s*(\d+(?:\.\d+)?)\s+(.+?)\s+(?:بسعر|سعر)\s+(\d+(?:\.\d+)?)\s*(نقدي|آجل|اجل)?/)
    : text.match(/(?:create|generate|new)\s+(?:an?\s+)?(?:invoice|bill)\s+(?:for\s+)?(.+?)\s*[:]\s*(\d+(?:\.\d+)?)\s+(.+?)\s+(?:at|for)\s+(\d+(?:\.\d+)?)\s*(cash|credit)?/);
  if (invoice) {
    const customer = findByName(customers, invoice[1]);
    const product = findByName(products, invoice[3]);
    const quantity = Number(invoice[2]); const price = Number(invoice[4]);
    if (!customer) return error(`Customer “${invoice[1]}” was not found.`, transcript);
    if (!product) return error(`Product “${invoice[3]}” was not found.`, transcript);
    if (quantity <= 0 || price < 0) return error('Quantity and price are not valid.', transcript);
    const paymentWord = clean(invoice[5] || '');
    const paymentType: 'cash' | 'credit' = paymentWord.includes('credit') || paymentWord.includes('آجل') || paymentWord.includes('اجل') ? 'credit' : 'cash';
    return { kind: 'invoice', draft: { customer, item: { productId: product.id, productName: product.name, quantity, sellingPrice: price, costPrice: product.costPrice, total: quantity * price }, paymentType, transcript } };
  }

  return error(isArabic
    ? 'لم أفهم الأمر. جرّب: استلمنا 20 من أحمد، أو رصيد أحمد، أو مصروف بنزين 5.'
    : 'I did not understand that. Try: “received 20 from Ahmed”, “balance Ahmed”, or “expense fuel 5”.', transcript);
}

export const examples = [
  '“Create invoice for Ahmed: 2 Water at 1.500 cash”',
  '“Received 20 from Ahmed”',
  '“Balance Ahmed”',
  '“Expense fuel 5”',
  '“أنشئ فاتورة لأحمد: 2 ماء بسعر 1.500 نقدي”',
  '“استلمنا 20 من أحمد”',
  '“رصيد أحمد”',
  '“مصروف بنزين 5”',
];
