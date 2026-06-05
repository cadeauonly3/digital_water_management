import { useState, useEffect } from 'react';
import { Droplets, Calendar, TrendingUp, MapPin, Activity, BarChart3, Globe, Users, IndianRupee } from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, AreaChart, Area
} from 'recharts';
import { publicApi } from '../api/client';
import { StatCard } from '../components/StatCard';

const COLORS = ['#0d9488', '#14b8a6', '#5eead4', '#2dd4bf', '#99f6e4', '#ccfbf1', '#115e59', '#134e4a'];

export function PublicReports() {
  const [activeTab, setActiveTab] = useState('daily');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [year, setYear] = useState(new Date().getFullYear().toString());
  const [reportData, setReportData] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    publicApi.get('/dashboard/stats')
      .then(res => setDashboard(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const fetchReport = async () => {
    setLoading(true);
    try {
      const params = {};
      if (activeTab === 'daily') params.date = date;
      if (activeTab === 'monthly') params.month = month;
      if (activeTab === 'annual') params.year = year;

      const res = await publicApi.get(`/reports/${activeTab}`, { params });
      setReportData(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchReport(); }, [activeTab, date, month, year]);

  const tabs = [
    { id: 'daily', label: 'Daily', icon: Calendar },
    { id: 'monthly', label: 'Monthly', icon: Calendar },
    { id: 'annual', label: 'Annual', icon: TrendingUp },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-gradient-to-r from-teal-900 via-teal-800 to-emerald-900 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 bg-white/10 backdrop-blur rounded-xl flex items-center justify-center">
              <Droplets className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold">National Water Usage Reports</h1>
              <p className="text-teal-200 text-sm">Water Management Organization • Public Portal</p>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {dashboard && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard title="Total Customers" value={dashboard.totalCustomers} icon={Users} color="teal" />
            <StatCard title="Active Taps" value={dashboard.linkedDevices} icon={Activity} color="blue" />
            <StatCard title="Monthly Usage" value={dashboard.monthUsage / 1000} icon={Droplets} color="cyan" suffix=" kL" />
            <StatCard title="Total Revenue" value={dashboard.totalPayments} icon={IndianRupee} color="purple" prefix="FRW " />
          </div>
        )}

        {dashboard?.districtUsage && (
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
            <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <MapPin className="w-5 h-5 text-teal-500" />
              Usage by District (This Month)
            </h3>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie data={dashboard.districtUsage} cx="50%" cy="50%" innerRadius={60} outerRadius={100} paddingAngle={3}
                    dataKey="totalLiters" nameKey="name">
                    {dashboard.districtUsage.map((entry, i) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => [`${(v / 1000).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kL`]} />
                </PieChart>
              </ResponsiveContainer>
              <div className="grid grid-cols-2 gap-3 content-center">
                {dashboard.districtUsage.slice(0, 8).map((d, i) => (
                  <div key={d.id} className="flex items-center gap-2 p-2">
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                    <span className="text-sm text-gray-600 flex-1">{d.name}</span>
                    <span className="text-sm font-bold text-gray-900">{(d.totalLiters / 1000).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kL</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 mb-6">
            <h3 className="text-lg font-semibold text-gray-900">Detailed Reports</h3>
            <div className="flex gap-2">
              {tabs.map((tab) => (
                <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-1 px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                    activeTab === tab.id ? 'bg-teal-500 text-white shadow-sm' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}>
                  <tab.icon className="w-4 h-4" />
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-4 mb-6">
            {activeTab === 'daily' && (
              <input type="date" value={date} onChange={e => setDate(e.target.value)}
                className="px-4 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-400" />
            )}
            {activeTab === 'monthly' && (
              <input type="month" value={month} onChange={e => setMonth(e.target.value)}
                className="px-4 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-400" />
            )}
            {activeTab === 'annual' && (
              <input type="number" value={year} onChange={e => setYear(e.target.value)} min="2020" max="2030"
                className="px-4 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-400 w-32" />
            )}
          </div>

          {loading ? (
            <div className="flex justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-teal-500"></div>
            </div>
          ) : reportData ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard title="Total Usage" value={reportData.totalUsage / 1000} icon={Droplets} suffix=" kL" />
                <StatCard title="Active Customers" value={reportData.activeCustomers || reportData.totalCustomers} icon={Users} />
                {reportData.totalRevenue !== undefined && (
                  <StatCard title="Revenue" value={reportData.totalRevenue} icon={IndianRupee} prefix="FRW " />
                )}
                {reportData.highestUser && (
                  <StatCard title="Top User" value={reportData.highestUser.liters / 1000} icon={TrendingUp} suffix=" kL" />
                )}
              </div>

              {reportData.dailyBreakdown && (
                <div>
                  <h4 className="font-semibold text-gray-900 mb-3">Daily Trend</h4>
                  <ResponsiveContainer width="100%" height={250}>
                    <AreaChart data={reportData.dailyBreakdown}>
                      <defs><linearGradient id="pubDaily" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0d9488" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#0d9488" stopOpacity={0} />
                      </linearGradient></defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0fdfa" />
                      <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(v) => [`${(v / 1000).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kL`]} />
                      <Area type="monotone" dataKey="total" stroke="#0d9488" fill="url(#pubDaily)" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}

              {reportData.monthlyBreakdown && (
                <div>
                  <h4 className="font-semibold text-gray-900 mb-3">Monthly Trend</h4>
                  <ResponsiveContainer width="100%" height={250}>
                    <BarChart data={reportData.monthlyBreakdown}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0fdfa" />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(v) => [`${(v / 1000).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kL`]} />
                      <Bar dataKey="total" fill="#0d9488" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}

              {reportData.districtBreakdown && (
                <div>
                  <h4 className="font-semibold text-gray-900 mb-3">District Breakdown</h4>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                    {reportData.districtBreakdown.map(d => (
                      <div key={d.id} className="p-3 bg-gray-50 rounded-xl">
                        <p className="text-sm font-medium text-gray-700">{d.name}</p>
                        <p className="text-lg font-bold text-teal-600">{(d.totalLiters / 1000).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kL</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="text-center text-xs text-gray-400 pt-4 border-t border-gray-100">
                Water Management Organization • National Administration • Data is updated in real-time
              </div>
            </div>
          ) : null}
        </div>
      </main>
    </div>
  );
}
