import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Icon } from './Icon';

function isStandaloneMode() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

function isIOSDevice() {
  if (typeof window === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(window.navigator.userAgent);
}

/**
 * InstallAppButton — Native PWA install prompt trigger for Windows (Chrome/Edge),
 * Android (Chrome), and helpful iOS Safari Share-to-Home-Screen hint.
 * Automatically hides when already running as an installed standalone app.
 */
export function InstallAppButton({ compact = true }) {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [installed, setInstalled] = useState(() => isStandaloneMode());
  const [showIOSHint, setShowIOSHint] = useState(() => !isStandaloneMode() && isIOSDevice());

  useEffect(() => {
    const onBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setShowIOSHint(false);
    };

    const onInstalled = () => {
      setDeferredPrompt(null);
      setInstalled(true);
      setShowIOSHint(false);
      toast.success('TaskBar OS installed! Launch it from your desktop or home screen.');
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (installed || (!deferredPrompt && !showIOSHint)) {
    return null;
  }

  const handleInstall = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice.catch(() => null);
      if (choice?.outcome === 'accepted') {
        setDeferredPrompt(null);
      }
      return;
    }

    if (showIOSHint) {
      toast('On iPhone/iPad: tap Share (↑) → "Add to Home Screen" to install TaskBar OS.', {
        icon: '📱',
        duration: 6000,
      });
    }
  };

  return (
    <button
      type="button"
      className={compact ? 'btn btn-ghost btn-sm haptic-touch topbar-action-btn' : 'btn btn-primary btn-sm'}
      onClick={handleInstall}
      title="Install TaskBar OS app on Windows or Mobile"
      aria-label="Install TaskBar OS app"
      style={
        compact
          ? {
              padding: '5px 10px',
              fontSize: 11.5,
              fontWeight: 700,
              color: 'var(--accent-primary)',
              borderColor: 'rgba(var(--accent-primary-rgb), 0.28)',
              background: 'rgba(var(--accent-primary-rgb), 0.1)',
              borderRadius: 'var(--radius-full)',
              gap: 5,
            }
          : { gap: 6 }
      }
    >
      <Icon icon="download" size={14} />
      <span className="topbar-sync-label">Install App</span>
    </button>
  );
}

export default InstallAppButton;

