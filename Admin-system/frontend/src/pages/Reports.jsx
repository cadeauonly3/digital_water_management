import { useState, useEffect } from 'react';
import { Calendar, TrendingUp, MapPin, Droplets, IndianRupee, Users, Filter } from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  AreaChart, Area, PieChart, Pie, Cell
} from 'recharts';
import { publicApi } from '../api/client';
import { StatCard } from '../components/StatCard';

const COLORS = ['#0d9488', '#14b8a6', '#5eead4', '#2dd4bf', '#99f6e4', '#ccfbf1', '#115e59', '#134e4a'];

export function Reports() {
  const [activeTab, setActiveTab] = useState('daily');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [month, setMonth] = useState(() => {
    const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [year, setYear] = useState(new Date().getFullYear().toString());

  const [provinces, setProvinces] = useState([]);
  const [districts, setDistricts] = useState([]);
  const [sectors, setSectors] = useState([]);
  const [selectedProvince, setSelectedProvince] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState('');
  const [selectedSector, setSelectedSector] = useState('');

  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    publicApi.get('/districts/provinces').then(res => setProvinces(res.data)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!selectedProvince) { setDistricts([]); setSelectedDistrict(''); return; }
    publicApi.get('/districts/districts', { params: { provinceId: selectedProvince } })
      .then(res => setDistricts(res.data)).catch(() => {});
  }, [selectedProvince]);

  useEffect(() => {
    if (!selectedDistrict) { setSectors([]); setSelectedSector(''); return; }
    publicApi.get('/districts/sectors', { params: { districtId: selectedDistrict } })
      .then(res => setSectors(res.data)).catch(() => {});
  }, [selectedDistrict]);

  const fetchReport = async () => {
    setLoading(true);
    try {
      const params = {};
      if (activeTab === 'daily') params.date = date;
      if (activeTab === 'monthly') params.month = month;
      if (activeTab === 'annual') params.year = year;
      if (selectedSector) params.sectorId = selectedSector;
      else if (selectedDistrict) params.districtId = selectedDistrict;
      else if (selectedProvince) params.provinceId = selectedProvince;

      const res = await publicApi.get(`/reports/${activeTab}`, { params });
      setReportData(res.data);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchReport(); }, [activeTab, date, month, year, selectedProvince, selectedDistrict, selectedSector]);

  const tabs = [
    { id: 'daily', label: 'Daily', icon: Calendar },
    { id: 'monthly', label: 'Monthly', icon: Calendar },
    { id: 'annual', label: 'Annual', icon: TrendingUp },
  ];

  const locationLabel = reportData?.level === 'country' ? 'Country-wide'
    : reportData?.level === 'province' ? 'Province'
    : reportData?.level === 'district' ? 'District'
    : reportData?.level === 'sector' ? 'Sector' : '';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Water Usage Reports</h1>
        <p className="text-gray-500 mt-1">Filter by province, district, or sector for granular insights</p>
      </div>

      <div className="bg-white rounded-2xl p-1.5 shadow-sm border border-gray-100 inline-flex">
        {tabs.map(tab => (
          <button key={tab.id} onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium transition-all ${
              activeTab === tab.id ? 'bg-teal-500 text-white shadow-sm' : 'text-gray-600 hover:text-gray-900'
            }`}>
            <tab.icon className="w-4 h-4" /> {tab.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-3 items-end">
        {activeTab === 'daily' && (
          <input type="date" value={date} onChange={e => setDate(e.target.value)}
            className="px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-400" />
        )}
        {activeTab === 'monthly' && (
          <input type="month" value={month} onChange={e => setMonth(e.target.value)}
            className="px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-400" />
        )}
        {activeTab === 'annual' && (
          <input type="number" value={year} onChange={e => setYear(e.target.value)} min="2020" max="2030"
            className="px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-400 w-32" />
        )}

        <div className="flex items-center gap-2 text-sm text-gray-500">
          <Filter className="w-4 h-4" /> Filter:
        </div>
        <select value={selectedProvince} onChange={e => { setSelectedProvince(e.target.value); setSelectedDistrict(''); setSelectedSector(''); }}
          className="px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-400">
          <option value="">All Provinces</option>
          {provinces.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select value={selectedDistrict} onChange={e => { setSelectedDistrict(e.target.value); setSelectedSector(''); }} disabled={!selectedProvince}
          className="px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-400 disabled:opacity-50">
          <option value="">All Districts</option>
          {districts.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <select value={selectedSector} onChange={e => setSelectedSector(e.target.value)} disabled={!selectedDistrict}
          className="px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-400 disabled:opacity-50">
          <option value="">All Sectors</option>
          {sectors.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-teal-500"></div></div>
      ) : reportData ? (
        <div className="space-y-6">
          <div className="flex items-center gap-2 text-sm text-teal-600 bg-teal-50 px-4 py-2 rounded-xl">
            <MapPin className="w-4 h-4" /> Showing data for: <strong>{locationLabel}</strong>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard title="Total Usage" value={reportData.totalUsage / 1000} icon={Droplets} color="teal" suffix=" kL" />
            <StatCard title="Active Customers" value={reportData.activeCustomers || reportData.totalCustomers} icon={Users} color="blue" />
            {reportData.totalRevenue !== undefined && (
              <StatCard title="Total Revenue" value={reportData.totalRevenue || 0} icon={IndianRupee} color="purple" prefix="FRW " />
            )}
            {reportData.highestUser && (
              <StatCard title="Top User" value={reportData.highestUser.liters / 1000} icon={TrendingUp} color="orange" suffix=" kL" />
            )}
          </div>

          {reportData.breakdown && reportData.breakdown.length > 0 && (
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">
                {locationLabel} Breakdown
              </h3>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <ResponsiveContainer width="100%" height={280}>
                  <PieChart>
                    <Pie data={reportData.breakdown} cx="50%" cy="50%" innerRadius={50} outerRadius={90}
                      paddingAngle={2} dataKey="totalLiters" nameKey="name">
                      {reportData.breakdown.map((e, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v) => [`${(v / 1000).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kL`]} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="space-y-2 max-h-[280px] overflow-y-auto">
                  {reportData.breakdown.map((b, i) => (
                    <div key={b.id} className="flex items-center gap-2 p-2">
                      <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                      <span className="text-sm text-gray-600 flex-1">{b.name}</span>
                      <span className="text-sm font-bold text-gray-900">{(b.totalLiters / 1000).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kL</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {reportData.dailyBreakdown && (
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Daily Trend</h3>
              <ResponsiveContainer width="100%" height={280}>
                <AreaChart data={reportData.dailyBreakdown}>
                  <defs><linearGradient id="rdg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0d9488" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#0d9488" stopOpacity={0} />
                  </linearGradient></defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0fdfa" />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v) => [`${(v / 1000).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kL`]} />
                  <Area type="monotone" dataKey="total" stroke="#0d9488" fill="url(#rdg)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}

          {reportData.monthlyBreakdown && (
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Monthly Trend</h3>
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={reportData.monthlyBreakdown}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0fdfa" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v) => [`${(v / 1000).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kL`]} />
                  <Bar dataKey="total" fill="#0d9488" radius={[4,4,0,0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {reportData.users && reportData.users.filter(u => u.liters > 0).length > 0 && (
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
              <div className="p-6 pb-2">
                <h3 className="text-lg font-semibold text-gray-900">Customer Details</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="bg-gray-50 border-y border-gray-100">
                      <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase">Customer</th>
                      <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase">Location</th>
                      <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase">Province</th>
                      <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase">District</th>
                      <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase">Sector</th>
                      <th className="text-right px-6 py-3 text-xs font-semibold text-gray-500 uppercase">Usage (kL)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {reportData.users.filter(u => u.liters > 0).map(u => (
                      <tr key={u.customerId} className="hover:bg-gray-50">
                        <td className="px-6 py-3 text-sm font-medium text-gray-900">{u.name}</td>
                        <td className="px-6 py-3 text-sm text-gray-600">{u.location || '-'}</td>
                        <td className="px-6 py-3 text-sm text-gray-600">{u.province || '-'}</td>
                        <td className="px-6 py-3 text-sm text-gray-600">{u.district || '-'}</td>
                        <td className="px-6 py-3 text-sm text-gray-600">{u.sector || '-'}</td>
                        <td className="px-6 py-3 text-sm font-bold text-right text-gray-900">{(u.liters / 1000).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kL</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
