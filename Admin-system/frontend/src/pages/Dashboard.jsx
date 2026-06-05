import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  BarChart3,
  CreditCard,
  Droplets,
  Gauge,
  MapPin,
  RefreshCw,
  Smartphone,
  TrendingUp,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import api from '../api/client';

const emptyStats = {
  totalCustomers: 0,
  totalDevices: 0,
  adminRegisteredDevices: 0,
  onlineDevices: 0,
  linkedDevices: 0,
  unpaidCustomers: 0,
  totalPayments: 0,
  todayUsage: 0,
  monthUsage: 0,
  annualUsage: 0,
  annualRevenue: 0,
  provinceUsage: [],
  districtUsage: [],
  lowestDistrictUsage: [],
  highLowUsage: [],
  dailyUsage: [],
};

const numberFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

function formatNumber(value) {
  return numberFormat.format(Number(value) || 0);
}

function formatKl(liters) {
  return `${formatNumber((Number(liters) || 0) / 1000)} kL`;
}

function formatMoney(value) {
  return `FRW ${formatNumber(value)}`;
}

function percent(value, total) {
  if (!total) return 0;
  return Math.round((value / total) * 100);
}

export default function Dashboard() {
  const [stats, setStats] = useState(emptyStats);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadStats = async () => {
    setLoading(true);
    setError('');

    try {
      const res = await api.get('/dashboard/stats');
      setStats({ ...emptyStats, ...res.data });
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load dashboard overview.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStats();
  }, []);

  const overview = useMemo(() => {
    const availableTaps = Math.max((stats.totalDevices || 0) - (stats.linkedDevices || 0), 0);
    const offlineDevices = Math.max((stats.totalDevices || 0) - (stats.onlineDevices || 0), 0);
    const paidCustomers = Math.max((stats.totalCustomers || 0) - (stats.unpaidCustomers || 0), 0);

    return {
      availableTaps,
      offlineDevices,
      paidCustomers,
      onlineRate: percent(stats.onlineDevices, stats.totalDevices),
      linkedRate: percent(stats.linkedDevices, stats.totalDevices),
      unpaidRate: percent(stats.unpaidCustomers, stats.totalCustomers),
    };
  }, [stats]);

  const dailyUsage = (stats.dailyUsage || []).map((item) => ({
    day: String(item.day || '').replace('day', ''),
    total: Number(item.total) || 0,
    kiloliters: (Number(item.total) || 0) / 1000,
  }));

  const topDistricts = (stats.districtUsage || []).slice(0, 6);
  const lowestDistricts = (stats.lowestDistrictUsage || []).slice(0, 5);
  const topUsers = (stats.highLowUsage || []).slice(0, 5);

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-teal-50 px-4 py-1.5 text-sm font-medium text-teal-700">
              <Gauge className="w-4 h-4" />
              System overview
            </div>
            <h1 className="mt-4 text-2xl sm:text-3xl font-bold text-slate-950">Water Management Dashboard</h1>
            <p className="mt-1 text-sm text-slate-500">
              Live coverage for customers, taps, unpaid accounts, usage, and revenue across the system.
            </p>
          </div>

          <button
            onClick={loadStats}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <HeroMetric label="Customers" value={formatNumber(stats.totalCustomers)} icon={Users} />
          <HeroMetric label="Total taps" value={formatNumber(stats.totalDevices)} icon={Smartphone} />
          <HeroMetric label="Monthly usage" value={formatKl(stats.monthUsage)} icon={Droplets} />
          <HeroMetric label="Annual revenue" value={formatMoney(stats.annualRevenue)} icon={CreditCard} />
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm font-medium text-red-700">
          {error}
        </div>
      )}

      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <InsightCard title="Unpaid Customers" value={formatNumber(stats.unpaidCustomers)} detail={`${overview.unpaidRate}% of customer accounts`} icon={AlertTriangle} tone="amber" />
        <InsightCard title="Available Taps" value={formatNumber(overview.availableTaps)} detail={`${overview.linkedRate}% currently assigned`} icon={WifiOff} tone="cyan" />
        <InsightCard title="Online Taps" value={formatNumber(stats.onlineDevices)} detail={`${overview.onlineRate}% device uptime`} icon={Wifi} tone="emerald" />
        <InsightCard title="Paid Customers" value={formatNumber(overview.paidCustomers)} detail={`${formatMoney(stats.totalPayments)} verified`} icon={CreditCard} tone="blue" />
      </section>

      {/* Distribution Donuts */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <DonutCard
          title="Customer Payment Status"
          data={[
            { name: 'Paid', value: overview.paidCustomers, color: '#10b981' },
            { name: 'Unpaid', value: stats.unpaidCustomers, color: '#f59e0b' },
          ]}
          total={stats.totalCustomers}
        />
        <DonutCard
          title="Device Connectivity"
          data={[
            { name: 'Online', value: stats.onlineDevices, color: '#10b981' },
            { name: 'Offline', value: overview.offlineDevices, color: '#94a3b8' },
          ]}
          total={stats.totalDevices}
        />
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-lg font-bold text-slate-950">Daily Usage This Month</h2>
              <p className="text-sm text-slate-500">Liters consumed per recorded day</p>
            </div>
            <div className="rounded-xl bg-teal-50 px-4 py-2 text-sm font-bold text-teal-700">
              Today {formatKl(stats.todayUsage)}
            </div>
          </div>

          <div className="h-72">
            {loading ? (
              <LoadingBlock />
            ) : dailyUsage.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailyUsage}>
                  <defs>
                    <linearGradient id="usageFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0d9488" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#0d9488" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="day" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(value) => [formatKl(value), 'Usage']} />
                  <Area type="monotone" dataKey="total" stroke="#0d9488" strokeWidth={3} fill="url(#usageFill)" />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState text="No daily usage has been recorded for this month yet." />
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold text-slate-950">Tap Availability</h2>
          <p className="text-sm text-slate-500">Assignment and connectivity balance</p>

          <div className="mt-6 space-y-5">
            <ProgressRow label="Assigned taps" value={stats.linkedDevices} total={stats.totalDevices} color="bg-teal-500" />
            <ProgressRow label="Available taps" value={overview.availableTaps} total={stats.totalDevices} color="bg-cyan-500" />
            <ProgressRow label="Online taps" value={stats.onlineDevices} total={stats.totalDevices} color="bg-emerald-500" />
            <ProgressRow label="Offline taps" value={overview.offlineDevices} total={stats.totalDevices} color="bg-slate-400" />
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 mb-5">
            <BarChart3 className="w-5 h-5 text-teal-600" />
            <h2 className="text-lg font-bold text-slate-950">Top District Usage</h2>
          </div>
          <div className="h-72">
            {loading ? (
              <LoadingBlock />
            ) : topDistricts.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topDistricts}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(value) => [formatKl(value), 'Usage']} />
                  <Bar dataKey="totalLiters" fill="#0d9488" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState text="No district usage data available yet." />
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 mb-5">
            <TrendingUp className="w-5 h-5 text-teal-600" />
            <h2 className="text-lg font-bold text-slate-950">Highest Users</h2>
          </div>
          <div className="space-y-3">
            {topUsers.length > 0 ? topUsers.map((user, index) => (
              <RankRow key={user.customerId || user.name || index} index={index + 1} title={user.name || 'Unknown customer'} subtitle={user.location || user.customerId || 'No location'} value={formatKl(user.total)} />
            )) : <EmptyState text="No customer usage ranking available." />}
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ListPanel title="Province Overview" icon={MapPin} items={(stats.provinceUsage || []).slice(0, 6)} direction="up" />
        <ListPanel title="Lowest Active Districts" icon={ArrowDownRight} items={lowestDistricts} direction="down" />
      </section>
    </div>
  );
}

function DonutCard({ title, data, total }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-2 mb-4">
        <BarChart3 className="w-5 h-5 text-teal-600" />
        <h2 className="text-lg font-bold text-slate-950">{title}</h2>
        <span className="ml-auto text-sm text-slate-500">{formatNumber(total)} total</span>
      </div>
      <div className="flex items-center gap-6">
        <ResponsiveContainer width={160} height={160}>
          <PieChart>
            <Pie data={data} cx="50%" cy="50%" innerRadius={40} outerRadius={70} paddingAngle={4} dataKey="value">
              {data.map((e, i) => <Cell key={i} fill={e.color} />)}
            </Pie>
            <Tooltip />
          </PieChart>
        </ResponsiveContainer>
        <div className="space-y-3">
          {data.map((d, i) => (
            <div key={i} className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full" style={{ backgroundColor: d.color }} />
              <span className="text-sm text-slate-600">{d.name}</span>
              <span className="ml-auto text-sm font-bold text-slate-950">{formatNumber(d.value)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function HeroMetric({ label, value, icon: Icon }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold uppercase text-slate-500">{label}</p>
        <Icon className="w-5 h-5 text-slate-400" />
      </div>
      <p className="mt-2 text-xl sm:text-2xl font-bold text-slate-950 break-words">{value}</p>
    </div>
  );
}

function InsightCard({ title, value, detail, icon: Icon, tone }) {
  const tones = {
    amber: 'bg-amber-50 text-amber-700 border-amber-100',
    blue: 'bg-blue-50 text-blue-700 border-blue-100',
    cyan: 'bg-cyan-50 text-cyan-700 border-cyan-100',
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-100',
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-slate-500">{title}</p>
          <p className="mt-2 text-3xl font-bold text-slate-950">{value}</p>
        </div>
        <div className={`w-11 h-11 rounded-xl border flex items-center justify-center ${tones[tone]}`}>
          <Icon className="w-5 h-5" />
        </div>
      </div>
      <p className="mt-3 text-sm text-slate-500">{detail}</p>
    </div>
  );
}

function ProgressRow({ label, value, total, color }) {
  const width = percent(value, total);

  return (
    <div>
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="font-semibold text-slate-700">{label}</span>
        <span className="text-slate-500">{formatNumber(value)} / {formatNumber(total)}</span>
      </div>
      <div className="mt-2 h-2.5 rounded-full bg-slate-100 overflow-hidden">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}

function RankRow({ index, title, subtitle, value }) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-4 py-3">
      <div className="w-8 h-8 rounded-lg bg-teal-100 text-teal-700 flex items-center justify-center text-sm font-bold">
        {index}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-slate-900">{title}</p>
        <p className="truncate text-xs text-slate-500">{subtitle}</p>
      </div>
      <p className="text-sm font-bold text-slate-950">{value}</p>
    </div>
  );
}

function ListPanel({ title, icon: Icon, items, direction }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-2 mb-5">
        <Icon className="w-5 h-5 text-teal-600" />
        <h2 className="text-lg font-bold text-slate-950">{title}</h2>
      </div>
      <div className="space-y-3">
        {items.length > 0 ? items.map((item, index) => (
          <RankRow
            key={item.id || item.name || index}
            index={index + 1}
            title={item.name || 'Unknown area'}
            subtitle={item.provinceName || (direction === 'up' ? 'Province' : 'District')}
            value={formatKl(item.totalLiters)}
          />
        )) : <EmptyState text="No area data available yet." />}
      </div>
    </div>
  );
}

function LoadingBlock() {
  return (
    <div className="h-full rounded-xl bg-slate-50 flex items-center justify-center">
      <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-teal-500" />
    </div>
  );
}

function EmptyState({ text }) {
  return (
    <div className="rounded-xl bg-slate-50 px-5 py-8 text-center text-sm text-slate-500">
      {text}
    </div>
  );
}
