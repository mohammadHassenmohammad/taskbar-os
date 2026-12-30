import { Icon } from './common/Icon';
import { InstallAppButton } from './common/InstallAppButton';
import { useStore } from '../store/useStore';
import { useShallow } from 'zustand/react/shallow';
import { format } from 'date-fns';

const PAGE_TITLES = {
  dashboard: 'Dashboard', jarvis: 'JARVIS Control', today: "Today's Tasks",
  diary: 'Diary', calendar: 'Calendar',
  projects: 'Projects Hub', goals: 'Goals & Vision',
  backup: 'Backup & Restore', integrations: 'Integrations & Tools',
  analytics: 'Analytics', focus: 'Focus Mode', report: 'Monthly Report',
  settings: 'Settings', archive: 'Archive', ai: 'AI Insights',
  habits: 'Habits Tracker', routines: 'Daily Routines', gym: 'Fitness OS',
  diet: 'Diet OS', guide: 'User Manual',
  admin: 'Admin Console',
};

export default function Topbar({ onMobileMenuClick, onSearchOpen }) {
  const { theme, toggleTheme, currentPage, streak, setPage, isGuest, isDataLoaded, syncLocked } = useStore(
    useShallow((s) => ({
      theme: s.theme,
      toggleTheme: s.toggleTheme,
      currentPage: s.currentPage,
      streak: s.gamification?.streak || 0,
      setPage: s.setPage,
      isGuest: Boolean(s.user?.isGuest),
      isDataLoaded: s.isDataLoaded,
      syncLocked: s.syncLocked,
    }))
  );
  const today = format(new Date(), 'EEEE, MMMM d');

  const syncStatusLabel = isGuest
    ? 'Local Mode'
    : (isDataLoaded && !syncLocked ? 'Cloud Synced' : 'Offline Cache');
  const syncStatusColor = isGuest
    ? 'var(--accent-secondary)'
    : (isDataLoaded && !syncLocked ? 'var(--color-success)' : 'var(--color-warning)');

  return (
    <header className="topbar">
      <button className="mobile-menu-btn haptic-touch" onClick={onMobileMenuClick} title="Open Menu" aria-label="Open navigation menu">
        <Icon icon="menu" size={18} />
      </button>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="topbar-title" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {PAGE_TITLES[currentPage] || 'Dashboard'}
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 1 }}>{today}</div>
      </div>
      <div className="topbar-actions">
        <div
          title={syncStatusLabel}
          style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: 999, background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', fontSize: 11, fontWeight: 700, color: syncStatusColor }}
        >
          <div style={{ width: 6, height: 6, borderRadius: '50%', background: syncStatusColor, flexShrink: 0 }} />
          <span className="topbar-sync-label">{syncStatusLabel}</span>
        </div>
        <InstallAppButton compact />
        <button className="btn btn-ghost btn-icon haptic-touch" onClick={onSearchOpen} title="Search & Commands (Ctrl+K)" aria-label="Open command palette">
          <Icon icon="search" size={16} />
        </button>
        <button className="btn btn-ghost btn-icon haptic-touch" onClick={() => setPage('focus')} title="Focus Mode" aria-label="Open Focus Mode">
          <Icon icon="timer" size={16} />
        </button>
        {streak > 0 && (
          <div
            title={`${streak}-day active streak`}
            style={{ display: 'flex', alignItems: 'center', gap: 5, background: 'rgba(var(--accent-secondary-rgb), 0.14)', border: '1px solid rgba(var(--accent-secondary-rgb), 0.28)', borderRadius: 'var(--radius-full)', padding: '4px 10px', fontSize: 12, fontWeight: 700, color: 'var(--accent-secondary)' }}
          >
            <Icon icon="flame" size={14} style={{ color: 'var(--accent-secondary)' }} />
            <span style={{ fontVariantNumeric: 'tabular-nums' }}>{streak}</span>
          </div>
        )}
        <button className="btn btn-ghost btn-icon haptic-touch" onClick={toggleTheme} title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} aria-label="Toggle color theme">
          <Icon icon={theme === 'dark' ? 'sun' : 'moon'} size={16} />
        </button>
      </div>
    </header>
  );
}
