import { Link, Outlet } from 'react-router-dom';
import { TrainFront } from 'lucide-react';

export default function Layout() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2 font-semibold text-[#0b1f3a]">
            <TrainFront className="h-5 w-5" />
            <span>Fog Mode</span>
          </Link>
          <nav className="flex items-center gap-4 text-sm font-medium text-slate-600">
            <Link to="/" className="hover:text-[#0b1f3a]">Home</Link>
            <Link to="/plan" className="hover:text-[#0b1f3a]">Plan Journey</Link>
            <Link to="/dashboard" className="hover:text-[#0b1f3a]">Dashboard</Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
