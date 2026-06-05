import { NavLink } from 'react-router-dom';
import { User } from 'lucide-react';
import { Sidebar, MobileNav } from './Sidebar';

export function Layout({ children }) {
  return (
    <div className="min-h-screen bg-gray-50 flex">
      <Sidebar />
      <main className="flex-1 pb-20 lg:pb-0">
        <div className="bg-gradient-to-r from-teal-900 via-teal-800 to-emerald-900 h-16 sticky top-0 z-40 flex items-center justify-between px-6 shadow-lg">
          <h2 className="text-white font-semibold text-lg">Water Management System</h2>
          <NavLink
            to="/profile"
            className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium text-teal-100 hover:bg-white/10 hover:text-white transition-all duration-200"
          >
            <User className="w-4 h-4" />
            My Profile
          </NavLink>
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {children}
        </div>
      </main>
      <MobileNav />
    </div>
  );
}
