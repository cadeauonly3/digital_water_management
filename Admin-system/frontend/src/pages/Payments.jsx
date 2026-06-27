import { useState, useEffect, useMemo } from 'react';
import { IndianRupee, Calendar, TrendingUp, BarChart3 } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, PieChart, Pie, Cell } from 'recharts';
import api from '../api/client';
import { StatCard } from '../components/StatCard';

const PIE_COLORS = ['#0d9488', '#14b8a6', '#5eead4', '#2dd4bf', '#99f6e4', '#ccfbf1', '#115e59'];

function formatMoney(v) {
  return `FRW ${Number(v).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}

export function Payments() {
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [monthFilter, setMonthFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [totalAmount, setTotalAmount] = useState(0);
  const [totalTransactions, setTotalTransactions] = useState(0);

  useEffect(() => {
    setLoading(true);
    const params = { page, limit: 20 };
    if (monthFilter) params.month = monthFilter;
    if (statusFilter) params.status = statusFilter;

    api.get('/payments', { params })
      .then((res) => {
        setPayments(res.data.payments);
        setTotalPages(res.data.totalPages);
        setTotalAmount(res.data.totalAmount);
        setTotalTransactions(res.data.totalTransactions);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [page, monthFilter]);

  const monthlyTrend = useMemo(() => {
    const groups = {};
    payments.forEach(p => {
      const m = p.month || (p.paidAt ? p.paidAt.substring(0, 7) : '');
      if (!m) return;
      if (!groups[m]) groups[m] = { month: m, revenue: 0, transactions: 0, liters: 0 };
      groups[m].revenue += p.amountPaid || 0;
      groups[m].transactions += 1;
      groups[m].liters += p.totalLiters || 0;
    });
    return Object.values(groups).sort((a, b) => a.month.localeCompare(b.month));
  }, [payments]);

  const thisMonth = new Date().toISOString().substring(0, 7);
  const currentPeriod = monthlyTrend.find(m => m.month === thisMonth);
  const prevPeriod = monthlyTrend[monthlyTrend.length - 2];
  const revenueChange = currentPeriod && prevPeriod
    ? ((currentPeriod.revenue - prevPeriod.revenue) / (prevPeriod.revenue || 1)) * 100
    : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Payments</h1>
        <p className="text-gray-500 mt-1">Track all payments made for water usage nationwide</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard title="Total Revenue" value={totalAmount} icon={IndianRupee} color="purple" prefix="FRW " />
        <StatCard title="Total Transactions" value={totalTransactions} icon={IndianRupee} color="teal" />
        <StatCard title="This Month" value={currentPeriod?.revenue || 0} icon={Calendar} color="blue" prefix="FRW " trend={revenueChange != null ? Math.round(revenueChange) : undefined} />
      </div>

      {monthlyTrend.length > 0 && !loading && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
              <div className="flex items-center gap-2 mb-4">
                <TrendingUp className="w-5 h-5 text-teal-600" />
                <h2 className="text-lg font-bold text-gray-900">Revenue Trend</h2>
              </div>
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={monthlyTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0fdfa" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `FRW ${(v / 1000).toFixed(0)}k`} />
                  <Tooltip formatter={(v) => [formatMoney(v), 'Revenue']} />
                  <Line type="monotone" dataKey="revenue" stroke="#0d9488" strokeWidth={3} dot={{ fill: '#0d9488', strokeWidth: 2, r: 4 }} activeDot={{ r: 6 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
              <div className="flex items-center gap-2 mb-4">
                <BarChart3 className="w-5 h-5 text-teal-600" />
                <h2 className="text-lg font-bold text-gray-900">Monthly Collection</h2>
              </div>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={monthlyTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0fdfa" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `FRW ${(v / 1000).toFixed(0)}k`} />
                  <Tooltip formatter={(v) => [formatMoney(v), 'Collected']} />
                  <Bar dataKey="revenue" radius={[6, 6, 0, 0]}>
                    {monthlyTrend.map((e, i) => (
                      <Cell key={i} fill={e.month === thisMonth ? '#0d9488' : '#5eead4'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
            <div className="flex items-center gap-2 mb-4">
              <BarChart3 className="w-5 h-5 text-teal-600" />
              <h2 className="text-lg font-bold text-gray-900">Revenue Distribution</h2>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-center">
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie data={monthlyTrend} cx="50%" cy="50%" innerRadius={60} outerRadius={100} paddingAngle={2} dataKey="revenue" nameKey="month">
                    {monthlyTrend.map((e, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v) => [formatMoney(v), 'Revenue']} />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-2 max-h-[280px] overflow-y-auto">
                {monthlyTrend.map((m, i) => (
                  <div key={m.month} className="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-50">
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }} />
                    <span className="text-sm text-gray-600 flex-1">{m.month}</span>
                    <span className="text-sm font-medium text-gray-900">{formatMoney(m.revenue)}</span>
                    <span className="text-xs text-gray-400">{m.transactions} txns</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      <div className="flex gap-4 flex-wrap">
        <div className="relative flex-1 max-w-xs">
          <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input type="month" value={monthFilter} onChange={e => { setMonthFilter(e.target.value); setPage(1); }}
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-400" />
        </div>
        <select value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setPage(1); }}
          className="px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-400">
          <option value="">All Statuses</option>
          <option value="VERIFIED">Verified</option>
          <option value="PENDING">Pending</option>
          <option value="FAILED">Failed</option>
        </select>
        {(monthFilter || statusFilter) && (
          <button onClick={() => { setMonthFilter(''); setStatusFilter(''); setPage(1); }}
            className="px-4 py-2.5 text-sm text-gray-500 hover:text-gray-700 bg-gray-50 rounded-xl hover:bg-gray-100">
            Clear
          </button>
        )}
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="text-left px-6 py-4 text-xs font-semibold text-gray-500 uppercase">Customer</th>
                <th className="text-left px-6 py-4 text-xs font-semibold text-gray-500 uppercase">Transaction ID</th>
                <th className="text-left px-6 py-4 text-xs font-semibold text-gray-500 uppercase">Month</th>
                <th className="text-right px-6 py-4 text-xs font-semibold text-gray-500 uppercase">Liters</th>
                <th className="text-right px-6 py-4 text-xs font-semibold text-gray-500 uppercase">Amount Paid</th>
                <th className="text-center px-6 py-4 text-xs font-semibold text-gray-500 uppercase">Status</th>
                <th className="text-right px-6 py-4 text-xs font-semibold text-gray-500 uppercase">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {loading ? (
                <tr><td colSpan="7" className="text-center py-12 text-gray-500">Loading...</td></tr>
                ) : payments.length === 0 ? (
                <tr><td colSpan="7" className="text-center py-12 text-gray-500">No payments found</td></tr>
              ) : payments.map((p) => (
                <tr key={p.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4">
                    <p className="text-sm font-medium text-gray-900">{p.customerName}</p>
                    <p className="text-xs text-gray-500">{p.customerId}</p>
                  </td>
                  <td className="px-6 py-4 text-sm font-mono text-gray-600">{p.transactionId}</td>
                  <td className="px-6 py-4 text-sm text-gray-600">{p.month}</td>
                  <td className="px-6 py-4 text-sm text-right text-gray-900">{(p.totalLiters / 1000).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kL</td>
                  <td className="px-6 py-4 text-sm text-right font-medium text-teal-600">FRW {p.amountPaid.toLocaleString()}</td>
                  <td className="px-6 py-4 text-center">
                    <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-semibold ${
                      p.status === 'VERIFIED' ? 'bg-green-100 text-green-700' :
                      p.status === 'PENDING' ? 'bg-yellow-100 text-yellow-700' :
                      p.status === 'FAILED' ? 'bg-red-100 text-red-700' :
                      'bg-gray-100 text-gray-600'
                    }`}>
                      {p.status || 'UNKNOWN'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-sm text-right text-gray-500">{new Date(p.paidAt).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between px-6 py-4 border-t border-gray-100">
            <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
              className="px-4 py-2 text-sm font-medium text-gray-600 bg-gray-50 rounded-xl hover:bg-gray-100 disabled:opacity-50">Previous</button>
            <span className="text-sm text-gray-500">Page {page} of {totalPages}</span>
            <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}
              className="px-4 py-2 text-sm font-medium text-gray-600 bg-gray-50 rounded-xl hover:bg-gray-100 disabled:opacity-50">Next</button>
          </div>
        )}
      </div>
    </div>
  );
}
