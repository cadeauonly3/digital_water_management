import { useState, useEffect } from 'react';
import { MapPin, ChevronRight, ChevronDown, Droplets, Users, BarChart3, Globe } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import api, { publicApi } from '../api/client';

export function Districts() {
  const [tree, setTree] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedProvince, setExpandedProvince] = useState(null);
  const [selectedDistrict, setSelectedDistrict] = useState(null);
  const [districtReport, setDistrictReport] = useState(null);
  const [provinceReport, setProvinceReport] = useState(null);

  useEffect(() => {
    publicApi.get('/districts/tree')
      .then(res => setTree(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const loadProvinceReport = async (id) => {
    try {
      const res = await publicApi.get(`/districts/provinces/${id}/report`);
      setProvinceReport(res.data);
      setDistrictReport(null);
    } catch (err) { console.error(err); }
  };

  const loadDistrictReport = async (id) => {
    try {
      const res = await publicApi.get(`/districts/districts/${id}/report`);
      setDistrictReport(res.data);
      setProvinceReport(null);
    } catch (err) { console.error(err); }
  };

  if (loading) {
    return <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-teal-500"></div></div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Rwanda Administrative Locations</h1>
        <p className="text-gray-500 mt-1">Explore water usage by province, district, and sector</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-gray-100 p-4 max-h-[70vh] overflow-y-auto">
          <h3 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
            <Globe className="w-5 h-5 text-teal-500" /> Hierarchy
          </h3>
          {tree.map(p => (
            <div key={p.id} className="mb-2">
              <button
                onClick={() => {
                  setExpandedProvince(expandedProvince === p.id ? null : p.id);
                  loadProvinceReport(p.id);
                }}
                className={`w-full flex items-center gap-2 p-3 rounded-xl text-sm font-medium transition-all ${
                  expandedProvince === p.id ? 'bg-teal-50 text-teal-700' : 'hover:bg-gray-50 text-gray-700'
                }`}
              >
                {expandedProvince === p.id ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                <MapPin className="w-4 h-4" />
                {p.name} Province
                <span className="ml-auto text-xs text-gray-400">{p.districts.length} districts</span>
              </button>

              {expandedProvince === p.id && (
                <div className="ml-6 mt-1 space-y-1">
                  {p.districts.map(d => (
                    <button
                      key={d.id}
                      onClick={() => { setSelectedDistrict(d.id); loadDistrictReport(d.id); }}
                      className={`w-full flex items-center gap-2 p-2.5 rounded-lg text-xs transition-all ${
                        selectedDistrict === d.id ? 'bg-teal-50 text-teal-700 font-medium' : 'hover:bg-gray-50 text-gray-600'
                      }`}
                    >
                      <MapPin className="w-3 h-3" />
                      {d.name}
                      <span className="ml-auto text-gray-400">{d.sectorCount} sectors</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="lg:col-span-3 space-y-4">
          {provinceReport && !districtReport && (
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
              <h2 className="text-lg font-bold text-gray-900 mb-1">{provinceReport.province.name} Province</h2>
              <p className="text-sm text-gray-500 mb-4">Monthly usage: {provinceReport.currentMonth.totalUsage.toLocaleString()} L</p>

              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={provinceReport.districtBreakdown}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0fdfa" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip formatter={(v) => [`${v.toLocaleString()} L`]} />
                  <Bar dataKey="totalLiters" fill="#0d9488" radius={[4,4,0,0]} />
                </BarChart>
              </ResponsiveContainer>

              {provinceReport.annualTrend && (
                <div className="mt-6">
                  <h4 className="font-semibold text-gray-900 mb-3">Annual Trend</h4>
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart data={provinceReport.annualTrend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0fdfa" />
                      <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip formatter={(v) => [`${v.toLocaleString()} L`]} />
                      <Bar dataKey="total" fill="#14b8a6" radius={[4,4,0,0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          )}

          {districtReport && (
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
              <h2 className="text-lg font-bold text-gray-900 mb-1">{districtReport.district.name} District</h2>
              <p className="text-sm text-gray-500 mb-1">{districtReport.district.provinceName} Province</p>
              <p className="text-sm text-teal-600 font-medium mb-4">Monthly usage: {districtReport.currentMonth.totalUsage.toLocaleString()} L</p>

              <h4 className="font-semibold text-gray-900 mb-3">Sector Breakdown</h4>
              <div className="space-y-2 max-h-[400px] overflow-y-auto">
                {districtReport.sectorBreakdown.map(s => (
                  <div key={s.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-xl">
                    <div className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-teal-500" />
                      <span className="text-sm font-medium text-gray-900">{s.name}</span>
                    </div>
                    <div className="flex items-center gap-4 text-sm">
                      <span className="text-gray-500 flex items-center gap-1"><Users className="w-3 h-3" />{s.customerCount}</span>
                      <span className="font-bold text-teal-600">{s.totalLiters.toLocaleString()} L</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!provinceReport && !districtReport && (
            <div className="bg-white rounded-2xl p-8 shadow-sm border border-gray-100 text-center">
              <MapPin className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-500">Select a province or district to view its report</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
