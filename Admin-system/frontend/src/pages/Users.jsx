import { useState, useEffect, useMemo } from 'react';
import { Search, MapPin, Phone, Mail, Users as UsersIcon, Smartphone, TrendingUp, CreditCard, ChevronDown, Wifi, WifiOff, Lock, LockOpen, BarChart3, Trash2, X } from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import api from '../api/client';

const TAP_COLORS = ['#0d9488', '#14b8a6', '#5eead4', '#2dd4bf', '#99f6e4', '#ccfbf1', '#115e59'];

export function Users() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [expandedUserId, setExpandedUserId] = useState(null);
  const [userDetails, setUserDetails] = useState({});
  const [message, setMessage] = useState({ type: '', text: '' });
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const loadUsers = async (q) => {
    try {
      setLoading(true);
      const params = q && q.trim() ? { q } : {};
      const res = await api.get('/users', { params });
      setUsers(res.data.users || []);
      setMessage({ type: '', text: '' });
      if (res.data.users && res.data.users.length === 0 && q && q.trim()) {
        setMessage({ type: 'info', text: 'No users found matching your search' });
      }
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to load users' });
      setUsers([]);
    } finally {
      setLoading(false);
      setInitialLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    loadUsers(search);
  };

  const loadUserDetails = async (customerId) => {
    if (userDetails[customerId]) {
      setExpandedUserId(expandedUserId === customerId ? null : customerId);
      return;
    }

    try {
      const res = await api.get(`/users/${customerId}`);
      setUserDetails(prev => ({ ...prev, [customerId]: res.data.user }));
      setExpandedUserId(customerId);
    } catch (err) {
      setMessage({ type: 'error', text: 'Failed to load user details' });
    }
  };

  const handleDelete = async (customerId) => {
    try {
      setDeletingId(customerId);
      await api.delete(`/users/${customerId}`);
      setUsers(prev => prev.filter(u => u.customerId !== customerId));
      setUserDetails(prev => { const n = { ...prev }; delete n[customerId]; return n; });
      setDeleteConfirm(null);
      setMessage({ type: 'success', text: 'User deleted successfully' });
      setTimeout(() => setMessage({ type: '', text: '' }), 3000);
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to delete user' });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">User Management</h1>
        <p className="text-gray-500 mt-1">View, search, and manage all registered users</p>
      </div>

      {message.text && (
        <div className={`p-4 rounded-xl text-sm font-medium ${
          message.type === 'success' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
          message.type === 'error' ? 'bg-red-50 text-red-700 border border-red-200' :
          'bg-blue-50 text-blue-700 border border-blue-200'
        }`}>
          {message.text}
        </div>
      )}

      <form onSubmit={handleSearch} className="flex gap-2">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, phone, or customer ID..."
            className="w-full pl-10 pr-4 py-3 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-400 focus:border-transparent"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="px-6 py-3 bg-gradient-to-r from-teal-500 to-emerald-600 text-white font-medium rounded-xl hover:from-teal-600 hover:to-emerald-700 focus:outline-none focus:ring-2 focus:ring-teal-400 transition-all disabled:opacity-50"
        >
          {loading ? 'Searching...' : 'Search'}
        </button>
      </form>

      {initialLoading ? (
        <div className="bg-gray-50 rounded-2xl p-12 text-center">
          <div className="w-8 h-8 border-4 border-teal-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-600 font-medium">Loading users...</p>
        </div>
      ) : users.length > 0 ? (
        <div className="space-y-4">
          <p className="text-sm text-gray-600">{users.length} user{users.length !== 1 ? 's' : ''}</p>
          {users.map(user => (
            <div key={user.customerId} className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
              <div className="flex">
                <button
                  onClick={() => loadUserDetails(user.customerId)}
                  className="flex-1 p-6 text-left hover:bg-gray-50 transition-colors flex items-center justify-between"
                >
                  <div className="flex-1">
                    <div className="flex items-start gap-4">
                      <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-teal-400 to-emerald-500 flex items-center justify-center text-white font-bold">
                        {user.name ? user.name.charAt(0).toUpperCase() : 'U'}
                      </div>
                      <div className="flex-1">
                        <h3 className="font-semibold text-gray-900">{user.name}</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-2 text-sm">
                          {user.email && (
                            <div className="flex items-center gap-2 text-gray-600">
                              <Mail className="w-4 h-4" />
                              {user.email}
                            </div>
                          )}
                          {user.phone && (
                            <div className="flex items-center gap-2 text-gray-600">
                              <Phone className="w-4 h-4" />
                              {user.phone}
                            </div>
                          )}
                          {user.customerId && (
                            <div className="flex items-center gap-2 text-gray-600">
                              <UsersIcon className="w-4 h-4" />
                              <span className="font-mono text-xs">{user.customerId}</span>
                            </div>
                          )}
                          {user.location && (
                            <div className="flex items-center gap-2 text-gray-600">
                              <MapPin className="w-4 h-4" />
                              {user.location}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      {user.assignedTaps !== undefined && (
                        <p className="text-sm text-gray-500">{user.assignedTaps} tap{user.assignedTaps !== 1 ? 's' : ''}</p>
                      )}
                      {user.totalLiters !== undefined && (
                        <p className="text-sm font-medium text-teal-600">{(user.totalLiters / 1000).toLocaleString(undefined, { maximumFractionDigits: 2 })} kL</p>
                      )}
                    </div>
                    <ChevronDown className={`w-5 h-5 text-gray-400 transition-transform ${expandedUserId === user.customerId ? 'rotate-180' : ''}`} />
                  </div>
                </button>
                <div className="flex items-center pr-4">
                  <button
                    onClick={() => setDeleteConfirm(user.customerId)}
                    className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                    title="Delete user"
                  >
                    <Trash2 className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {expandedUserId === user.customerId && userDetails[user.customerId] && (
                <ExpandedUserDetails user={userDetails[user.customerId]} />
              )}
            </div>
          ))}
        </div>
      ) : !loading && (!search || users.length === 0) && (
        <div className="bg-gray-50 rounded-2xl p-12 text-center">
          <UsersIcon className="w-12 h-12 text-gray-300 mx-auto mb-4" />
          <p className="text-gray-600 font-medium">No users found</p>
          <p className="text-gray-500 text-sm mt-1">
            {search ? 'Try adjusting your search criteria' : 'No users are registered yet'}
          </p>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-md mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-gray-900">Delete User</h3>
              <button onClick={() => setDeleteConfirm(null)} className="p-1 text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-gray-600 text-sm mb-2">
              Are you sure you want to delete this user? This action cannot be undone.
            </p>
            <p className="text-gray-500 text-xs mb-6">
              All assigned taps will be unassigned automatically, and all associated data (usage, payments, bills, water shares) will be permanently removed.
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setDeleteConfirm(null)}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl transition-all"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDelete(deleteConfirm)}
                disabled={deletingId === deleteConfirm}
                className="px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-xl transition-all disabled:opacity-50 flex items-center gap-2"
              >
                {deletingId === deleteConfirm ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Deleting...
                  </>
                ) : (
                  'Delete User'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ExpandedUserDetails({ user }) {
  return (
    <div className="bg-gray-50 border-t border-gray-100 p-6 space-y-6">
      {/* Personal Information */}
      <div>
        <h4 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
          <UsersIcon className="w-4 h-4 text-teal-600" />
          Personal Information
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-gray-500">Full Name</p>
            <p className="font-medium text-gray-900">{user.name}</p>
          </div>
          <div>
            <p className="text-gray-500">Email</p>
            <p className="font-medium text-gray-900">{user.email || '-'}</p>
          </div>
          <div>
            <p className="text-gray-500">Phone</p>
            <p className="font-medium text-gray-900">{user.phone || '-'}</p>
          </div>
          <div>
            <p className="text-gray-500">Customer ID</p>
            <p className="font-mono text-xs text-gray-900">{user.customerId}</p>
          </div>
        </div>
      </div>

      {/* Location Information */}
      {(user.province || user.district || user.sector) && (
        <div>
          <h4 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-teal-600" />
            Location
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
            {user.province && (
              <div>
                <p className="text-gray-500">Province</p>
                <p className="font-medium text-gray-900">{user.province}</p>
              </div>
            )}
            {user.district && (
              <div>
                <p className="text-gray-500">District</p>
                <p className="font-medium text-gray-900">{user.district}</p>
              </div>
            )}
            {user.sector && (
              <div>
                <p className="text-gray-500">Sector</p>
                <p className="font-medium text-gray-900">{user.sector}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Assigned Taps */}
      {user.taps && user.taps.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <h4 className="font-semibold text-gray-900 flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-teal-600" />
              Assigned Taps ({user.taps.length})
            </h4>
          </div>

          {/* Usage Distribution Donut */}
          <UsageDistribution taps={user.taps} />

          <div className="space-y-2 mt-3">
            {user.taps.map(tap => (
              <TapRow key={tap.deviceId} tap={tap} />
            ))}
          </div>
        </div>
      )}

      {/* Usage Statistics */}
      {user.monthlyUsage && (
        <div>
          <h4 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-teal-600" />
            Usage This Month
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
            <div className="bg-white rounded-lg p-3">
              <p className="text-gray-500">Total Usage</p>
              <p className="font-bold text-lg text-teal-600">
                {(user.monthlyUsage / 1000).toLocaleString(undefined, { maximumFractionDigits: 2 })} kL
              </p>
            </div>
            <div className="bg-white rounded-lg p-3">
              <p className="text-gray-500">Estimated Bill</p>
              <p className="font-bold text-lg text-teal-600">
                FRW {user.estimatedBill ? user.estimatedBill.toLocaleString() : '0'}
              </p>
            </div>
            <div className="bg-white rounded-lg p-3">
              <p className="text-gray-500">Payment Status</p>
              <p className={`font-bold text-lg ${user.paymentStatus === 'PAID' ? 'text-emerald-600' : 'text-orange-600'}`}>
                {user.paymentStatus || 'UNPAID'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Payment History */}
      {user.paymentHistory && user.paymentHistory.length > 0 && (
        <div>
          <h4 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-teal-600" />
            Recent Payments
          </h4>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {user.paymentHistory.slice(0, 5).map((payment, idx) => (
              <div key={idx} className="bg-white rounded-lg p-3 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-900">FRW {payment.amount?.toLocaleString() || '0'}</p>
                  <p className="text-xs text-gray-500">{new Date(payment.paidAt).toLocaleDateString()}</p>
                </div>
                <span className="px-2 py-1 bg-emerald-50 text-emerald-700 rounded text-xs font-medium">Paid</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function UsageDistribution({ taps }) {
  const data = useMemo(() => {
    return taps
      .filter(t => (t.dispensedLiters || 0) > 0)
      .map((t, i) => ({
        name: t.tapName || t.deviceId,
        value: t.dispensedLiters || 0,
        color: TAP_COLORS[i % TAP_COLORS.length],
      }));
  }, [taps]);

  if (data.length === 0) return null;

  return (
    <div className="bg-white rounded-xl p-4 mb-3 border border-gray-100">
      <div className="flex items-center gap-2 mb-3">
        <BarChart3 className="w-4 h-4 text-teal-600" />
        <span className="text-sm font-semibold text-gray-700">Usage Distribution</span>
      </div>
      <div className="flex flex-col sm:flex-row items-center gap-6">
        <ResponsiveContainer width={160} height={160}>
          <PieChart>
            <Pie data={data} cx="50%" cy="50%" innerRadius={40} outerRadius={70} paddingAngle={3} dataKey="value">
              {data.map((e, i) => <Cell key={i} fill={e.color} />)}
            </Pie>
            <Tooltip formatter={(v) => [`${(v / 1000).toLocaleString(undefined, { maximumFractionDigits: 2 })} kL`, 'Usage']} />
          </PieChart>
        </ResponsiveContainer>
        <div className="space-y-2 flex-1">
          {data.map((d, i) => (
            <div key={i} className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full" style={{ backgroundColor: d.color }} />
              <span className="text-sm text-gray-600 flex-1 truncate">{d.name}</span>
              <span className="text-sm font-medium text-gray-900">{(d.value / 1000).toLocaleString(undefined, { maximumFractionDigits: 2 })} kL</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function TapRow({ tap }) {
  const [status, setStatus] = useState({ type: '', text: '' });

  const handleValve = async (valveState, pin) => {
    try {
      const res = await api.put(`/devices/${tap.deviceId}/valve`, { valveState, pin });
      setStatus({ type: 'success', text: res.data.message });
      setTimeout(() => setStatus({ type: '', text: '' }), 3000);
    } catch (err) {
      setStatus({ type: 'error', text: err.response?.data?.error || 'Failed' });
    }
  };

  const closeTap = () => {
    if (tap.personalPin) {
      const pin = prompt('Enter tap PIN to close:');
      if (!pin) return;
      handleValve('CLOSED', pin);
    } else {
      handleValve('CLOSED');
    }
  };

  return (
    <div className="bg-white rounded-lg p-3">
      <div className="flex items-center justify-between">
        <div className="flex-1">
          <p className="font-mono text-sm font-medium text-gray-900">{tap.deviceId}</p>
          {tap.tapName && <p className="text-xs text-gray-500">{tap.tapName}</p>}
        </div>
        <div className="flex items-center gap-4">
          {tap.online ? (
            <span className="flex items-center gap-1 text-emerald-600 text-xs"><Wifi className="w-3 h-3" /> Online</span>
          ) : (
            <span className="flex items-center gap-1 text-gray-400 text-xs"><WifiOff className="w-3 h-3" /> Offline</span>
          )}
          {tap.currentValveState === 'OPEN' ? (
            <span className="flex items-center gap-1 text-emerald-600 text-xs"><LockOpen className="w-3 h-3" /> Open</span>
          ) : (
            <span className="flex items-center gap-1 text-slate-400 text-xs"><Lock className="w-3 h-3" /> Closed</span>
          )}
          <p className="text-sm text-gray-600">
            {tap.dispensedLiters ? `${(tap.dispensedLiters / 1000).toLocaleString(undefined, { maximumFractionDigits: 2 })} kL` : '-'}
          </p>
          <div className="flex gap-1">
            {tap.currentValveState === 'OPEN' ? (
              <button onClick={closeTap} className="px-2.5 py-1.5 bg-slate-100 text-slate-700 rounded-lg text-xs font-medium hover:bg-slate-200 transition-all">
                Close
              </button>
            ) : (
              <button onClick={() => handleValve('OPEN')} className="px-2.5 py-1.5 bg-teal-100 text-teal-700 rounded-lg text-xs font-medium hover:bg-teal-200 transition-all">
                Open
              </button>
            )}
          </div>
        </div>
      </div>
      {status.text && (
        <p className={`mt-2 text-xs ${status.type === 'success' ? 'text-emerald-600' : 'text-red-600'}`}>
          {status.text}
        </p>
      )}
    </div>
  );
}
