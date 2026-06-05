import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard, Droplets, Smartphone, BarChart3, Map, IndianRupee, Settings, LogOut, Globe, Users
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const navItems = [
  { to: '/', icon: LayoutDashboard, label: 'Dashboard', end: true },
  { to: '/taps', icon: Smartphone, label: 'Taps Management' },
  { to: '/reports', icon: BarChart3, label: 'Reports' },
  { to: '/districts', icon: Map, label: 'Districts' },
  { to: '/payments', icon: IndianRupee, label: 'Payments' },
  { to: '/settings', icon: Settings, label: 'Settings' },
  { to: '/users', icon: Users, label: 'Users' },
];

export function Sidebar() {
  const { logout } = useAuth();

  return (
    <aside className="hidden lg:flex lg:flex-col w-64 bg-gradient-to-b from-teal-900 via-teal-800 to-emerald-900 h-screen sticky top-0 shadow-xl">
      <div className="p-6 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-white/20 backdrop-blur rounded-xl flex items-center justify-center shadow-lg ring-1 ring-white/20">
            <Droplets className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="font-bold text-white text-sm">Water Management</h1>
            <p className="text-xs text-teal-200">National Administration</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              `flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all duration-200 ${
                isActive
                  ? 'bg-white/20 text-white shadow-md border border-white/30'
                  : 'text-teal-100 hover:bg-white/10 hover:text-white'
              }`
            }
          >
            <item.icon className="w-5 h-5" />
            {item.label}
          </NavLink>
        ))}
      </nav>

      <div className="p-4 border-t border-white/10">
        <button
          onClick={logout}
          className="flex items-center gap-3 px-4 py-3 w-full rounded-xl text-sm font-medium text-red-300 hover:bg-red-500/20 hover:text-red-100 transition-all duration-200"
        >
          <LogOut className="w-5 h-5" />
          Sign Out
        </button>
      </div>
    </aside>
  );
}

export function MobileNav() {
  const { logout } = useAuth();

  return (
    <nav className="lg:hidden fixed bottom-0 left-0 right-0 bg-gradient-to-r from-teal-900 to-emerald-900 border-t border-white/10 z-50 px-2 pb-1 pt-2 shadow-2xl">
      <div className="flex justify-around">
        {navItems.slice(0, 5).map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              `flex flex-col items-center gap-1 px-3 py-2 rounded-xl text-xs font-medium transition-all ${
                isActive ? 'text-white bg-white/20' : 'text-teal-200'
              }`
            }
          >
            <item.icon className="w-5 h-5" />
            <span className="text-[10px]">{item.label.split(' ')[0]}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
