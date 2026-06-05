import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Droplets, Lock, Mail, Waves } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Login() {
  const navigate = useNavigate();
  const { login, isAuthenticated, loading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!loading && isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      await login(email, password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to sign in. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-teal-900 via-teal-800 to-emerald-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-white/15 bg-gradient-to-br from-teal-800 to-emerald-800 shadow-xl overflow-hidden">
        <div className="h-2 bg-gradient-to-r from-teal-300 to-emerald-300" />
        <form onSubmit={handleSubmit} className="p-8 space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/15 text-emerald-200 flex items-center justify-center">
              <Droplets className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white">Water Management System</h1>
              <p className="text-xs text-emerald-200/80">National Administration Console</p>
            </div>
          </div>

          <div className="border-t border-white/10 pt-2" />

          <div>
            <div className="w-12 h-12 rounded-2xl bg-white/15 text-emerald-200 flex items-center justify-center mb-4">
              <Waves className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-bold text-white">Admin Sign In</h2>
            <p className="mt-1 text-sm text-emerald-200/80">Use your administrator credentials to continue.</p>
          </div>

          {error && (
            <div className="rounded-xl border border-red-400/30 bg-red-500/15 px-4 py-3 text-sm font-medium text-red-200">
              {error}
            </div>
          )}

          <label className="block">
            <span className="text-sm font-semibold text-emerald-100">Email address</span>
            <span className="mt-1.5 flex items-center gap-3 rounded-xl border border-white/20 bg-white/10 px-4 py-3 focus-within:border-emerald-300 focus-within:ring-4 focus-within:ring-emerald-500/30 transition-all">
              <Mail className="w-5 h-5 text-emerald-200/70" />
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="w-full bg-transparent text-sm text-white outline-none placeholder:text-emerald-200/50"
                placeholder="admin@example.com"
                autoComplete="email"
                required
              />
            </span>
          </label>

          <label className="block">
            <span className="text-sm font-semibold text-emerald-100">Password</span>
            <span className="mt-1.5 flex items-center gap-3 rounded-xl border border-white/20 bg-white/10 px-4 py-3 focus-within:border-emerald-300 focus-within:ring-4 focus-within:ring-emerald-500/30 transition-all">
              <Lock className="w-5 h-5 text-emerald-200/70" />
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="w-full bg-transparent text-sm text-white outline-none placeholder:text-emerald-200/50"
                placeholder="Enter password"
                autoComplete="current-password"
                required
              />
            </span>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-gradient-to-r from-teal-400 to-emerald-400 px-5 py-3 text-sm font-bold text-teal-950 shadow-sm transition hover:from-teal-300 hover:to-emerald-300 focus:outline-none focus:ring-4 focus:ring-emerald-500/30 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Signing in...' : 'Sign in to dashboard'}
          </button>

          <p className="text-center text-xs text-emerald-200/60">Protected access for authorized administrators only.</p>
        </form>
      </div>
    </main>
  );
}
