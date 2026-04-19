import { useState, useEffect } from 'react';
import { storage, formatOMR, formatDate, type Invoice, type Customer } from '../lib/storage';

interface Props {
  onBack: () => void;
}

export default function ProfitReport({ onBack }: Props) {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([storage.getInvoices(), storage.getCustomers()]).then(([inv, cust]) => {
      setInvoices(inv);
      setCustomers(cust);
      setLoading(false);
    });
  }, []);

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: 'hsl(0 0% 5%)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ color: 'hsl(45 80% 52%)', fontSize: '0.9rem' }}>Loading report...</div>
      </div>
    );
  }

  const totalRevenue = invoices.reduce((s, inv) => s + inv.totalAmount, 0);
  const totalCost = invoices.reduce((s, inv) => s + inv.items.reduce((si, item) => si + item.costPrice * item.quantity, 0), 0);
  const totalProfit = totalRevenue - totalCost;
  const cashRevenue = invoices.filter(i => i.paymentType === 'cash').reduce((s, i) => s + i.totalAmount, 0);
  const creditRevenue = invoices.filter(i => i.paymentType === 'credit').reduce((s, i) => s + i.totalAmount, 0);
  const totalOutstanding = customers.reduce((s, c) => s + (c.balance || 0), 0);

  const sortedInvoices = [...invoices].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const byMonth: Record<string, { revenue: number; cost: number; count: number }> = {};
  invoices.forEach(inv => {
    const month = inv.date.slice(0, 7);
    if (!byMonth[month]) byMonth[month] = { revenue: 0, cost: 0, count: 0 };
    byMonth[month].revenue += inv.totalAmount;
    byMonth[month].cost += inv.items.reduce((s, i) => s + i.costPrice * i.quantity, 0);
    byMonth[month].count++;
  });

  const productRevenue: Record<string, { name: string; revenue: number; qty: number }> = {};
  invoices.forEach(inv => {
    inv.items.forEach(item => {
      if (!productRevenue[item.productId]) productRevenue[item.productId] = { name: item.productName, revenue: 0, qty: 0 };
      productRevenue[item.productId].revenue += item.total;
      productRevenue[item.productId].qty += item.quantity;
    });
  });
  const topProducts = Object.values(productRevenue).sort((a, b) => b.revenue - a.revenue).slice(0, 5);

  const statCards = [
    { label: 'Total Revenue', value: formatOMR(totalRevenue), color: 'hsl(45 80% 52%)' },
    { label: 'Total Profit', value: formatOMR(totalProfit), color: totalProfit >= 0 ? 'hsl(120 60% 55%)' : 'hsl(0 70% 60%)' },
    { label: 'Cash Received', value: formatOMR(cashRevenue), color: 'hsl(120 60% 55%)' },
    { label: 'Credit Issued', value: formatOMR(creditRevenue), color: 'hsl(30 90% 60%)' },
    { label: 'Outstanding Debt', value: formatOMR(totalOutstanding), color: 'hsl(0 70% 60%)' },
    { label: 'Total Invoices', value: String(invoices.length), color: 'hsl(200 80% 60%)' },
  ];

  return (
    <div style={{ minHeight: '100vh', background: 'hsl(0 0% 5%)', padding: '1rem' }}>
      <div style={{ maxWidth: 700, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem' }}>
          <button className="btn-ghost" onClick={onBack} style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}>← Back</button>
          <h1 style={{ color: 'hsl(45 80% 52%)', fontSize: '1.3rem', fontWeight: 700 }}>Profit Report</h1>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem', marginBottom: '1.5rem' }}>
          {statCards.map((s, i) => (
            <div key={i} className="luxury-card" style={{ padding: '1rem' }}>
              <div style={{ color: 'hsl(0 0% 55%)', fontSize: '0.75rem', marginBottom: '0.3rem', letterSpacing: '0.06em' }}>{s.label.toUpperCase()}</div>
              <div style={{ color: s.color, fontSize: '1.1rem', fontWeight: 800 }}>{s.value}</div>
            </div>
          ))}
        </div>

        {topProducts.length > 0 && (
          <div className="luxury-card" style={{ marginBottom: '1.25rem' }}>
            <h3 style={{ color: 'hsl(0 0% 80%)', fontWeight: 700, marginBottom: '0.75rem', fontSize: '0.9rem' }}>Top Products by Revenue</h3>
            <div style={{ overflowX: 'auto' }}>
              <table className="luxury-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th style={{ textAlign: 'right' }}>Units Sold</th>
                    <th style={{ textAlign: 'right' }}>Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {topProducts.map((p, i) => (
                    <tr key={i}>
                      <td style={{ color: '#fff' }}>{p.name}</td>
                      <td style={{ textAlign: 'right', color: 'hsl(0 0% 70%)' }}>{p.qty}</td>
                      <td style={{ textAlign: 'right', color: 'hsl(45 80% 52%)', fontWeight: 700 }}>{formatOMR(p.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {Object.keys(byMonth).length > 0 && (
          <div className="luxury-card" style={{ marginBottom: '1.25rem' }}>
            <h3 style={{ color: 'hsl(0 0% 80%)', fontWeight: 700, marginBottom: '0.75rem', fontSize: '0.9rem' }}>Monthly Breakdown</h3>
            <div style={{ overflowX: 'auto' }}>
              <table className="luxury-table">
                <thead>
                  <tr>
                    <th>Month</th>
                    <th style={{ textAlign: 'right' }}>Invoices</th>
                    <th style={{ textAlign: 'right' }}>Revenue</th>
                    <th style={{ textAlign: 'right' }}>Profit</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(byMonth).sort((a, b) => b[0].localeCompare(a[0])).map(([month, data]) => (
                    <tr key={month}>
                      <td style={{ color: '#fff' }}>{month}</td>
                      <td style={{ textAlign: 'right', color: 'hsl(0 0% 70%)' }}>{data.count}</td>
                      <td style={{ textAlign: 'right', color: 'hsl(45 80% 52%)', fontWeight: 600 }}>{formatOMR(data.revenue)}</td>
                      <td style={{ textAlign: 'right', color: data.revenue - data.cost >= 0 ? 'hsl(120 60% 55%)' : 'hsl(0 70% 60%)', fontWeight: 600 }}>
                        {formatOMR(data.revenue - data.cost)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {sortedInvoices.length > 0 && (
          <div className="luxury-card">
            <h3 style={{ color: 'hsl(0 0% 80%)', fontWeight: 700, marginBottom: '0.75rem', fontSize: '0.9rem' }}>Recent Invoices</h3>
            <div style={{ overflowX: 'auto' }}>
              <table className="luxury-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Customer</th>
                    <th>Date</th>
                    <th>Type</th>
                    <th style={{ textAlign: 'right' }}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedInvoices.slice(0, 20).map(inv => (
                    <tr key={inv.id}>
                      <td style={{ color: 'hsl(45 80% 52%)', fontWeight: 600, fontFamily: 'monospace' }}>
                        #{String(inv.invoiceNumber).padStart(4, '0')}
                      </td>
                      <td style={{ color: '#fff' }}>{inv.customerName}</td>
                      <td style={{ color: 'hsl(0 0% 60%)', fontSize: '0.8rem' }}>{formatDate(inv.date)}</td>
                      <td>
                        <span className={inv.paymentType === 'cash' ? 'badge-green' : 'badge-red'}>
                          {inv.paymentType === 'cash' ? 'Cash' : 'Credit'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right', color: 'hsl(45 80% 52%)', fontWeight: 700 }}>{formatOMR(inv.totalAmount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {invoices.length === 0 && (
          <div style={{ textAlign: 'center', padding: '3rem', color: 'hsl(0 0% 40%)' }}>
            <p>No sales data yet. Create some invoices to see reports.</p>
          </div>
        )}
      </div>
    </div>
  );
}
