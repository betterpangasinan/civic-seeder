import React, { useState } from 'react';
import {
  Activity,
  Bookmark,
  Columns2,
  Compass,
  EyeOff,
  Layers,
  Menu,
  Moon,
  Newspaper,
  Radio,
  RefreshCw,
  Sun,
  X,
} from 'lucide-react';

export type NavSection =
  | 'discovery'
  | 'stories'
  | 'queue'
  | 'comparison'
  | 'outlets'
  | 'framing'
  | 'gaps'
  | 'monitor';

interface NavItem {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PRIMARY_NAV_ITEMS: NavItem[] = [
  { id: 'discovery', label: 'Editorial Discovery', icon: Compass },
  { id: 'stories', label: 'Story Feed & Archive', icon: Newspaper },
  { id: 'queue', label: 'Editorial Queue', icon: Bookmark },
  { id: 'comparison', label: 'Coverage Comparison', icon: Columns2 },
];

const SECONDARY_NAV_ITEMS: NavItem[] = [
  { id: 'outlets', label: 'Outlet Directory', icon: Radio },
  { id: 'framing', label: 'Framing Trends', icon: Layers },
  { id: 'gaps', label: 'Coverage Gaps', icon: EyeOff },
  { id: 'monitor', label: 'API Monitor', icon: Activity },
];

const SECTION_TITLES: Record<NavSection, string> = {
  discovery: 'Editorial Discovery',
  stories: 'Story Feed & Archive',
  queue: 'Editorial Queue',
  comparison: 'Coverage Comparison',
  outlets: 'Outlet Directory',
  framing: 'Framing Trends',
  gaps: 'Potential Coverage Gaps',
  monitor: 'API Monitor',
};

interface LayoutShellProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  lastSyncAt: string | null;
  queueCount: number;
  children: React.ReactNode;
}

export function LayoutShell({
  activeSection,
  onNavigate,
  isDark,
  onToggleTheme,
  onRefresh,
  isRefreshing,
  lastSyncAt,
  queueCount,
  children,
}: LayoutShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSelect = (id: NavSection) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  const renderNavButton = (item: NavItem, compact = false) => {
    const Icon = item.icon;
    const active = activeSection === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => handleSelect(item.id)}
        className={`w-full flex items-center justify-between gap-3 px-3 ${
          compact ? 'py-2 text-xs' : 'py-2.5 text-sm'
        } font-medium rounded-lg transition-colors whitespace-nowrap ${
          active
            ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950'
            : compact
            ? 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-200'
            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <Icon className="w-4 h-4 shrink-0" />
          <span className="truncate">{item.label}</span>
        </span>
        {item.id === 'queue' && queueCount > 0 && (
          <span
            className={`text-xs tabular-nums ${
              active ? 'text-slate-300 dark:text-slate-700' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {queueCount}
          </span>
        )}
      </button>
    );
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
      <div className="overflow-y-auto">
        <div className="px-5 pr-12 lg:pr-5 py-5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <img
            src="/favicon.svg"
            alt=""
            className="w-8 h-8 rounded-lg shrink-0"
          />
          <div className="min-w-0">
            <div className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 truncate">
              CivicTech Seeder
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
              Civic Tech PH Desk
            </p>
          </div>
        </div>

        <nav aria-label="Editorial desk navigation" className="px-3 py-4 space-y-1">
          {PRIMARY_NAV_ITEMS.map((item) => renderNavButton(item, false))}
        </nav>

        <div className="mx-3 pt-3 border-t border-slate-200 dark:border-slate-800">
          <div className="px-3 pb-2 text-[11px] font-medium text-slate-400 dark:text-slate-500">
            Secondary Research Tools
          </div>
          <nav aria-label="Secondary research tools" className="space-y-0.5">
            {SECONDARY_NAV_ITEMS.map((item) => renderNavButton(item, true))}
          </nav>
        </div>
      </div>

      <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs text-slate-500 dark:text-slate-400">
        <p className="leading-relaxed">
          News discovery powered by the public{' '}
          <a
            href="https://biasd.news/developer"
            target="_blank"
            rel="noreferrer"
            className="underline hover:text-slate-800 dark:hover:text-slate-200"
          >
            biasd.news API
          </a>
          . Always read original publications before reporting.
        </p>
        <div className="pt-1 flex items-center justify-between text-[11px] tabular-nums">
          <span>Last sync</span>
          <span className="font-mono text-slate-700 dark:text-slate-300">
            {lastSyncAt
              ? new Date(lastSyncAt).toLocaleTimeString('en-US', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                  hour12: false,
                  timeZone: 'UTC',
                }) + ' UTC'
              : 'Pending'}
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-x-hidden">
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-dvh">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="absolute top-4 right-3 p-2 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 dark:text-slate-400 hidden sm:inline whitespace-nowrap">
                Civic Tech PH
              </span>
              <span className="text-slate-400 dark:text-slate-600 hidden sm:inline">/</span>
              <h1 className="font-display font-semibold text-slate-900 dark:text-slate-100 truncate">
                {SECTION_TITLES[activeSection]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-slate-200 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              {isRefreshing ? (
                <span>Syncing</span>
              ) : (
                <>
                  <span className="sm:hidden">Refresh</span>
                  <span className="hidden sm:inline">Refresh Feeds</span>
                </>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 px-3 sm:px-6 lg:px-8 py-4 sm:py-6 max-w-[1440px] w-full mx-auto min-w-0">
          {children}
        </main>
      </div>
    </div>
  );
}
