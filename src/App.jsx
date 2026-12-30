import { useEffect, useState, useRef, lazy, Suspense } from 'react';
import { Toaster, toast } from 'react-hot-toast';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { format } from 'date-fns';
import { useStore } from './store/useStore';
import { useShallow } from 'zustand/react/shallow';
import { playNotificationSound } from './lib/audio';
import Sidebar from './components/Sidebar';
import Topbar from './components/Topbar';
import TaskModal from './components/TaskModal';
import Auth from './components/Auth';
import BottomNav from './components/BottomNav';
import CommandPalette from './components/CommandPalette';
import ErrorBoundary from './components/ErrorBoundary';
import { PageLoader, PageTransition, ScrollProgressBar } from './components/common/MotionPrimitives';
import { BrandLogo } from './components/common/BrandLogo';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './lib/firebase';
import { NotificationService } from './lib/notifications';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const TodayTasks = lazy(() => import('./pages/TodayTasks'));
const Calendar = lazy(() => import('./pages/Calendar'));
const Analytics = lazy(() => import('./pages/Analytics'));
const FocusMode = lazy(() => import('./pages/FocusMode'));
const MonthlyReport = lazy(() => import('./pages/MonthlyReport'));
const Settings = lazy(() => import('./pages/Settings'));
const Archive = lazy(() => import('./pages/Archive'));
const Guide = lazy(() => import('./pages/Guide'));
const AIInsights = lazy(() => import('./pages/AIInsights'));
const Jarvis = lazy(() => import('./pages/Jarvis'));
const Routines = lazy(() => import('./pages/Routines'));
const Habits = lazy(() => import('./pages/Habits'));
const Gym = lazy(() => import('./pages/Gym'));
const Diet = lazy(() => import('./pages/Diet'));
const Diary = lazy(() => import('./pages/Diary'));
const Admin = lazy(() => import('./pages/Admin'));
const Projects = lazy(() => import('./pages/Projects'));
const Goals = lazy(() => import('./pages/Goals'));
const BackupRestore = lazy(() => import('./pages/BackupRestore'));
const Integrations = lazy(() => import('./pages/Integrations'));

const PAGES = {
  dashboard: Dashboard, jarvis: Jarvis, today: TodayTasks, calendar: Calendar,
  analytics: Analytics, focus: FocusMode, report: MonthlyReport,
  settings: Settings, archive: Archive, ai: AIInsights,
  routines: Routines, habits: Habits, gym: Gym, diet: Diet, diary: Diary, guide: Guide,
  admin: Admin,
  projects: Projects, goals: Goals,
  backup: BackupRestore, integrations: Integrations,
};

function NotificationSync() {
  const { user, isDataLoaded, tasks, workouts, waterSchedule, waterCompletions, notificationsEnabled, soundEnabled, notificationSound } = useStore(
    useShallow((s) => ({
      user: s.user,
      isDataLoaded: s.isDataLoaded,
      tasks: s.tasks,
      workouts: s.workouts,
      waterSchedule: s.waterSchedule,
      waterCompletions: s.waterCompletions,
      notificationsEnabled: s.settings?.notifications,
      soundEnabled: s.settings?.sound,
      notificationSound: s.settings?.notificationSound,
    }))
  );

  // Surgical Sync: Debounced trigger on data change or periodic resync (zero root App re-renders)
  useEffect(() => {
    if (!user || !isDataLoaded || !notificationsEnabled) {
      if (!notificationsEnabled) NotificationService.cancelAll().catch(() => {});
      return;
    }

    const performSync = async () => {
      try {
        const granted = await NotificationService.requestPermissions();
        if (granted) {
          useStore.getState().syncMissionNotifications().catch(() => {});
        }
      } catch (_err) {
        // Notification permission or sync optional fallback
      }
    };

    const debounce = setTimeout(performSync, 1500);
    const syncFreq = document.visibilityState === 'visible' ? 30 * 60 * 1000 : 60 * 60 * 1000;
    const interval = setInterval(performSync, syncFreq);
    return () => {
      clearTimeout(debounce);
      clearInterval(interval);
    };
  }, [user, isDataLoaded, tasks, waterSchedule, waterCompletions, notificationsEnabled, workouts]);

  // Reminder polling reads latest state via getState() without subscribing App to task edits
  useEffect(() => {
    if (!user || !notificationsEnabled) return;

    const notifiedRef = { current: new Set() };
    const getIntervalFrequency = () => {
      const isVisible = document.visibilityState === 'visible';
      const isLowPower = 'getBattery' in navigator && (window.isBatteryOptimized || false);
      if (!isVisible) return 60000;
      if (isLowPower) return 30000;
      return 10000;
    };

    let interval;
    const startSync = () => {
      clearInterval(interval);
      interval = setInterval(() => {
        const now = new Date();
        const minuteKey = format(now, 'yyyy-MM-dd HH:mm');
        const timeStr = format(now, 'HH:mm');
        const todayStr = format(now, 'yyyy-MM-dd');
        const normalize = (t) => (t || '').replace(/[:\s]/g, '').toLowerCase();
        const normNow = normalize(timeStr);

        const todayTasks = useStore.getState().tasks[todayStr] || [];
        todayTasks.forEach(t => {
          const itemKey = `active-task-${t.id}-${minuteKey}`;
          if (normalize(t.reminderAt) === normNow && !t.completed && !notifiedRef.current.has(itemKey)) {
            toast(`🎯 Active Mission: ${t.title}`, { icon: '⚡', duration: 6000 });
            NotificationService.fireImmediate({
              id: Math.floor(Math.random() * 1000000),
              title: 'Active Mission ⚡',
              body: t.title
            });
            if (soundEnabled) playNotificationSound(notificationSound);
            notifiedRef.current.add(itemKey);
          }
        });

        if (now.getMinutes() === 0 && now.getSeconds() < 10) notifiedRef.current.clear();
      }, getIntervalFrequency());
    };

    document.addEventListener('visibilitychange', startSync);
    startSync();

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', startSync);
    };
  }, [user, notificationsEnabled, soundEnabled, notificationSound]);

  return null;
}

export default function App() {
  const { 
    theme, currentPage, setPage, focusMode, activeDate, applyRoutinesToDate, 
    applyGymScheduleForDate, user, setUser, loadUserData, authLoading, setAuthLoading,
    isDataLoaded, syncError, bypassSync, logout
  } = useStore(
    useShallow((s) => ({
      theme: s.theme,
      currentPage: s.currentPage,
      setPage: s.setPage,
      focusMode: s.focusMode,
      activeDate: s.activeDate,
      applyRoutinesToDate: s.applyRoutinesToDate,
      applyGymScheduleForDate: s.applyGymScheduleForDate,
      user: s.user,
      setUser: s.setUser,
      loadUserData: s.loadUserData,
      authLoading: s.authLoading,
      setAuthLoading: s.setAuthLoading,
      isDataLoaded: s.isDataLoaded,
      syncError: s.syncError,
      bypassSync: s.bypassSync,
      logout: s.logout,
    }))
  );

  const PageComponent = PAGES[currentPage] || Dashboard;
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [fabTaskOpen, setFabTaskOpen] = useState(false);
  const [troubleshootTimedOut, setTroubleshootTimedOut] = useState(false);
  const pageContentRef = useRef(null);

  // Instant scroll restoration when navigating between pages
  useEffect(() => {
    if (pageContentRef.current) {
      pageContentRef.current.scrollTop = 0;
    }
  }, [currentPage]);

  // Handle troubleshooting and loading safety timeout
  useEffect(() => {
    const timer = setTimeout(() => {
      setTroubleshootTimedOut(true);
      if (authLoading) setAuthLoading(false);
    }, 2500);
    return () => clearTimeout(timer);
  }, [authLoading, setAuthLoading]);

  // Theme + routines
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    applyRoutinesToDate(activeDate);
    applyGymScheduleForDate(activeDate);
  }, [theme, activeDate, applyRoutinesToDate, applyGymScheduleForDate]);

  // Admin and Deep Link Route Listener (/admin or #admin)
  useEffect(() => {
    const handleUrlRoute = () => {
      const path = window.location.pathname.toLowerCase();
      const hash = window.location.hash.toLowerCase();
      const params = new URLSearchParams(window.location.search);
      const queryPage = (params.get('page') || '').toLowerCase();
      if (queryPage && PAGES[queryPage]) {
        setPage(queryPage);
      } else if (path === '/admin' || hash === '#admin') {
        setPage('admin');
      } else if (path === '/diary' || hash === '#diary') {
        setPage('diary');
      }
    };
    handleUrlRoute();
    window.addEventListener('popstate', handleUrlRoute);
    window.addEventListener('hashchange', handleUrlRoute);
    return () => {
      window.removeEventListener('popstate', handleUrlRoute);
      window.removeEventListener('hashchange', handleUrlRoute);
    };
  }, [setPage]);

  // Auth Listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      try {
        const currentUser = useStore.getState().user;
        if (u) {
          const tokenResult = await u.getIdTokenResult().catch(() => null);
          const customClaims = tokenResult?.claims || {};
          setUser({ ...u, customClaims });
          await loadUserData(u.uid);
        } else if (!currentUser?.isGuest) {
          setUser(null);
        }
      } catch (err) {
        console.error('[TaskBar OS] Auth Handshake:', err);
      } finally {
        setAuthLoading(false);
      }
    });
    return unsub;
  }, [setUser, loadUserData, setAuthLoading]);

  // Battery & Power Monitoring (Eco Mode)
  useEffect(() => {
    if (!('getBattery' in navigator)) return undefined;
    let batteryRef = null;
    let active = true;
    const updateBattery = () => {
      if (!batteryRef) return;
      const isOptimized = !batteryRef.charging || batteryRef.level < 0.2;
      window.isBatteryOptimized = isOptimized;
      if (isOptimized) {
        document.documentElement.classList.add('eco-mode');
      } else {
        document.documentElement.classList.remove('eco-mode');
      }
    };
    navigator.getBattery().then((battery) => {
      if (!active) return;
      batteryRef = battery;
      battery.addEventListener('chargingchange', updateBattery);
      battery.addEventListener('levelchange', updateBattery);
      updateBattery();
    }).catch(() => {});
    return () => {
      active = false;
      if (batteryRef) {
        batteryRef.removeEventListener('chargingchange', updateBattery);
        batteryRef.removeEventListener('levelchange', updateBattery);
      }
    };
  }, []);

  // Keyboard shortcuts (web only)
  useEffect(() => {
    const handle = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') { e.preventDefault(); setSearchOpen(true); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'n') { e.preventDefault(); setFabTaskOpen(true); }
      if (e.key === 'Escape') { setSearchOpen(false); setFabTaskOpen(false); setMobileOpen(false); }
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, []);

  // Web browser Back Button & History Handler
  useEffect(() => {
    const handlePopState = () => {
      const { goBack } = useStore.getState();
      if (searchOpen) { setSearchOpen(false); return; }
      if (fabTaskOpen) { setFabTaskOpen(false); return; }
      if (mobileOpen) { setMobileOpen(false); return; }
      goBack();
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [searchOpen, fabTaskOpen, mobileOpen]);

  // Splash / Auth Loading screen
  if (authLoading || (user && !isDataLoaded)) {
    const isError = !!syncError;
    const activeTroubleshoot = troubleshootTimedOut || isError;

    return (
      <MotionConfig reducedMotion="user">
      <div style={{ 
        width: '100vw', height: '100dvh', minHeight: '100vh', 
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', 
        background: 'var(--bg-base)', position: 'fixed', inset: 0, zIndex: 99999, overflow: 'hidden' 
      }}>
        <div className="auth-mesh" style={{ position: 'absolute', inset: 0, zIndex: 0, opacity: 0.65 }} />
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          style={{ textAlign: 'center', zIndex: 2, padding: '24px', width: '100%', maxWidth: '400px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}
        >
          <div style={{ marginBottom: 20 }}>
            <BrandLogo variant="app-icon" size={56} />
          </div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 18, fontWeight: 700, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
            TaskBar <span style={{ color: 'var(--accent-primary)', fontFamily: 'var(--font-mono)', fontSize: '0.72em', letterSpacing: '0.06em' }}>OS</span>
          </div>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 6, fontWeight: 500 }}>
            {isError ? 'Unable to sync with cloud storage' : 'Loading your workspace…'}
          </p>

          {!activeTroubleshoot && (
            <div style={{ width: 168, height: 2, marginTop: 24, background: 'var(--border-subtle)', borderRadius: 999, overflow: 'hidden', position: 'relative' }}>
              <motion.div 
                animate={{ x: [-168, 168] }}
                transition={{ duration: 1.25, repeat: Infinity, ease: [0.4, 0, 0.2, 1] }}
                style={{ width: '56%', height: '100%', background: 'var(--accent-primary)', borderRadius: 999 }}
              />
            </div>
          )}

          <AnimatePresence>
            {activeTroubleshoot && (
              <motion.div 
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 12 }}
                className="ds-glass-strong"
                style={{ 
                  marginTop: 24, 
                  padding: 20, 
                  width: '100%',
                  borderRadius: 'var(--radius-xl)', 
                  textAlign: 'left',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                  <div style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--color-danger)' }} />
                  <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Connection Notice</span>
                </div>
                
                {isError ? (
                  <p style={{ fontSize: 11, color: 'var(--status-danger)', fontFamily: 'var(--font-mono)', margin: '0 0 16px', lineHeight: 1.5, background: 'rgba(212, 124, 105, 0.08)', padding: '8px 12px', borderRadius: 8, border: '1px solid rgba(212, 124, 105, 0.24)', overflowX: 'auto', whiteSpace: 'pre-wrap' }}>
                    {syncError}
                  </p>
                ) : (
                  <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '0 0 16px', lineHeight: 1.5 }}>
                    Sync is taking longer than expected. You can continue offline or switch accounts.
                  </p>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <button type="button" onClick={bypassSync} className="btn btn-primary" style={{ width: '100%', justifyContent: 'center', minHeight: 40 }}>
                    Continue Offline
                  </button>
                  <button type="button" onClick={logout} className="btn btn-secondary" style={{ width: '100%', justifyContent: 'center', minHeight: 40 }}>
                    Sign Out
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
      </MotionConfig>
    );
  }

  if (!user) return <MotionConfig reducedMotion="user"><Auth /></MotionConfig>;

  const isJarvisPage = currentPage === 'jarvis';

  return (
    <MotionConfig reducedMotion="user">
    <NotificationSync />
    <div className="app-layout" data-theme={theme}>
      {!focusMode && (
        <Sidebar mobileOpen={mobileOpen} onMobileClose={() => setMobileOpen(false)} />
      )}
      <div 
        className="main-content" 
        style={isJarvisPage ? { height: '100dvh', maxHeight: '100dvh', overflow: 'hidden', boxSizing: 'border-box' } : undefined}
      >
        {!focusMode && !isJarvisPage && (
          <>
            <Topbar onMobileMenuClick={() => setMobileOpen(true)} onSearchOpen={() => setSearchOpen(true)} />
            <ScrollProgressBar containerRef={pageContentRef} />
          </>
        )}
        <div 
          ref={pageContentRef}
          className="page-content"
          style={isJarvisPage ? { 
            padding: '10px 16px', 
            overflow: 'hidden', 
            height: '100%', 
            maxHeight: '100%',
            display: 'flex', 
            flexDirection: 'column',
            boxSizing: 'border-box'
          } : undefined}
        >
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              {isJarvisPage ? (
                <PageComponent />
              ) : (
                <PageTransition pageKey={currentPage}>
                  <PageComponent />
                </PageTransition>
              )}
            </Suspense>
          </ErrorBoundary>
        </div>
        {!focusMode && <BottomNav />}
      </div>

      {/* Command Palette (Ctrl+K) */}
      <AnimatePresence>
        {searchOpen && (
          <CommandPalette 
            onClose={() => setSearchOpen(false)} 
            onOpenCreateTask={() => setFabTaskOpen(true)}
          />
        )}
      </AnimatePresence>

      {/* FAB quick add modal */}
      <TaskModal isOpen={fabTaskOpen} onClose={() => setFabTaskOpen(false)} task={null} date={activeDate} />

      <Toaster position="bottom-right" toastOptions={{
        style: { background: 'var(--bg-card)', color: 'var(--text-primary)', border: '1px solid var(--border-default)', borderRadius: 'var(--radius-md)', fontSize: '13px', fontFamily: 'var(--font-sans)' },
        success: { iconTheme: { primary: 'var(--color-success)', secondary: 'var(--bg-card)' } },
        error: { iconTheme: { primary: 'var(--color-danger)', secondary: 'var(--bg-card)' } },
      }} />

      <AnimatePresence>
        {mobileOpen && (
          <motion.div 
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.38, ease: [0.32, 0.72, 0, 1] }}
            className="sidebar-overlay" 
            onClick={() => setMobileOpen(false)} 
            style={{ zIndex: 'var(--z-overlay)' }}
          />
        )}
      </AnimatePresence>
    </div>
    </MotionConfig>
  );
}
