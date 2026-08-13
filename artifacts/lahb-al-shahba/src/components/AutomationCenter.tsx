import { useEffect, useMemo, useState } from 'react';
import { formatOMR, storage, type Customer, type Expense, type Invoice } from '../lib/storage';
import { useLanguage } from '../lib/language';

const DAY = 86400000;

export default function AutomationCenter({ onClose }: { onClose: () => void }) {
  const { language } = useLanguage();
  const [customers, setCustomers] = useState<Customer[]>([]); const [invoices, setInvoices] = useState<Invoice[]>([]); const [expenses, setExpenses] = useState<Expense[]>([]);
  const [backupMessage, setBackupMessage] = useState(''); const [loading, setLoading] = useState(true);
  useEffect(() => { Promise.all([storage.getCustomers(), storage.getInvoices(), storage.getExpenses()]).then(([c, i, e]) => { setCustomers(c); setInvoices(i); setExpenses(e); setLoading(false); }); }, []);
  const today = new Date().toISOString().slice(0, 10);
  const daily = useMemo(() => { const dayInvoices = invoices.filter(i => i.date.slice(0, 10) === today); const dayExpenses = expenses.filter(e => e.date.slice(0, 10) === today); return { sales: dayInvoices.reduce((sum, i) => sum + i.totalAmount, 0), credit: dayInvoices.reduce((sum, i) => sum + (i.totalAmount - i.amountPaid), 0), payments: 0, expenses: dayExpenses.reduce((sum, e) => sum + e.amount, 0) }; }, [invoices, expenses, today]);
  const overdue = useMemo(() => customers.filter(customer => customer.balance > 0).map(customer => { const oldest = invoices.filter(invoice => invoice.customerId === customer.id && invoice.remainingBalance > 0).sort((a, b) => a.date.localeCompare(b.date))[0]; const days = oldest ? Math.floor((Date.now() - new Date(oldest.date).getTime()) / DAY) : 0; return { customer, days }; }).filter(item => item.days >= 30).sort((a, b) => b.days - a.days), [customers, invoices]);
  async function downloadBackup() {
    const snapshot = { exportedAt: new Date().toISOString(), customers, invoices, expenses, app: 'Oman Ledger' };
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' }); const fileName = `oman-ledger-backup-${today}.json`;
    const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = fileName; link.click(); URL.revokeObjectURL(link.href);
    localStorage.setItem('oman-ledger-last-backup', new Date().toISOString());
    try { await storage.registerBackup(fileName, '', customers.length + invoices.length + expenses.length); } catch { /* Phase 1 database migration may not be enabled yet. The download is still valid. */ }
    setBackupMessage(language === 'ar' ? 'تم تنزيل النسخة الاحتياطية. احفظها في مكان آمن.' : 'Backup downloaded. Save it in a safe location.');
  }
  const lastBackup = localStorage.getItem('oman-ledger-last-backup');
  return <div className="voice-overlay" onClick={onClose}><section className="automation-panel" onClick={e => e.stopPropagation()} dir={language === 'ar' ? 'rtl' : 'ltr'}><button className="voice-close" onClick={onClose}>×</button><span className="voice-kicker">{language === 'ar' ? 'الأتمتة' : 'Automation'}</span><h2>{language === 'ar' ? 'ملخص وتنبيهات العمل' : 'Business summary & alerts'}</h2>
    {loading ? <p>{language === 'ar' ? 'جارٍ التحميل...' : 'Loading...'}</p> : <>
      <div className="automation-summary"><article><span>{language === 'ar' ? 'مبيعات اليوم' : 'Today’s sales'}</span><strong>{formatOMR(daily.sales)}</strong></article><article><span>{language === 'ar' ? 'آجل جديد' : 'Credit issued'}</span><strong>{formatOMR(daily.credit)}</strong></article><article><span>{language === 'ar' ? 'مصروفات اليوم' : 'Today’s expenses'}</span><strong>{formatOMR(daily.expenses)}</strong></article><article><span>{language === 'ar' ? 'إجمالي الآجل' : 'Outstanding credit'}</span><strong>{formatOMR(customers.reduce((sum, customer) => sum + customer.balance, 0))}</strong></article></div>
      <section className="automation-section"><h3>{language === 'ar' ? 'تنبيه: ديون متأخرة (30+ يوم)' : 'Alert: overdue credit (30+ days)'}</h3>{overdue.length === 0 ? <p className="muted">{language === 'ar' ? 'لا توجد ديون متأخرة حالياً.' : 'No overdue credit at the moment.'}</p> : overdue.map(({ customer, days }) => <div className="overdue-row" key={customer.id}><div><b>{customer.name}</b><small>{days} {language === 'ar' ? 'يوم متأخر' : 'days overdue'}</small></div><strong>{formatOMR(customer.balance)}</strong></div>)}</section>
      <section className="automation-section backup-card"><h3>{language === 'ar' ? 'نسخة احتياطية' : 'Backup'}</h3><p>{lastBackup ? `${language === 'ar' ? 'آخر نسخة:' : 'Last backup:'} ${new Date(lastBackup).toLocaleString()}` : (language === 'ar' ? 'لم يتم إنشاء نسخة احتياطية بعد.' : 'No backup has been created yet.')}</p><button className="confirm-voice" onClick={downloadBackup}>{language === 'ar' ? 'تنزيل نسخة احتياطية الآن' : 'Download backup now'}</button>{backupMessage && <div className="voice-notice success">{backupMessage}</div>}<small>{language === 'ar' ? 'تذكير: قم بتنزيل نسخة احتياطية أسبوعياً. المتصفح لا يستطيع إنشاء نسخة تلقائياً وهو مغلق.' : 'Reminder: download a backup weekly. A browser cannot create a backup while it is closed.'}</small></section>
    </>}</section></div>;
}
