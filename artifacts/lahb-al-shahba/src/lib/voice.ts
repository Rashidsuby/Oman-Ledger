import type { Customer, InvoiceItem } from './storage';

export type VoiceInvoiceDraft = {
  customer: Customer;
  items: InvoiceItem[];
  paymentType: 'cash' | 'credit';
  transcript: string;
};

export type VoiceCommand =
  | { kind: 'invoice'; draft: VoiceInvoiceDraft; confidence: number }
  | { kind: 'payment'; customer: Customer; amount: number; transcript: string; confidence: number }
  | { kind: 'expense'; name: string; amount: number; transcript: string; confidence: number }
  | { kind: 'balance'; customer: Customer; transcript: string; confidence: number }
  | { kind: 'needs_clarification'; intent: string; message: string; transcript: string }
  | { kind: 'error'; message: string; transcript: string };

export const examples = [
  'Create invoice for Ahmed: 2 Water at 1.500 cash',
  'فاتورة لأحمد، ٢ ماء بسعر ١٫٥ نقدي',
  'Received 20 from Ahmed',
  'استلمنا ٢٠ من أحمد',
  'What is the balance of Ahmed?',
  'كم رصيد أحمد؟',
  'Expense fuel 5',
  'مصروف بنزين ٥',
];
