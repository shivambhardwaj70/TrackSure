import { Link } from 'react-router-dom';
import { TrainFront } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="container-page flex flex-col items-center justify-between gap-4 py-8 text-sm text-slate-600 sm:flex-row">
        <div className="flex items-center gap-2 font-semibold text-[#0b1f3a]">
          <TrainFront className="h-4 w-4" aria-hidden="true" />
          <span>Fog Mode</span>
          <span className="font-normal text-slate-400">|</span>
          <span className="font-normal text-slate-500">Smart Train Connection Assistant</span>
        </div>

        <nav aria-label="Footer navigation" className="flex items-center gap-5">
          <Link to="/" className="transition-colors hover:text-[#0b1f3a]">
            Home
          </Link>
          <Link to="/plan" className="transition-colors hover:text-[#0b1f3a]">
            Plan Journey
          </Link>
          <Link to="/dashboard" className="transition-colors hover:text-[#0b1f3a]">
            Dashboard
          </Link>
        </nav>

        <p className="text-xs text-slate-400">
          © {new Date().getFullYear()} Fog Mode Hackathon Project
        </p>
      </div>
    </footer>
  );
}
