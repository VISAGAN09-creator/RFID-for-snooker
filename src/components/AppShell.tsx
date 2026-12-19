import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutGrid, Store, Users, CreditCard, BookOpen, History, Trophy,
  CalendarDays, Coffee, BarChart3, UserCog, ScrollText, Settings,
  Moon, Sun, Nfc, Command, Menu, X, Volume2, VolumeX,
} from 'lucide-react';
import { useClub } from '../lib/store';
import { useTapOverlay } from './TapOverlay';
import { CommandPalette } from './CommandPalette';
import { SimulateTapDrawer } from './SimulateTapDrawer';
import { Avatar } from './ui';
import { BRAND } from '../lib/brand';
import { AnimatedBrand } from './AnimatedBrand';

const NAV = [
  { to: '/', label: 'Live Floor', icon: LayoutGrid },
  { to: '/counter', label: 'Counter', icon: Store },
  { to: '/customers', label: 'Customers', icon: Users },
  { to: '/cards', label: 'Cards', icon: CreditCard },
  { to: '/ledger', label: 'Ledger', icon: BookOpen },
  { to: '/sessions', label: 'Sessions', icon: History },
  { to: '/winner-stays', label: 'Winner Stays', icon: Trophy },
  { to: '/bookings', label: 'Bookings', icon: CalendarDays },
  { to: '/canteen', label: 'Canteen', icon: Coffee },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/staff', label: 'Staff', icon: UserCog },
  { to: '/audit', label: 'Audit Log', icon: ScrollText },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function AppShell() {
  const { customers } = useClub();
  const { muted, setMuted } = useTapOverlay();
  const location = useLocation();
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const stored = localStorage.getItem(BRAND.themeStorageKey);
    return stored === 'dark' ? 'dark' : 'light';
  });
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [simOpen, setSimOpen] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [compactBrand, setCompactBrand] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('light', theme === 'light');
    localStorage.setItem(BRAND.themeStorageKey, theme);
  }, [theme]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
      if (e.key === 'F9') { e.preventDefault(); setSimOpen((o) => !o); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => { setMobileNav(false); }, [location.pathname]);

  const activeCount = customers.length;

  const navList = (
    <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3 py-4">
      {NAV.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to} to={to} end={to === '/'}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
              isActive
                ? 'bg-brass-500/15 text-brass-300 shadow-glow-sm'
                : 'text-night-300 hover:bg-night-700/50 hover:text-night-100'
            }`
          }
        >
          <Icon className="h-[18px] w-[18px]" />
          {label}
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Desktop sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-night-600/50 bg-night-900/70 backdrop-blur lg:flex">
        <div className="flex items-center gap-3 px-5 py-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-baize-800 text-sm font-bold text-brass-200">
            {BRAND.mark}
          </div>
          <AnimatedBrand compact className="min-w-0 font-display text-sm font-bold" />
        </div>
        {navList}
        <div className="border-t border-night-600/50 p-4">
          <div className="flex items-center gap-3">
            <Avatar name="Ravi Staff" size={36} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold text-night-100">Ravi (Staff)</div>
              <div className="text-xs text-night-400">Shift active</div>
            </div>
            <button
              onClick={() => setMuted(!muted)}
              title={muted ? 'Unmute sounds' : 'Mute sounds'}
              className="rounded-lg p-2 text-night-300 hover:bg-night-700 hover:text-night-100"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile nav drawer */}
      <AnimatePresence>
        {mobileNav && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[80] bg-baize-950/70 backdrop-blur-sm lg:hidden" onClick={() => setMobileNav(false)}>
            <motion.div
              initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }}
              transition={{ type: 'spring', stiffness: 320, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="flex h-full w-64 flex-col border-r border-night-600 bg-night-900"
            >
              <div className="flex items-center justify-between px-5 py-5">
                <AnimatedBrand compact className="font-display font-bold" />
                <button onClick={() => setMobileNav(false)} className="p-1 text-night-300">
                  <X className="h-5 w-5" />
                </button>
              </div>
              {navList}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-night-600/50 bg-night-900/60 px-4 py-3 backdrop-blur sm:px-6">
          <button onClick={() => setMobileNav(true)} className="rounded-lg p-2 text-night-200 hover:bg-night-700 lg:hidden">
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2 rounded-full bg-success/10 px-3 py-1.5 text-xs font-semibold text-success lg:hidden">
            {activeCount} members
          </div>
          <AnimatedBrand
            compact={compactBrand}
            animateIntro
            className="min-w-0 flex-1 font-display text-sm font-semibold sm:flex-none lg:text-base"
          />
          <div className="flex-1" />
          <button
            onClick={() => setPaletteOpen(true)}
            className="hidden items-center gap-2 rounded-xl border border-night-600 bg-night-800/60 px-3 py-2 text-xs text-night-300 transition hover:border-brass-500 hover:text-brass-400 sm:flex"
          >
            <Command className="h-3.5 w-3.5" />
            Jump to…
            <kbd className="rounded border border-night-600 px-1 text-[10px]">⌘K</kbd>
          </button>
          <button
            onClick={() => setSimOpen(true)}
            className="flex items-center gap-2 rounded-xl bg-brass-500/15 px-3 py-2 text-xs font-semibold text-brass-400 transition hover:bg-brass-500/25"
          >
            <Nfc className="h-4 w-4" />
            <span className="hidden sm:inline">Simulate Tap</span>
            <kbd className="hidden rounded border border-brass-500/40 px-1 text-[10px] sm:inline">F9</kbd>
          </button>
          <button
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className="rounded-xl border border-night-600 bg-night-800/60 p-2 text-night-200 transition hover:border-brass-500 hover:text-brass-400"
            title="Toggle theme"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </header>

        <main
          className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6"
          onScroll={(event) => setCompactBrand(event.currentTarget.scrollTop > 24)}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <SimulateTapDrawer open={simOpen} onClose={() => setSimOpen(false)} />
    </div>
  );
}
