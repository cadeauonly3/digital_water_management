import { useState, useEffect } from 'react';
import { Save, DollarSign, Globe, IndianRupee, Droplets, RefreshCw } from 'lucide-react';
import api from '../api/client';
import { StatCard } from '../components/StatCard';

export function Settings() {
  const [pricePerLiter, setPricePerLiter] = useState('');
  const [settings, setSettings] = useState({});
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  useEffect(() => {
    Promise.all([
      api.get('/settings'),
      api.get('/settings/summary'),
    ])
      .then(([settingsRes, summaryRes]) => {
        setSettings(settingsRes.data);
        setSummary(summaryRes.data);
        setPricePerLiter(settingsRes.data.pricePerLiter || '2.50');
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handleSavePrice = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage({ type: '', text: '' });
    try {
      await api.put('/settings/price', { pricePerLiter: parseFloat(pricePerLiter) });
      setMessage({ type: 'success', text: 'Price updated successfully. All users updated.' });
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to update price' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-teal-500"></div></div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">System Settings</h1>
        <p className="text-gray-500 mt-1">Configure pricing and system-wide settings</p>
      </div>

      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard title="Current Price per Liter" value={summary.pricePerLiter} icon={Droplets} color="teal" prefix="FRW " />
          <StatCard title="Total Revenue (All Time)" value={summary.totalRevenue} icon={IndianRupee} color="purple" prefix="FRW " />
          <StatCard title="This Month Revenue" value={summary.currentMonthRevenue} icon={IndianRupee} color="blue" prefix="FRW " />
        </div>
      )}

      {message.text && (
        <div className={`p-4 rounded-xl text-sm font-medium ${
          message.type === 'success' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'
        }`}>
          {message.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 bg-gradient-to-br from-teal-500 to-emerald-600 rounded-xl flex items-center justify-center">
              <DollarSign className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Water Pricing</h2>
              <p className="text-sm text-gray-500">Set the price per liter for the entire country</p>
            </div>
          </div>

          <form onSubmit={handleSavePrice} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Price per Liter (FRW)</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-medium">FRW</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={pricePerLiter}
                  onChange={(e) => setPricePerLiter(e.target.value)}
                  className="w-full pl-16 pr-4 py-3 border border-gray-200 rounded-xl text-lg font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-400"
                  required
                />
              </div>
              <p className="text-xs text-gray-400 mt-2">
                This will update the price for ALL customers in the system. Current price: FRW {settings.pricePerLiter || '2.50'} per liter
              </p>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-teal-500 to-emerald-600 text-white font-medium rounded-xl hover:from-teal-600 hover:to-emerald-700 transition-all disabled:opacity-50"
            >
              <Save className="w-5 h-5" />
              {saving ? 'Updating...' : 'Update Price'}
            </button>
          </form>
        </div>

          <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center">
                <RefreshCw className="w-5 h-5 text-white" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-gray-900">System Pricing</h2>
                <p className="text-sm text-gray-500">Current pricing configuration</p>
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between p-3 bg-gray-50 rounded-xl">
                <span className="text-sm font-medium text-gray-700">Price per Liter</span>
                <span className="text-sm font-bold text-teal-600">FRW {settings.pricePerLiter || '2.50'}</span>
              </div>
              <div className="flex items-center justify-between p-3 bg-gray-50 rounded-xl">
                <span className="text-sm font-medium text-gray-700">Price per Jerrycan ({settings.litersPerJerrycan || 20} L)</span>
                <span className="text-sm font-bold text-teal-600">FRW {settings.pricePerJerrycan || '50.00'}</span>
              </div>
              <div className="flex items-center justify-between p-3 bg-gray-50 rounded-xl">
                <span className="text-sm font-medium text-gray-700">Jerrycan Size</span>
                <span className="text-sm font-bold text-teal-600">{settings.litersPerJerrycan || 20} L</span>
              </div>
              <div className="mt-4 pt-4 border-t border-gray-100">
                <p className="text-xs text-gray-400">
                  Prices are synced to all users and devices when updated.
                </p>
              </div>
            </div>
          </div>
      </div>
    </div>
  );
}
