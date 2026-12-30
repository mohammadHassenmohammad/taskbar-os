import { useStore } from '../store/useStore';
import { useShallow } from 'zustand/react/shallow';
import { motion } from 'framer-motion';
import { Icon } from './common/Icon';

export default function BottomNav() {
  const { currentPage, setPage } = useStore(useShallow((s) => ({ currentPage: s.currentPage, setPage: s.setPage })));

  const NAV_ITEMS = [
    { id: 'dashboard', label: 'Home', icon: 'house' },
    { id: 'jarvis', label: 'JARVIS', icon: 'bot' },
    { id: 'today', label: 'Tasks', icon: 'check-square' },
    { id: 'gym', label: 'Fitness', icon: 'dumbbell' },
    { id: 'calendar', label: 'Calendar', icon: 'calendar' },
  ];

  return (
    <nav className="bottom-nav-container" aria-label="Primary mobile navigation">
      <div className="bottom-nav-glass">
        {NAV_ITEMS.map((item) => {
          const isActive = currentPage === item.id;
          
          return (
            <motion.button
              key={item.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              className={`bottom-nav-item ${isActive ? 'active' : ''}`}
              onClick={() => setPage(item.id)}
              whileTap={{ scale: 0.92 }}
              transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            >
              <div className="bottom-nav-icon-wrapper">
                <Icon icon={item.icon} size={20} color={isActive ? 'var(--accent-primary)' : 'var(--text-muted)'} />
                {isActive && (
                  <motion.div 
                    layoutId="active-nav-glow"
                    className="bottom-nav-glow"
                    initial={false}
                    transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                  />
                )}
              </div>
              <span className="bottom-nav-label">{item.label}</span>
            </motion.button>
          );
        })}
      </div>
    </nav>
  );
}
