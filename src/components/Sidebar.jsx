import { useState, useEffect } from 'react';
import { Icon } from './common/Icon';
import { BrandLogo } from './common/BrandLogo';
import { useStore } from '../store/useStore';
import { useShallow } from 'zustand/react/shallow';
import { motion, AnimatePresence } from 'framer-motion';
import { createPortal } from 'react-dom';

const NAV_ITEMS = [
  { section: 'Main', items: [
    { id: 'dashboard', label: 'Dashboard', icon: 'layout-dashboard' },
    { id: 'jarvis', label: 'JARVIS Control', icon: 'bot', badge: 'AI' },
    { id: 'ai', label: 'AI Insights', icon: 'sparkles' },
    { id: 'today', label: 'Today Tasks', icon: 'check-square' },
    { id: 'diary', label: 'Diary', icon: 'book-open' },
    { id: 'calendar', label: 'Calendar', icon: 'calendar' },
  ]},
  { section: 'Execution & Roadmaps', items: [
    { id: 'projects', label: 'Projects', icon: 'folder-kanban' },
    { id: 'goals', label: 'Goals & Vision', icon: 'target' },
    { id: 'habits', label: 'Habits', icon: 'repeat' },
    { id: 'routines', label: 'Routines', icon: 'calendar-clock' },
  ]},
  { section: 'Health & Fitness', items: [
    { id: 'gym', label: 'Fitness OS', icon: 'dumbbell' },
    { id: 'diet', label: 'Diet OS', icon: 'utensils' },
    { id: 'focus', label: 'Focus Mode', icon: 'timer' },
    { id: 'analytics', label: 'Analytics', icon: 'bar-chart-3' },
  ]},
  { section: 'System', items: [
    { id: 'integrations', label: 'Integrations & Tools', icon: 'shield-check' },
    { id: 'backup', label: 'Backup & Restore', icon: 'database' },
    { id: 'settings', label: 'Settings', icon: 'settings' },
    { id: 'archive', label: 'Archive', icon: 'archive' },
    { id: 'admin', label: 'Admin Console', icon: 'shield' },
    { id: 'guide', label: 'Manual', icon: 'circle-help' },
  ]},
];

export default function Sidebar({ mobileOpen, onMobileClose }) {
  const { currentPage, setPage, sidebarCollapsed, toggleSidebar, xp, getLevelInfo, logout, user } = useStore(
    useShallow((s) => ({
      currentPage: s.currentPage,
      setPage: s.setPage,
      sidebarCollapsed: s.sidebarCollapsed,
      toggleSidebar: s.toggleSidebar,
      xp: s.gamification?.xp || 0,
      getLevelInfo: s.getLevelInfo,
      logout: s.logout,
      user: s.user,
    }))
  );
  const lvl = getLevelInfo();

  const [isMobile, setIsMobile] = useState(
    typeof window !== 'undefined' ? window.innerWidth <= 768 : false
  );

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth <= 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const collapsed = isMobile ? false : sidebarCollapsed;

  const handleNav = (id) => {
    setPage(id);
    if (onMobileClose) onMobileClose();
  };

  const isAdmin = user?.role === 'admin' || user?.customClaims?.admin === true || user?.customClaims?.role === 'ADMIN';

  const filteredNavItems = NAV_ITEMS.map((section) => ({
    ...section,
    items: section.items.filter((item) => {
      if (item.id === 'admin') {
        return isAdmin;
      }
      return true;
    })
  })).filter(section => section.items.length > 0);

  const sidebarContent = (
    <motion.div
      className={`sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}
      initial={isMobile ? { x: -280, opacity: 1 } : false}
      animate={
        isMobile 
          ? { x: mobileOpen ? 0 : -280, opacity: 1 } 
          : { width: collapsed ? 68 : 240, x: 0, opacity: 1 }
      }
      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
      style={{ 
        zIndex: isMobile ? 'var(--z-modal)' : 'var(--z-sidebar)', 
        opacity: 1,
        position: isMobile ? 'fixed' : 'relative',
        top: 0,
        left: 0,
        bottom: 0,
        height: isMobile ? undefined : '100vh',
        paddingBottom: isMobile ? 'env(safe-area-inset-bottom)' : 0,
        boxSizing: 'border-box'
      }}
    >
      <div className="sidebar-header" style={{ padding: collapsed ? '16px 0' : '16px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        {!collapsed && (
          <button
            type="button"
            onClick={() => handleNav('dashboard')}
            aria-label="Go to Dashboard"
            style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}
          >
            <BrandLogo variant="horizontal" size={30} />
          </button>
        )}
        {collapsed && (
          <button
            type="button"
            className="btn btn-ghost btn-icon btn-sm"
            onClick={toggleSidebar}
            title="Expand Sidebar"
            aria-label="Expand sidebar"
            style={{ margin: '0 auto', padding: 4 }}
          >
            <BrandLogo variant="symbol" size={22} />
          </button>
        )}
        {!isMobile && !collapsed && (
          <button className="btn btn-ghost btn-icon btn-sm" onClick={toggleSidebar} title="Collapse Sidebar">
            <Icon icon="chevron-left" size={16} />
          </button>
        )}
        {isMobile && mobileOpen && (
          <button className="btn btn-ghost btn-icon btn-sm" onClick={onMobileClose}>
            <Icon icon="x" size={18} />
          </button>
        )}
      </div>

      <div 
        style={{ 
          flex: 1, 
          minHeight: 0,
          overflowY: 'auto', 
          overflowX: 'hidden',
          scrollbarWidth: 'none',
          msOverflowStyle: 'none',
          WebkitOverflowScrolling: 'touch',
          display: 'flex',
          flexDirection: 'column'
        }}
        className="sidebar-scroll-container"
      >
        <style>{`.sidebar-scroll-container::-webkit-scrollbar { display: none; }`}</style>
        
        {/* Navigation */}
        <nav className="sidebar-nav" style={{ padding: collapsed ? '12px 0' : '8px 10px', flexShrink: 0 }}>
          {filteredNavItems.map((section, sectionIdx) => (
            <div
              key={section.section}
              style={{
                marginBottom: collapsed ? 8 : 8,
                paddingTop: collapsed && sectionIdx > 0 ? 8 : 0,
                borderTop: collapsed && sectionIdx > 0 ? '1px solid var(--border-subtle)' : 'none',
                display: 'flex',
                flexDirection: 'column',
                alignItems: collapsed ? 'center' : 'stretch',
                width: collapsed ? 36 : '100%',
                gap: 1,
              }}
            >
              {!collapsed && <div className="nav-section-label" style={{ color: 'var(--text-muted)', fontSize: 9.5, fontWeight: 700, marginBottom: 2 }}>{section.section}</div>}
              {section.items.map((item) => {
                const isActive = currentPage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={isActive ? 'page' : undefined}
                    aria-label={item.label}
                    className={`nav-item ${isActive ? 'active' : ''}`}
                    onClick={() => handleNav(item.id)}
                    title={collapsed ? item.label : ''}
                    style={
                      collapsed
                        ? {
                            width: 42,
                            height: 42,
                            padding: 0,
                            margin: '0 auto',
                            justifyContent: 'center',
                            borderRadius: 'var(--radius-md)',
                            background: isActive ? 'rgba(var(--accent-primary-rgb), 0.14)' : 'transparent',
                            border: isActive ? '1px solid rgba(var(--accent-primary-rgb), 0.3)' : '1px solid transparent',
                            boxShadow: isActive ? 'inset 2px 0 0 var(--accent-primary)' : 'none',
                            fontFamily: 'var(--font-sans)',
                          }
                        : {
                            width: '100%',
                            textAlign: 'left',
                            background: isActive ? 'rgba(var(--accent-primary-rgb), 0.11)' : 'transparent',
                            borderLeft: isActive ? '2px solid var(--accent-primary)' : '2px solid transparent',
                            borderRadius: 'var(--radius-md)',
                            paddingLeft: 12,
                            fontWeight: isActive ? 600 : 500,
                            fontFamily: 'var(--font-sans)',
                          }
                    }
                  >
                    <span className="nav-icon" style={{ color: isActive ? 'var(--accent-primary)' : 'inherit' }}>
                      <Icon icon={item.icon} size={collapsed ? 19 : 18} />
                    </span>
                    {!collapsed && (
                      <span
                        className="nav-label"
                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}
                      >
                        <span>{item.label}</span>
                        {item.badge && (
                          <span style={{
                            fontSize: 9,
                            fontWeight: 700,
                            padding: '1px 5px',
                            borderRadius: 4,
                            background: 'var(--bg-elevated)', border: '1px solid var(--border-active)', color: 'var(--accent-primary)',
                            letterSpacing: 0.5
                          }}>
                            {item.badge}
                          </span>
                        )}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* XP bar — compact & cleanly separated below scroll area */}
      </div>

      {/* Fixed Footer: Compact XP Status + User Profile / Expand Control */}
      <div style={{ flexShrink: 0, borderTop: '1px solid var(--border-subtle)', background: 'var(--bg-sidebar)' }}>
        <AnimatePresence>
          {!collapsed && (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }}
              style={{ padding: '10px 12px 8px', borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-card)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 7 }}>
                <div
                  style={{ 
                    width: 28, height: 28, borderRadius: 8, 
                    background: 'var(--bg-elevated)', border: `1px solid ${lvl.rankColor || 'var(--border-default)'}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, color: lvl.rankColor || 'var(--accent-primary)'
                  }}>
                  {lvl.level <= 3 ? <Icon icon="sprout" size={14} /> : 
                   lvl.level <= 6 ? <Icon icon="flame" size={14} /> : 
                   lvl.level <= 10 ? <Icon icon="star" size={14} /> : 
                   lvl.level <= 15 ? <Icon icon="award" size={14} /> : 
                   lvl.level <= 20 ? <Icon icon="crown" size={14} /> : 
                   lvl.level <= 30 ? <Icon icon="shield" size={14} /> : 
                   <Icon icon="sparkles" size={14} />}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--text-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: lvl.rankColor, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{lvl.title}</span>
                    <span style={{ fontSize: 11, color: 'var(--accent-primary)', display: 'flex', alignItems: 'center', gap: 2, flexShrink: 0 }}>
                      <Icon icon="zap" size={11} color="var(--accent-primary)" /> {xp}
                    </span>
                  </div>
                  <div style={{ fontSize: 9.5, color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                    LVL {lvl.level} · {Math.round(Math.min(100, lvl.progress))}%
                  </div>
                </div>
              </div>
              <div className="level-bar" style={{ height: 4, background: 'var(--bg-elevated)', borderRadius: 10, overflow: 'hidden' }}>
                <motion.div initial={{ width: 0 }} animate={{ width: `${Math.min(100, lvl.progress)}%` }} transition={{ duration: 0.8 }} style={{ height: '100%', background: 'var(--accent-primary)', borderRadius: 10 }} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div style={{ padding: collapsed ? '10px 0' : '8px 10px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
        {collapsed ? (
          <>
            <button
              type="button"
              className="btn btn-ghost btn-icon btn-sm"
              onClick={toggleSidebar}
              title="Expand Sidebar"
              aria-label="Expand sidebar"
              style={{ width: 38, height: 38, borderColor: 'var(--border-subtle)' }}
            >
              <Icon icon="chevron-right" size={16} />
            </button>
            <div
              title={user?.username || 'User'}
              style={{ width: 32, height: 32, borderRadius: 8, background: 'var(--accent-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-inverse)', fontWeight: 700, fontSize: 13 }}
            >
              {(user?.username || 'U')[0].toUpperCase()}
            </div>
          </>
        ) : (
          <div style={{ width: '100%', padding: '8px 10px', borderRadius: 'var(--radius-md)', background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', gap: 9 }}>
            <div style={{ width: 30, height: 30, borderRadius: 8, background: 'var(--accent-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-inverse)', fontWeight: 700, fontSize: 12.5, flexShrink: 0 }}>
              {(user?.username || 'U')[0].toUpperCase()}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{user?.username || 'User'}</div>
              <div style={{ fontSize: 9.5, color: 'var(--text-muted)', fontWeight: 500 }}>Level {lvl.level} · {lvl.title}</div>
            </div>
            <div style={{ display: 'flex', gap: 2 }}>
              <button type="button" onClick={() => window.location.reload()} title="Reload" aria-label="Reload application" style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 4, borderRadius: 6 }}><Icon icon="refresh-cw" size={13} /></button>
              <button type="button" onClick={logout} title="Sign out" aria-label="Sign out" style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 4, borderRadius: 6 }}><Icon icon="log-out" size={13} /></button>
            </div>
          </div>
        )}
        </div>
      </div>
    </motion.div>
  );

  if (isMobile) {
    return createPortal(sidebarContent, document.body);
  }

  return sidebarContent;
}
