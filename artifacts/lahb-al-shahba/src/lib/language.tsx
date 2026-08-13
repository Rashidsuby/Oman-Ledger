import { createContext, useContext, useEffect, useMemo, useState } from 'react';

export type Language = 'en' | 'ar';

const copy = {
  en: {
    dashboard: 'Dashboard', newInvoice: 'New invoice', customers: 'Customers', ledger: 'Credit ledger', invoices: 'Invoices', expense: 'Add expense',
    todaySales: "Today's sales", outstanding: 'Outstanding credit', expenses: 'Expenses', net: 'Net today', invoicesCount: 'invoices',
    quickActions: 'Quick actions', recentExpenses: 'Recent expenses', viewAll: 'View all', welcome: 'Welcome back', date: 'Date',
    language: 'العربية', preview: 'Preview invoice & PDF', back: 'Back', customer: 'Customer', products: 'Products', payment: 'Payment',
    cash: 'Cash', credit: 'Credit', partial: 'Partial', total: 'Total', addItem: 'Add item', newCustomer: 'New customer',
  },
  ar: {
    dashboard: 'لوحة التحكم', newInvoice: 'فاتورة جديدة', customers: 'العملاء', ledger: 'سجل الآجل', invoices: 'الفواتير', expense: 'إضافة مصروف',
    todaySales: 'مبيعات اليوم', outstanding: 'إجمالي الآجل', expenses: 'المصروفات', net: 'صافي اليوم', invoicesCount: 'فواتير',
    quickActions: 'إجراءات سريعة', recentExpenses: 'أحدث المصروفات', viewAll: 'عرض الكل', welcome: 'مرحباً بعودتك', date: 'التاريخ',
    language: 'English', preview: 'معاينة الفاتورة وPDF', back: 'رجوع', customer: 'العميل', products: 'المنتجات', payment: 'طريقة الدفع',
    cash: 'نقدي', credit: 'آجل', partial: 'جزئي', total: 'الإجمالي', addItem: 'إضافة صنف', newCustomer: 'عميل جديد',
  },
} as const;

type CopyKey = keyof typeof copy.en;
type LanguageContextValue = { language: Language; toggleLanguage: () => void; t: (key: CopyKey) => string };
const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguage] = useState<Language>(() => localStorage.getItem('oman-ledger-language') === 'ar' ? 'ar' : 'en');
  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
    localStorage.setItem('oman-ledger-language', language);
  }, [language]);
  const value = useMemo(() => ({ language, toggleLanguage: () => setLanguage(value => value === 'en' ? 'ar' : 'en'), t: (key: CopyKey) => copy[language][key] }), [language]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const value = useContext(LanguageContext);
  if (!value) throw new Error('useLanguage must be used inside LanguageProvider');
  return value;
}
