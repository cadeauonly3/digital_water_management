import { useState, useEffect, useMemo } from 'react';
import { Search, Plus, Smartphone, CheckCircle, XCircle, Wifi, WifiOff, Trash2, Edit3, Save, X, Lock, LockOpen, UserPlus, UserMinus, Users, BarChart3 } from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import api from '../api/client';

const STATUS_COLORS = {
  online: '#10b981',
  offline: '#94a3b8',
  assigned: '#0d9488',
  unassigned: '#f59e0b',
};

const PIE_COLORS = ['#10b981', '#94a3b8', '#0d9488', '#f59e0b'];

export function TapsManagement() {
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedTap, setSelectedTap] = useState(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [newDeviceId, setNewDeviceId] = useState('');
  const [message, setMessage] = useState({ type: '', text: '' });

  // Assign modal
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignTapId, setAssignTapId] = useState('');
  const [assignCustomerId, setAssignCustomerId] = useState('');

  // User search
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [userSearchResults, setUserSearchResults] = useState([]);
  const [userSearching, setUserSearching] = useState(false);

  // Detail form state
  const [detailForm, setDetailForm] = useState({
    tapName: '',
    allowedLiters: '',
    autoCloseEnabled: true,
    personalPin: '',
  });

  const loadDevices = () => {
    setLoading(true);
    const params = { page, limit: 20 };
    if (search) params.search = search;
    if (filter !== 'all') params.status = filter;

    api.get('/devices', { params })
      .then((res) => {
        setDevices(res.data.devices);
        setTotalPages(res.data.totalPages);
      })
      .catch(() => setMessage({ type: 'error', text: 'Failed to load devices' }))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadDevices();
  }, [page, filter]);

  const handleSearch = (e) => {
    e.preventDefault();
    setPage(1);
    loadDevices();
  };

  const handleAddDevice = async (e) => {
    e.preventDefault();
    try {
      await api.post('/devices', { deviceId: newDeviceId });
      setMessage({ type: 'success', text: `Device ${newDeviceId} registered successfully` });
      setShowAddModal(false);
      setNewDeviceId('');
      loadDevices();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to register device' });
    }
  };

  const openDetail = (device) => {
    setSelectedTap(device);
    setDetailForm({
      tapName: device.tapName || '',
      allowedLiters: device.allowedLiters !== null ? String(device.allowedLiters) : '',
      autoCloseEnabled: true,
      personalPin: '',
    });
    // Load existing PIN if any
    if (device.pinProtected) {
      api.get(`/devices/${device.deviceId}`).then(res => {
        setDetailForm(prev => ({ ...prev, personalPin: res.data.personalPin || '' }));
      }).catch(() => {});
    }
    setShowDetailModal(true);
  };

  const handleSaveDetails = async (e) => {
    e.preventDefault();
    if (!selectedTap) return;
    try {
      await api.put(`/devices/${selectedTap.deviceId}`, {
        tapName: detailForm.tapName.trim(),
        allowedLiters: detailForm.allowedLiters ? parseFloat(detailForm.allowedLiters) : null,
        autoCloseEnabled: detailForm.autoCloseEnabled,
        personalPin: detailForm.personalPin,
      });
      setMessage({ type: 'success', text: 'Tap updated successfully' });
      setShowDetailModal(false);
      loadDevices();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to update tap' });
    }
  };

  const handleDeleteTap = async (deviceId) => {
    if (!confirm(`Permanently delete tap ${deviceId}? This action cannot be undone.`)) return;
    try {
      const res = await api.delete(`/devices/${deviceId}`);
      setMessage({ type: 'success', text: res.data.message || `Tap ${deviceId} deleted` });
      loadDevices();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to delete tap' });
    }
  };

  const [pinPrompt, setPinPrompt] = useState({ visible: false, deviceId: '', resolve: null });

  const handleValveControl = async (deviceId, valveState) => {
    const action = valveState === 'OPEN' ? 'open' : 'close';

    if (valveState === 'CLOSED') {
      return new Promise((resolve) => {
        setPinPrompt({ visible: true, deviceId, resolve });
      });
    }

    if (!confirm(`Are you sure you want to open tap ${deviceId}?`)) return;
    try {
      const res = await api.put(`/devices/${deviceId}/valve`, { valveState });
      setMessage({ type: 'success', text: res.data.message || `Tap ${deviceId} ${valveState}` });
      loadDevices();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || `Failed to ${action} tap` });
    }
  };

  const handlePinConfirm = async (pin) => {
    const { deviceId, resolve } = pinPrompt;
    setPinPrompt({ visible: false, deviceId: '', resolve: null });
    try {
      const res = await api.put(`/devices/${deviceId}/valve`, { valveState: 'CLOSED', pin });
      setMessage({ type: 'success', text: res.data.message || `Tap ${deviceId} CLOSED` });
      loadDevices();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to close tap' });
    }
    if (resolve) resolve();
  };

  // Assign tap handlers
  const openAssign = (device) => {
    setAssignTapId(device.deviceId);
    setAssignCustomerId('');
    setUserSearchQuery('');
    setUserSearchResults([]);
    setShowAssignModal(true);
  };

  const handleSearchUsers = async (e) => {
    e.preventDefault();
    if (!userSearchQuery.trim()) return;
    setUserSearching(true);
    try {
      const res = await api.get('/users/search', { params: { q: userSearchQuery.trim() } });
      setUserSearchResults(res.data.users || []);
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to search users' });
    } finally {
      setUserSearching(false);
    }
  };

  const handleAssign = async (e) => {
    e.preventDefault();
    if (!assignCustomerId.trim()) {
      setMessage({ type: 'error', text: 'Please select a user to assign this tap to' });
      return;
    }
    try {
      const res = await api.put(`/devices/${assignTapId}/assign`, {
        customerId: assignCustomerId.trim(),
      });
      setMessage({ type: 'success', text: res.data.message || `Tap ${assignTapId} assigned to ${assignCustomerId}` });
      setShowAssignModal(false);
      loadDevices();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to assign tap' });
    }
  };

  const handleUnassign = async (device) => {
    if (!confirm(`Unassign tap ${device.deviceId} from ${device.customerName || device.assignedCustomerId || 'current user'}? It will become free for reassignment.`)) return;
    try {
      const res = await api.put(`/devices/${device.deviceId}/unassign`);
      setMessage({ type: 'success', text: res.data.message || `Tap ${device.deviceId} unassigned` });
      loadDevices();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to unassign tap' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Taps Management</h1>
          <p className="text-gray-500 mt-1">Register, manage, assign, and monitor all water taps</p>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-teal-500 to-emerald-600 text-white font-medium rounded-xl hover:from-teal-600 hover:to-emerald-700 shadow-lg shadow-teal-200 transition-all"
        >
          <Plus className="w-5 h-5" />
          Register New Tap
        </button>
      </div>

      {message.text && (
        <div className={`p-4 rounded-xl text-sm font-medium ${
          message.type === 'success' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'
        }`}>
          {message.text}
          <button onClick={() => setMessage({ type: '', text: '' })} className="float-right"><X className="w-4 h-4" /></button>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-4">
        <form onSubmit={handleSearch} className="flex-1 flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by tap ID or name..."
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-400 focus:border-transparent"
            />
          </div>
          <button type="submit" className="px-4 py-2.5 bg-gray-100 text-gray-700 rounded-xl hover:bg-gray-200 text-sm font-medium">Search</button>
        </form>
        <div className="flex gap-2">
          {['all', 'registered', 'linked', 'unregistered'].map((f) => (
            <button
              key={f}
              onClick={() => { setFilter(f); setPage(1); }}
              className={`px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${
                filter === f ? 'bg-teal-500 text-white shadow-sm' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
              }`}
            >
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* Device Status Overview */}
      <StatusSummary devices={devices} loading={loading} />

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="text-left px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Tap ID</th>
                <th className="text-left px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Name</th>
                <th className="text-left px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                <th className="text-left px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Valve</th>
                <th className="text-left px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Customer</th>
                <th className="text-left px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Dispensed</th>
                <th className="text-left px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Limit</th>
                <th className="text-right px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {loading ? (
                <tr><td colSpan="8" className="text-center py-12 text-gray-500">Loading...</td></tr>
              ) : devices.length === 0 ? (
                <tr><td colSpan="8" className="text-center py-12 text-gray-500">No devices found</td></tr>
              ) : devices.map((d) => (
                <tr key={d.deviceId} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4">
                    <span className="font-mono text-sm font-medium text-gray-900">{d.deviceId}</span>
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-700">{d.tapName || '-'}</td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      {d.online ? (
                        <span className="flex items-center gap-1 text-emerald-600 text-sm"><Wifi className="w-4 h-4" /> Online</span>
                      ) : (
                        <span className="flex items-center gap-1 text-gray-400 text-sm"><WifiOff className="w-4 h-4" /> Offline</span>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    {d.currentValveState === 'OPEN' ? (
                      <span className="flex items-center gap-1 text-emerald-600 text-sm"><LockOpen className="w-4 h-4" /> Open</span>
                    ) : (
                      <span className="flex items-center gap-1 text-slate-400 text-sm"><Lock className="w-4 h-4" /> Closed</span>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    {d.customerName ? (
                      <div>
                        <p className="text-sm text-gray-900">{d.customerName}</p>
                        <p className="text-xs text-gray-500">{d.assignedCustomerId}</p>
                      </div>
                    ) : (
                      <span className="text-sm text-gray-400">Unassigned</span>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <span className="text-sm font-medium text-gray-900">{(d.dispensedLiters / 1000).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kL</span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="text-sm text-gray-600">{d.allowedLiters ? `${(d.allowedLiters / 1000).toLocaleString()} kL` : 'Unlimited'}</span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex items-center justify-end gap-1">
                      {d.currentValveState === 'OPEN' ? (
                        <button onClick={() => handleValveControl(d.deviceId, 'CLOSED')} className="p-2 text-gray-500 hover:text-slate-600 hover:bg-slate-50 rounded-lg transition-all" title="Close Tap">
                          <Lock className="w-4 h-4" />
                        </button>
                      ) : (
                        <button onClick={() => handleValveControl(d.deviceId, 'OPEN')} className="p-2 text-gray-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-all" title="Open Tap">
                          <LockOpen className="w-4 h-4" />
                        </button>
                      )}
                      {d.adminRegistered && !d.customerId ? (
                        <button onClick={() => openAssign(d)} className="p-2 text-gray-500 hover:text-teal-600 hover:bg-teal-50 rounded-lg transition-all" title="Assign to User">
                          <UserPlus className="w-4 h-4" />
                        </button>
                      ) : d.customerId ? (
                        <button onClick={() => handleUnassign(d)} className="p-2 text-gray-500 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-all" title="Unassign (make free)">
                          <UserMinus className="w-4 h-4" />
                        </button>
                      ) : null}
                      <button onClick={() => openDetail(d)} className="p-2 text-gray-500 hover:text-teal-600 hover:bg-teal-50 rounded-lg transition-all" title="Edit">
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleDeleteTap(d.deviceId)} className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all" title="Delete Permanently">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between px-6 py-4 border-t border-gray-100">
            <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="px-4 py-2 text-sm font-medium text-gray-600 bg-gray-50 rounded-xl hover:bg-gray-100 disabled:opacity-50">Previous</button>
            <span className="text-sm text-gray-500">Page {page} of {totalPages}</span>
            <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="px-4 py-2 text-sm font-medium text-gray-600 bg-gray-50 rounded-xl hover:bg-gray-100 disabled:opacity-50">Next</button>
          </div>
        )}
      </div>

      {/* Add Device Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => setShowAddModal(false)}>
          <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold text-gray-900">Register New Tap</h2>
              <button onClick={() => setShowAddModal(false)} className="p-2 hover:bg-gray-100 rounded-xl"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleAddDevice} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Tap ID *</label>
                <input type="text" value={newDeviceId} onChange={e => setNewDeviceId(e.target.value.toUpperCase())}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-400" placeholder="e.g., ESP32-002" required />
              </div>
              <button type="submit" className="w-full py-3 bg-gradient-to-r from-teal-500 to-emerald-600 text-white font-medium rounded-xl hover:from-teal-600 hover:to-emerald-700 transition-all">
                Register Tap
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Tap Detail Modal */}
      {showDetailModal && selectedTap && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => setShowDetailModal(false)}>
          <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold text-gray-900">Manage Tap: {selectedTap.deviceId}</h2>
              <button onClick={() => setShowDetailModal(false)} className="p-2 hover:bg-gray-100 rounded-xl"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleSaveDetails} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Tap Name</label>
                <input type="text" value={detailForm.tapName} onChange={e => setDetailForm({...detailForm, tapName: e.target.value})}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-400" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Daily Limit (Liters)</label>
                <input type="number" value={detailForm.allowedLiters} onChange={e => setDetailForm({...detailForm, allowedLiters: e.target.value})}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-400" placeholder="Leave empty for unlimited" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Tap PIN (for protection)</label>
                <input type="text" value={detailForm.personalPin} onChange={e => setDetailForm({...detailForm, personalPin: e.target.value})} maxLength={10}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-400" placeholder="4-10 digits" />
                <p className="mt-1 text-xs text-gray-500">Leave blank to keep current PIN</p>
              </div>
              <button type="submit" className="w-full py-3 bg-gradient-to-r from-teal-500 to-emerald-600 text-white font-medium rounded-xl hover:from-teal-600 hover:to-emerald-700 transition-all">
                Save Changes
              </button>
            </form>
          </div>
        </div>
      )}

      {/* PIN Prompt Modal */}
      {pinPrompt.visible && (
        <PinPromptModal
          deviceId={pinPrompt.deviceId}
          onConfirm={handlePinConfirm}
          onCancel={() => {
            const { resolve } = pinPrompt;
            setPinPrompt({ visible: false, deviceId: '', resolve: null });
            if (resolve) resolve();
          }}
        />
      )}

      {/* Assign Tap Modal */}
      {showAssignModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => setShowAssignModal(false)}>
          <div className="bg-white rounded-2xl p-6 w-full max-w-lg shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold text-gray-900">Assign Tap: {assignTapId}</h2>
              <button onClick={() => setShowAssignModal(false)} className="p-2 hover:bg-gray-100 rounded-xl"><X className="w-5 h-5" /></button>
            </div>

            <form onSubmit={handleSearchUsers} className="space-y-3 mb-4">
              <label className="block text-sm font-medium text-gray-700">Search for a User</label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Users className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    value={userSearchQuery}
                    onChange={e => setUserSearchQuery(e.target.value)}
                    placeholder="Search by name, email, phone, or ID..."
                    className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                  />
                </div>
                <button type="submit" disabled={userSearching} className="px-4 py-2.5 bg-teal-500 text-white rounded-xl hover:bg-teal-600 text-sm font-medium disabled:opacity-50">
                  {userSearching ? '...' : 'Search'}
                </button>
              </div>
            </form>

            {userSearchResults.length > 0 && (
              <div className="mb-4 max-h-48 overflow-y-auto border border-gray-200 rounded-xl">
                {userSearchResults.map(u => (
                  <button
                    key={u.customerId}
                    type="button"
                    onClick={() => setAssignCustomerId(u.customerId)}
                    className={`w-full text-left px-4 py-3 hover:bg-gray-50 border-b border-gray-100 last:border-0 transition-colors ${
                      assignCustomerId === u.customerId ? 'bg-teal-50 border-l-4 border-l-teal-500' : ''
                    }`}
                  >
                    <p className="text-sm font-medium text-gray-900">{u.name}</p>
                    <p className="text-xs text-gray-500">ID: {u.customerId} | {u.email || ''} | {u.phone || ''}</p>
                    <p className="text-xs text-gray-400">{u.location || ''} · {u.assignedTaps || 0} tap(s)</p>
                  </button>
                ))}
              </div>
            )}

            {userSearchResults.length === 0 && userSearchQuery && !userSearching && (
              <p className="text-sm text-gray-500 mb-4 text-center py-4">No users found. Try a different search.</p>
            )}

            <form onSubmit={handleAssign} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Selected Customer ID</label>
                <input
                  type="text"
                  value={assignCustomerId}
                  onChange={e => setAssignCustomerId(e.target.value)}
                  placeholder="Select a user above or type Customer ID"
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-400 font-mono"
                  required
                />
              </div>
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-800">
                If this tap is currently assigned to another user, it will be unassigned from them first.
              </div>
              <button type="submit" className="w-full py-3 bg-gradient-to-r from-teal-500 to-emerald-600 text-white font-medium rounded-xl hover:from-teal-600 hover:to-emerald-700 transition-all flex items-center justify-center gap-2">
                <UserPlus className="w-5 h-5" />
                Assign Tap to User
              </button>
            </form>
          </div>
        </div>
      )}

      {/* PIN Prompt Modal */}
      {pinPrompt.visible && (
        <PinPromptModal
          deviceId={pinPrompt.deviceId}
          onConfirm={handlePinConfirm}
          onCancel={() => {
            const { resolve } = pinPrompt;
            setPinPrompt({ visible: false, deviceId: '', resolve: null });
            if (resolve) resolve();
          }}
        />
      )}
    </div>
  );
}

function StatusSummary({ devices, loading }) {
  const stats = useMemo(() => {
    const total = devices.length;
    const online = devices.filter(d => d.online).length;
    const offline = total - online;
    const assigned = devices.filter(d => d.customerId || d.assignedCustomerId).length;
    const unassigned = total - assigned;
    return { total, online, offline, assigned, unassigned };
  }, [devices]);

  const pieData = [
    { name: 'Online', value: stats.online, color: STATUS_COLORS.online },
    { name: 'Offline', value: stats.offline, color: STATUS_COLORS.offline },
  ];

  const assignData = [
    { name: 'Assigned', value: stats.assigned, color: STATUS_COLORS.assigned },
    { name: 'Unassigned', value: stats.unassigned, color: STATUS_COLORS.unassigned },
  ];

  if (loading || stats.total === 0) return null;

  return (
    <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
      <div className="flex items-center gap-2 mb-4">
        <BarChart3 className="w-5 h-5 text-teal-600" />
        <h2 className="text-lg font-bold text-gray-900">Device Status Overview</h2>
        <span className="ml-auto text-sm text-gray-500">{stats.total} total devices</span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="flex items-center gap-6">
          <ResponsiveContainer width={160} height={160}>
            <PieChart>
              <Pie data={pieData} cx="50%" cy="50%" innerRadius={40} outerRadius={70} paddingAngle={4} dataKey="value">
                {pieData.map((e, i) => <Cell key={i} fill={e.color} />)}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full" style={{ backgroundColor: STATUS_COLORS.online }} />
              <span className="text-sm text-gray-600">Online</span>
              <span className="ml-auto text-sm font-bold text-gray-900">{stats.online}</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full" style={{ backgroundColor: STATUS_COLORS.offline }} />
              <span className="text-sm text-gray-600">Offline</span>
              <span className="ml-auto text-sm font-bold text-gray-900">{stats.offline}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-6">
          <ResponsiveContainer width={160} height={160}>
            <PieChart>
              <Pie data={assignData} cx="50%" cy="50%" innerRadius={40} outerRadius={70} paddingAngle={4} dataKey="value">
                {assignData.map((e, i) => <Cell key={i} fill={e.color} />)}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full" style={{ backgroundColor: STATUS_COLORS.assigned }} />
              <span className="text-sm text-gray-600">Assigned</span>
              <span className="ml-auto text-sm font-bold text-gray-900">{stats.assigned}</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full" style={{ backgroundColor: STATUS_COLORS.unassigned }} />
              <span className="text-sm text-gray-600">Unassigned</span>
              <span className="ml-auto text-sm font-bold text-gray-900">{stats.unassigned}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function PinPromptModal({ deviceId, onConfirm, onCancel }) {
  const [pin, setPin] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    onConfirm(pin);
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4" onClick={onCancel}>
      <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-bold text-gray-900">Enter Tap PIN</h2>
          <button onClick={onCancel} className="p-2 hover:bg-gray-100 rounded-xl"><X className="w-5 h-5" /></button>
        </div>
        <p className="text-sm text-gray-500 mb-4">This tap is PIN protected. Enter the PIN to close it.</p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Tap PIN</label>
            <input
              type="text"
              value={pin}
              onChange={e => setPin(e.target.value.replace(/[^0-9]/g, ''))}
              className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-400 text-center text-lg tracking-widest"
              placeholder="Enter PIN"
              maxLength={10}
              autoFocus
              required
            />
          </div>
          <div className="flex gap-3">
            <button type="button" onClick={onCancel} className="flex-1 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50 transition-all">
              Cancel
            </button>
            <button type="submit" className="flex-1 py-2.5 bg-gradient-to-r from-teal-500 to-emerald-600 text-white font-medium rounded-xl hover:from-teal-600 hover:to-emerald-700 transition-all">
              Close Tap
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}